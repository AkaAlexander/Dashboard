// A small Windows helper, run by voice-bridge.ts in one long-lived PowerShell process. It does not change Voice Flow:
// it only hides and shows again the floating bar of the running VoiceFlow.exe, reads the microphone level
// Windows already computes (no audio is captured), and gives the focus back if Handy grabs it when it starts.
//
// Commands on stdin, one per line: hide | show | levels on | levels off | guard.
// Lines on stdout: "vf 1" / "vf 0" (Voice Flow running or not) and "lv 0.123" (microphone peak, while levels are on).
// It never leaves the bar hidden: when stdin closes or the Dashboard server's process is gone, it shows the bar again
// and exits; and when it starts, it shows a bar a previous run could not (if the server was killed outright).

const CSHARP = String.raw`
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading;

public static class DashboardVoiceHelper
{
    delegate bool EnumProc(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr data);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);

    static readonly object gate = new object();
    static readonly HashSet<IntPtr> hidden = new HashSet<IntPtr>();
    static readonly List<IAudioMeterInformation> meters = new List<IAudioMeterInformation>();
    static bool hide, levels;
    static int guardUntil;
    static IntPtr guardWindow;

    static int parent;

    public static void Run(int parentId)
    {
        // Whatever goes wrong, the bar is shown before this process ends.
        AppDomain.CurrentDomain.UnhandledException += delegate { lock (gate) ShowAll(); };
        parent = parentId;
        // Ctrl+C on the server reaches this process too: ignore it, notice the server is gone and show the bar first.
        SetConsoleCtrlHandler(IntPtr.Zero, true);
        lock (gate) Heal();
        new Thread(ReadCommands) { IsBackground = true }.Start();
        int tick = 0, running = -1;
        while (true)
        {
            Thread.Sleep(33);
            lock (gate)
            {
                if (tick++ % 15 == 0)
                {
                    if (!Alive(parent)) Leave();
                    HashSet<uint> ids = VoiceFlowIds();
                    int now = ids.Count > 0 ? 1 : 0;
                    if (now != running) { running = now; Out("vf " + now); }
                    // Also catches a bar that appears later (Voice Flow opened after the Dashboard).
                    if (hide) HideAll(ids);
                }
                if (levels) Out("lv " + Peak().ToString("0.####", CultureInfo.InvariantCulture));
                if (Environment.TickCount < guardUntil) Guard();
            }
        }
    }

    static void ReadCommands()
    {
        string line;
        while ((line = Console.In.ReadLine()) != null)
        {
            lock (gate)
            {
                line = line.Trim();
                if (line == "hide") { hide = true; HideAll(VoiceFlowIds()); }
                else if (line == "show") { hide = false; ShowAll(); }
                else if (line == "levels on") { levels = true; Refresh(); }
                else if (line == "levels off") levels = false;
                else if (line == "guard") { guardWindow = GetForegroundWindow(); guardUntil = Environment.TickCount + 8000; }
            }
        }
        Leave();
    }

    // When the server is gone its pipe breaks: show the bar and leave, instead of crashing with it hidden.
    static void Out(string text)
    {
        try
        {
            Console.Out.WriteLine(text);
            Console.Out.Flush();
        }
        catch (Exception) { Leave(); }
    }

    static void Leave()
    {
        lock (gate) ShowAll();
        Environment.Exit(0);
    }

    static HashSet<uint> VoiceFlowIds()
    {
        var ids = new HashSet<uint>();
        foreach (Process p in Process.GetProcessesByName("VoiceFlow")) { ids.Add((uint)p.Id); p.Dispose(); }
        return ids;
    }

    static bool Alive(int id)
    {
        try { using (Process p = Process.GetProcessById(id)) return !p.HasExited; } catch (Exception) { return false; }
    }

    // Voice Flow's bar: its only window that is layered, topmost and a tool window at once.
    static List<IntPtr> Bars(HashSet<uint> ids, bool visible)
    {
        var found = new List<IntPtr>();
        if (ids.Count == 0) return found;
        EnumWindows(delegate(IntPtr w, IntPtr d)
        {
            uint owner;
            GetWindowThreadProcessId(w, out owner);
            int style = GetWindowLong(w, -20);
            bool bar = (style & 0x80000) != 0 && (style & 0x8) != 0 && (style & 0x80) != 0;
            if (ids.Contains(owner) && bar && IsWindowVisible(w) == visible) found.Add(w);
            return true;
        }, IntPtr.Zero);
        return found;
    }

    static void HideAll(HashSet<uint> ids)
    {
        foreach (IntPtr w in Bars(ids, true)) { ShowWindow(w, 0); hidden.Add(w); }
    }

    // The bar is always visible in Voice Flow, so a hidden one was left by an earlier run of this helper.
    static void Heal()
    {
        foreach (IntPtr w in Bars(VoiceFlowIds(), false)) ShowWindow(w, 4);
    }

    static void ShowAll()
    {
        foreach (IntPtr w in hidden) if (IsWindow(w)) ShowWindow(w, 4); // Shown without taking the focus.
        hidden.Clear();
    }

    // Handy takes the focus when it starts, even hidden: give it back to the window the user was in.
    static void Guard()
    {
        IntPtr front = GetForegroundWindow();
        if (front == IntPtr.Zero || front == guardWindow) return;
        uint owner;
        GetWindowThreadProcessId(front, out owner);
        string name = "";
        try { using (Process p = Process.GetProcessById((int)owner)) name = p.ProcessName; } catch (Exception) { return; }
        if (name != "handy") { guardUntil = 0; return; } // The user moved on.
        keybd_event(0xE8, 0, 0, UIntPtr.Zero);
        keybd_event(0xE8, 0, 2, UIntPtr.Zero);
        SetForegroundWindow(guardWindow);
    }

    // The microphone meters. A meter reads 0 unless some app is recording from it, so the loudest is the one in use.
    static void Refresh()
    {
        meters.Clear();
        try
        {
            var enumerator = (IMMDeviceEnumerator)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")));
            IMMDeviceCollection active;
            enumerator.EnumAudioEndpoints(1, 1, out active);
            uint count;
            active.GetCount(out count);
            for (uint i = 0; i < count; i++)
            {
                IMMDevice device;
                active.Item(i, out device);
                object meter;
                Guid id = typeof(IAudioMeterInformation).GUID;
                if (device.Activate(ref id, 23, IntPtr.Zero, out meter) == 0) meters.Add((IAudioMeterInformation)meter);
            }
        }
        catch (Exception) { }
    }

    static float Peak()
    {
        float loudest = 0;
        foreach (var meter in meters)
        {
            float peak;
            try { if (meter.GetPeakValue(out peak) == 0 && peak > loudest) loudest = peak; } catch (Exception) { }
        }
        return loudest;
    }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator { void EnumAudioEndpoints(int flow, int stateMask, out IMMDeviceCollection devices); }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection { void GetCount(out uint count); void Item(uint index, out IMMDevice device); }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice { [PreserveSig] int Activate(ref Guid id, int context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object result); }

    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float peak); }
}
`;

/** The PowerShell script, ready for -EncodedCommand. */
export function helperScript(): string {
  const script = `$ErrorActionPreference = 'Stop'\nAdd-Type -TypeDefinition @'\n${CSHARP}\n'@\n[DashboardVoiceHelper]::Run(${process.pid})\n`;
  return Buffer.from(script, "utf16le").toString("base64");
}
