# Dashboard: voice expenses, tasks and focus

Say what you spent or earned and it is recorded: *"12.50 at the supermarket and 30 for gas"* becomes two expenses, each with its type; *"got paid 1,800"* is income. The month's balance sits on top, and a pie chart shows where the money goes. Tasks work the same way: *"buy milk and call mum"* adds two to-dos, and a Pomodoro timer takes you into a dark, full-screen focus mode. Built to be the opposite of tedious: no forms to fill, nothing to confirm, and everything can be undone.

![Dashboard with a month of sample income and expenses](docs/screenshot.png)

Available in English and Spanish: switch with the **ES · EN** button, and speak either language.

## Features

- **Speak or type**: works with [Voice Flow](https://github.com/AkaAlexander/Voice-Flow) (double Shift: the dictation is pasted and processed at once), with the browser microphone, or with the keyboard.
- **A talking carrot while you dictate**: it rises from the bottom of the page, opens its mouth and shakes its leaves with your voice, and says when it is listening, hearing you or writing. With Voice Flow running, its floating bar is hidden while a Dashboard page is on screen and comes back when you leave, so the two never overlap. Voice Flow itself is not modified: the Dashboard server follows Handy's log and the microphone level Windows keeps (no audio is recorded), and only hides and shows Voice Flow's window. Without Voice Flow, double Shift inside the page starts the dictation with Handy.
- **Full screen for the Dashboard alone**: a button next to the theme switch fills the screen with the Dashboard, header and navigation included, so you keep moving between pages. Other apps stay as they are when you Alt+Tab, and the Dashboard is still full screen when you come back. The choice is remembered.
- **Several expenses per sentence**: *"10 for gas, 5 for coffee and 8 at the movies"*.
- **Income and balance**: *"got paid 1,800"*, *"earned 200 from a side job"*, *"cobré 1.800 de nómina"*. Income has its own types (salary, side income, sales, refunds, gifts…) and the month shows income, spending and the balance. Mixed sentences work too: *"got paid 1,800 and spent 40 on gas"*.
- **Natural amounts and dates**: *"12.50"*, *"twelve fifty"*, *"twenty bucks"*, *"twelve and a half"*, *"yesterday"*, *"last Monday"*, *"on the 3rd"*, *"November 28"*.
- **Edit by voice**: *"delete the last one"*, *"change the gas one from yesterday to 40"*, *"no, it was 15"*, *"no, it was clothes"*.
- **Learns your words**: when it does not know a type (*"15 at Cortefiel"*) it saves the expense, asks once (by voice or with a tap) and remembers the answer.
- **Undo everything**: every action shows a toast with *Undo*.
- **English and Spanish**: the whole interface, dates and number formats switch language; the voice commands work in both (*"12,50 en el súper y 30 de gasolina"*, *"borra el último"*, *"no, eran 15"*).
- **Month at a glance**: balance, income, spending, daily average, top types, a bar split by type and a pie chart of spending.
- **Manual entry** with an expense/income switch and type chips, and any entry can be edited from the list.
- **Editable types**: name, color and keywords.
- **To-do list by voice**: *"buy milk and call mum"*, *"urgent: pay the rent"*, *"mark buy milk as done"*, *"delete the last one"*, *"clear completed tasks"* (or in Spanish: *"comprar pan y llamar al médico"*, *"marca comprar pan como hecha"*). Tasks have a priority (high, normal, low); the top shows how many are pending out of the total.
- **Pomodoro and focus mode**: start a pomodoro on a task (▶, or say *"start a pomodoro on the report"*) and the page goes full screen and dark, showing only the clock. Focus, break and long-break lengths and the long-break interval are yours to set (25/5/15, every 4, by default). A soft chime and a notification mark the end of each period, each task counts its pomodoros, and after a focus period it asks whether the task is finished.
- **Stopwatch**: next to the Pomodoro (the carrot tab), a second tab counts up with no breaks, in the same focus mode, for when you just want to know how long something took. *Finish* shows the total and adds it to the task (*"42 min in total"*). By voice: *"start the stopwatch on the report"*, *"cronómetro con comprar pan"*.
- **Light and dark mode**: the moon button next to **ES · EN** (also `?theme=dark` in any page URL).
- **Free and local**: no paid APIs and no AI; the data stays on your PC.

![Tasks with priorities, pomodoro counts and the Pomodoro timer](docs/tasks.png)

![Focus mode: full screen, dark, only the clock](docs/focus-mode.png)

## Tech stack

| Area | Choice |
| --- | --- |
| App | Next.js 15 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, Urbanist font, hand-made SVG charts, English and Spanish |
| Data | libSQL (a local SQLite file; Turso-compatible) |
| Validation | zod |
| Tests | Vitest |

## Requirements

- Node.js 20 or newer.
- Optional: [Voice Flow](https://github.com/AkaAlexander/Voice-Flow) for fully local dictation on Windows. Without it, use the microphone button (Chrome or Edge) or type.

## Getting started

```bash
git clone https://github.com/AkaAlexander/Dashboard.git
cd Dashboard
npm install
npm run dev      # http://127.0.0.1:3040
```

Keep the page open, press double Shift (Voice Flow) and say an expense. Open `http://127.0.0.1:3040/?lang=en` (or use the **ES · EN** button) to choose the language.

## Configuration

Everything is optional: copy [`.env.example`](.env.example) to `.env.local`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `file:data/dashboard.db` | Where the data is stored; a `libsql://` URL for Turso |
| `DATABASE_AUTH_TOKEN` | – | Turso token, only with a remote database |
| `HANDY_EXE` / `HANDY_LOG` | `%LOCALAPPDATA%\Handy\handy.exe` / `%LOCALAPPDATA%\com.pais.handy\logs\handy.log` | Handy, for the talking carrot and for dictating without Voice Flow |
| `OLLAMA_URL` / `OLLAMA_EXE` | `http://127.0.0.1:11434` / `%LOCALAPPDATA%\Programs\Ollama\ollama.exe` | Ollama, started if needed when the page dictates without Voice Flow |
| `ALLOWED_HOSTS` | – | Extra host names allowed to reach the API (e.g. the PC's name on your network) |

## How it works

<p align="center">
  <img src="docs/how-it-works.png" alt="You speak or type, the parser reads it; a known type is saved on your PC, an unknown one is asked once and learned; then the summary, list and pie chart update, and every change can be undone" width="520">
</p>

<sub>Diagram source: <a href="docs/how-it-works.mmd">docs/how-it-works.mmd</a> (Mermaid).</sub>

- The text box keeps the focus. Voice Flow pastes the dictation with Ctrl+V, and the paste is sent straight away.
- `src/lib/parse.ts` turns the sentence into a command: it finds amounts (in digits or words), dates and type keywords, splits it into one expense per amount, and recognises delete, change and correction commands. It knows English and Spanish at the same time; the chosen language only decides whether "1,200" or "1.200" is a thousand. It is rule-based on purpose: instant, free and predictable.
- Built-in types are stored once and shown in the chosen language; in English they also understand their usual English words (groceries, rent, gas…).
- `src/lib/say.ts` applies the command and returns what the page needs to undo it.
- Tasks have their own interpreter, `src/lib/task-parse.ts` (adding several tasks, priorities, done, delete, focus), and `src/lib/task-say.ts` applies it. The Pomodoro and stopwatch logic is pure (`src/lib/pomodoro.ts`, `src/lib/stopwatch.ts`); the timers and their settings live in the browser (localStorage), so a reload does not lose them.
- Amounts are stored in cents, and dates as plain local `YYYY-MM-DD` strings.

## Tests

```bash
npm test           # parser, task, Pomodoro and stopwatch tests with real English and Spanish sentences
npm run typecheck
npm run lint
```

## Privacy & security

- Runs on `127.0.0.1`. The API only answers requests from the app itself: Host and Origin checks protect against DNS rebinding and CSRF.
- Expenses and tasks are kept in a local file (`data/`), which is never committed.
- With Voice Flow, speech recognition happens on your PC. The browser microphone (Chrome or Edge) sends audio to Google or Microsoft to transcribe it.
- The font is downloaded at build time and served by the app, so the browser does not contact Google Fonts.

## Roadmap

- Phase 2: use it from the phone with the same data (Turso, or the PC on the local network).
- Export to CSV.
- More modules for a personal dashboard: agenda and notes.
- Optional local AI for unusual phrasings.

## Development notes

- The idea, scope and decisions are in [docs/SPEC.md](docs/SPEC.md).
- [CLAUDE.md](CLAUDE.md) explains the project to AI coding assistants. Every new phrase the parser must understand gets a test first.

## License

[MIT](LICENSE) © AkaAlexander
