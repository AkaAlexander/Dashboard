# Dashboard: voice expenses, tasks and focus

Personal expense tracker: you say an expense ("12.50 at the supermarket and 30 for gas", or in Spanish "12,50 en el súper y 30 de gasolina") or an income ("got paid 1,800", "cobré 1.800 de nómina") and it becomes records by type, shown with the month's balance and a pie chart of spending. A to-do list ("/tareas") works the same way by voice, with a Pomodoro timer and a dark full-screen focus mode. The idea, scope and decisions live in [docs/SPEC.md](docs/SPEC.md): read it before changing behaviour, and update it when a decision changes.

## Commands

- `npm run dev`: http://127.0.0.1:3040
- `npm test`: Vitest (the parser has most of the tests)
- `npm run typecheck`, `npm run lint`: must stay clean

## How it works

- `src/lib/parse.ts`: **the core**. Rule-based interpreter (no AI, free and predictable), Spanish and English vocabularies always active: amounts (digits and words), dates ("ayer", "last Monday"), several expenses per sentence, delete/update commands and corrections ("no, eran 15" / "no, it was 15"). `lang` only changes number format and messages. Every new phrase it must understand gets a test in `src/lib/parse.test.ts` first, in both languages when it applies.
- `src/lib/i18n.ts`: every interface text, in `es` and `en`. The language lives in the `lang` cookie (`getLang()` on the server, `LangSwitch` on the client, `?lang=en` in any page URL). Never hard-code UI text in a component.
- Theme: light or dark in the `theme` cookie (`getTheme()`, `ThemeSwitch`, `?theme=dark`), as `data-theme` on `<html>`. Colours come from the CSS variables in `globals.css`; in dark mode `--color-white` is the raised surface, so `bg-white/…` follows. Use `text-[#fff]` for text that must stay white.
- `src/lib/categories.ts`: built-in types are stored with Spanish names; `categoryName()` translates them and `withLanguageKeywords()` adds their English keywords (dropping Spanish ones that clash, like "gas").
- `src/lib/say.ts`: runs a parsed command against the database and returns what the client needs to undo it.
- `src/lib/db.ts`: libSQL (`file:data/dashboard.db`; a Turso URL works the same). Tables `categories` (keywords as JSON) and `expenses` (amounts in **cents**, dates as `YYYY-MM-DD` local strings). Both have `kind` (`expense` | `income`): the `expenses` table holds income too, and a record always takes its category's kind. Schema changes go in `migrate()` as a new `PRAGMA user_version` step, never by editing the old ones: the real database must upgrade in place.
- Income in the parser (`kindOf`): only explicit words make a sentence income ("cobré", "me han pagado", "nómina", "got paid", "salary"); income type keywords alone do not ("30 en un regalo" stays an expense).
- `src/components/VoiceBox.tsx`: input that keeps the focus. Voice Flow (Handy, `paste_method = ctrl_v`) pastes the dictation there and it is processed at once (`inputType === "insertFromPaste"`). The browser microphone (Web Speech) is the fallback for the phone.
- `src/components/CarrotVoice.tsx` + `src/lib/carrot.ts`: the talking carrot that rises from the bottom while dictating. While a page is visible it keeps an EventSource on `/api/voice/events`. `src/lib/voice-bridge.ts` (server, Windows) follows Handy's log for the state, and runs `voice-helper.ts` (one PowerShell process) for the microphone level and to hide Voice Flow's bar while any page is connected, showing it again 1.5 s after the last one leaves. **Never change the Voice-Flow repo for this**: the Dashboard adapts to it from outside. The helper must never leave the bar hidden (it shows it on every way out, and heals a hidden one when it starts). Without Voice Flow, double Shift in the page calls `/api/voice/toggle` (Handy `--toggle-post-process`). Pure parts (Handy log, level, double Shift) are tested in `voice-level.test.ts`.
- Tasks: `src/lib/task-parse.ts` is their interpreter (add several, priority, done/undone, delete, focus; Spanish and English), tested in `task-parse.test.ts`; `src/lib/task-say.ts` applies it. Table `tasks` (`done_at` null = pending, `pomodoros`). `VoiceBox` takes the endpoint (`/api/say` or `/api/tasks/say`).
- Timers: pure logic in `src/lib/pomodoro.ts` and `src/lib/stopwatch.ts` (tested); `src/components/Timers.tsx` has both hooks, the card with the Pomodoro and Stopwatch tabs, and the shared dark full-screen `FocusScreen`. Timer state and settings live in localStorage; only the results go to the database (`tasks.pomodoros`, `tasks.seconds`).
- `src/components/FullscreenSwitch.tsx`: full screen of the whole page (`document.documentElement`), so the header and navigation stay usable; pages change without reloading, so it lasts. Remembered in localStorage and restored on the first click or key after a reload (browsers need a gesture). The focus mode's `useFullscreen` only leaves a full screen it entered itself.
- Timer controls are orange icon buttons (`IconButton` in `Timers.tsx`); the word stays as `aria-label` and tooltip.
- Unknown types are saved with `category_id = NULL`; the app asks, and the answer is learned as a keyword (`learnKeyword`).
- `src/middleware.ts`: Host and Origin checks for the API (DNS rebinding, CSRF).

## Conventions

- UI text in Spanish and English through `i18n.ts`; code, comments, docs and commits in English.
- Free only: no paid APIs. Settings come from environment variables (`.env.example`).
- Amounts are integers in cents everywhere except the parser's output (euros).
- Saving is immediate, with "Undo" ("Deshacer") in the toast: every action must stay undoable.
- **Motion rule**: everything that reacts to the user animates smoothly at 60 fps or more. Animate only `opacity` and `transform` (never `width`, `height`, `top`… frame by frame; progress bars use `scaleX`). Use the shared pieces: `anim-in` / `anim-out` / `anim-pop` and `.row-collapse` in `globals.css`; `usePresence` (exit animations), `useLeaving` (delete/tick off), `smooth` / `smoothState` / `smoothNavigate` (whole-page cross-fades for theme, page, month and language) in `src/lib/motion.ts`; `Segmented` for switches with a sliding highlight. Respect "reduce motion". Measure new animations (frames over 20 ms) before calling them done.
- Do not commit `data/` or `.env*`. Commits use the GitHub noreply address.
