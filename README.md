# Dashboard: voice expense tracker

Say what you spent and it is recorded: *"12,50 en el súper y 30 de gasolina"* becomes two expenses, each with its type, and a monthly pie chart shows where the money goes. Built to be the opposite of tedious: no forms, nothing to confirm, and everything can be undone.

## Features

- **Speak or type**: works with [Voice Flow](https://github.com/AkaAlexander/Voice-Flow) (double Shift, the text is pasted and processed at once), the browser microphone, or the keyboard.
- **Several expenses per sentence**: *"10 de gasolina y 5 de café"*.
- **Spanish as it is spoken**: *"12,50"*, *"doce con cincuenta"*, *"veinte pavos"*, *"un euro y medio"*; dates such as *"ayer"*, *"el lunes"*, *"el día 3"*.
- **Edit by voice**: *"borra el último"*, *"cambia el de gasolina de ayer a 40"*, *"no, eran 15"*, *"no, era de ropa"*.
- **Learns your words**: when it does not know a type (*"15 en Cortefiel"*) it asks once, by voice or with a tap, and remembers it.
- **Monthly pie chart** by type, with totals, and a list grouped by day where any expense can be edited.
- **Editable types** with their keywords.
- **Free and local**: no paid APIs and no AI; the data stays on your PC.

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 (Urbanist font) · libSQL (SQLite) · zod · Vitest

## Getting started

```bash
npm install
npm run dev      # http://127.0.0.1:3040
```

Optional settings are in [`.env.example`](.env.example).

## How it works

```mermaid
flowchart LR
  V[Voice Flow / mic / keyboard] -- text --> B[Text box]
  B --> S["/api/say"]
  S --> P["parse.ts<br/>(rules, no AI)"]
  P -- add / delete / update --> DB[(SQLite)]
  DB --> UI[Pie chart + list]
  UI -- Deshacer --> DB
```

The interpreter in `src/lib/parse.ts` finds amounts, dates and keywords, splits the sentence into expenses and recognises commands. It is rule-based on purpose: instant, free and predictable.

## Tests

```bash
npm test
npm run typecheck
npm run lint
```

## Privacy & security

- Runs on `127.0.0.1`; the API only accepts requests from the app itself (Host and Origin checks).
- With Voice Flow, speech recognition is local too. The browser microphone (Chrome/Edge) sends audio to Google or Microsoft to transcribe it.

## Roadmap

- Phase 2: use it from the phone with the same data (Turso, or the PC on the local network).
- Optional local AI for unusual phrasings.

## License

[MIT](LICENSE) © AkaAlexander
