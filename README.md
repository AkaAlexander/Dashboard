# Dashboard: voice expense tracker

Say what you spent and it is recorded: *"12.50 at the supermarket and 30 for gas"* becomes two expenses, each with its type, and a monthly pie chart shows where the money goes. Built to be the opposite of tedious: no forms to fill, nothing to confirm, and everything can be undone.

![Dashboard with a month of sample expenses](docs/screenshot.png)

Available in English and Spanish: switch with the **ES · EN** button, and speak either language.

## Features

- **Speak or type**: works with [Voice Flow](https://github.com/AkaAlexander/Voice-Flow) (double Shift: the dictation is pasted and processed at once), with the browser microphone, or with the keyboard.
- **Several expenses per sentence**: *"10 for gas, 5 for coffee and 8 at the movies"*.
- **Natural amounts and dates**: *"12.50"*, *"twelve fifty"*, *"twenty bucks"*, *"twelve and a half"*, *"yesterday"*, *"last Monday"*, *"on the 3rd"*, *"November 28"*.
- **Edit by voice**: *"delete the last one"*, *"change the gas one from yesterday to 40"*, *"no, it was 15"*, *"no, it was clothes"*.
- **Learns your words**: when it does not know a type (*"15 at Cortefiel"*) it saves the expense, asks once (by voice or with a tap) and remembers the answer.
- **Undo everything**: every action shows a toast with *Undo*.
- **English and Spanish**: the whole interface, dates and number formats switch language; the voice commands work in both (*"12,50 en el súper y 30 de gasolina"*, *"borra el último"*, *"no, eran 15"*).
- **Month at a glance**: total, daily average, top types, a bar split by type and a pie chart.
- **Manual entry** with type chips, and any expense can be edited from the list.
- **Editable types**: name, color and keywords.
- **Free and local**: no paid APIs and no AI; the data stays on your PC.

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
| `ALLOWED_HOSTS` | – | Extra host names allowed to reach the API (e.g. the PC's name on your network) |

## How it works

```mermaid
%%{init: {"theme": "base", "flowchart": {"wrappingWidth": 420, "nodeSpacing": 70, "rankSpacing": 55}, "themeVariables": {"fontSize": "20px", "primaryColor": "#fde9da", "primaryBorderColor": "#f4a470", "primaryTextColor": "#1f1a17", "lineColor": "#8a7f77", "edgeLabelBackground": "#ffffff"}}}%%
flowchart TB
  A["🎙️ You speak or type<br/>Voice Flow · microphone · keyboard"]
  B["🧠 parse.ts understands it<br/>amounts · dates · types · commands"]
  C{"Known type?"}
  E["❓ Asks once and learns the word"]
  D[("💾 Saved on your PC (SQLite)")]
  F["📊 Summary, list and pie chart"]
  A --> B --> C
  C -- yes --> D
  C -- no --> E --> D
  D --> F
  F -. Undo .-> D
```

- The text box keeps the focus. Voice Flow pastes the dictation with Ctrl+V, and the paste is sent straight away.
- `src/lib/parse.ts` turns the sentence into a command: it finds amounts (in digits or words), dates and type keywords, splits it into one expense per amount, and recognises delete, change and correction commands. It knows English and Spanish at the same time; the chosen language only decides whether "1,200" or "1.200" is a thousand. It is rule-based on purpose: instant, free and predictable.
- Built-in types are stored once and shown in the chosen language; in English they also understand their usual English words (groceries, rent, gas…).
- `src/lib/say.ts` applies the command and returns what the page needs to undo it.
- Amounts are stored in cents, and dates as plain local `YYYY-MM-DD` strings.

## Tests

```bash
npm test           # parser tests with real English and Spanish sentences
npm run typecheck
npm run lint
```

## Privacy & security

- Runs on `127.0.0.1`. The API only answers requests from the app itself: Host and Origin checks protect against DNS rebinding and CSRF.
- Expenses are kept in a local file (`data/`), which is never committed.
- With Voice Flow, speech recognition happens on your PC. The browser microphone (Chrome or Edge) sends audio to Google or Microsoft to transcribe it.
- The font is downloaded at build time and served by the app, so the browser does not contact Google Fonts.

## Roadmap

- Phase 2: use it from the phone with the same data (Turso, or the PC on the local network).
- Export to CSV.
- Optional local AI for unusual phrasings.

## Development notes

- The idea, scope and decisions are in [docs/SPEC.md](docs/SPEC.md).
- [CLAUDE.md](CLAUDE.md) explains the project to AI coding assistants. Every new phrase the parser must understand gets a test first.

## License

[MIT](LICENSE) © AkaAlexander
