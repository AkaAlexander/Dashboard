# Dashboard: voice expense tracker

> Status: **MVP working** (2026-12-25), in Spanish and English. Next: real-world use.

## Problem

Tracking expenses is tedious: open an app, pick a category, type the amount… and you end up giving up.
I want to record an expense **by saying it out loud**, on the computer or the phone, in a couple of seconds.

## User

Just me. **Phase 1: PC only** (browser on `localhost`). Phase 2: also from the phone (Android), with the same data.

## Main idea

1. I press the microphone and say: *"12.50 at the supermarket"*.
2. The text becomes a record: **amount** €12.50, **type** Groceries, **date** today.
3. Also by voice: *"delete the last one"*, *"change the supermarket one from yesterday to 15 euros"*.
4. A **pie chart** shows which types the month's money went on.

## MVP

- [x] Dictate an expense (amount + type, optional date: "yesterday", "last Monday") and save it.
- [x] Visible confirmation of what was understood, with one-tap undo.
- [x] Change and delete by voice (and by tapping the list, in case the voice fails).
- [x] Several expenses in one sentence: "10 for gas and 5 for coffee" → two records.
- [x] Types with keywords: "supermarket", "Lidl" → Groceries.
- [x] When the type is unknown, **ask** (pick from the list or say it) and **learn** the word for next time.
- [x] Monthly pie chart by type + month total; switch months.
- [x] Interface and voice commands in Spanish and English (ES · EN switch).
- [x] Works on the PC (phase 1), ready to move to the phone without a rewrite (phase 2).

## Out of scope (for now)

- Income, budgets, savings and goals.
- Bank connections or statement imports.
- Several users or shared expenses.
- Several currencies.
- Access from the phone (phase 2).

## Data

- Record: `id, amount, type, description, said (the original sentence), date, created`.
- Built-in types: Groceries, Restaurants, Transport, Gas, Home, Bills, Entertainment, Health, Clothes, Subscriptions, Other. They are stored with their Spanish names and translated on screen; types you create keep the name you give them.
- Personal data: stored on my PC only. (Exception: with the browser microphone, the audio goes through the browser's speech recognition.)

## Constraints

- **Completely free**: no paid APIs.
- Must understand spoken Spanish and English: "doce con cincuenta", "12,50", "veinte pavos", "twelve fifty", "12.50", "twenty bucks".

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Speech → text | **Voice Flow** on the PC (local, pastes the text with Ctrl+V); browser microphone (Web Speech) as the fallback on the phone | Free, no server. Phone: Android, where it works well. Note: the browser sends the audio to Google/Microsoft. A fully local option later: Whisper. |
| Text → record | Own rule-based parser (amounts, dates and keywords in Spanish and English) | Free, instant, predictable, no AI. Local AI (Ollama) only as an option for unusual sentences. |
| Languages | Both vocabularies always active; the ES · EN switch (a cookie) sets the interface, the number format ("1.200" vs "1,200") and the messages | You can speak either language; the parser needs no setting. |
| App | Next.js + TypeScript + Tailwind | Same stack as The Carrot Book. |
| Chart | Hand-made SVG (donut and bar) | No dependencies; simple interactive chart. |
| Data | Local SQLite (libSQL) on the PC | Phase 1 is PC only. libSQL can move to Turso or open to the phone in phase 2 without code changes. |
| Design | Soft frosted cards, pastel-orange accent, Urbanist font | Calm and pleasant to open every day. |

## Answered questions

| Question | Answer |
|---|---|
| Phone | Android |
| Hosting | PC only, for now |
| Unknown type | Ask and learn the word |
| Several expenses per sentence | Yes |
| Save or confirm | Save at once, with "Undo" |
| Microphone on the PC | Voice Flow (double Shift) |
| Editing types | Yes, in "Types" (name, color, keywords) |
| Languages | Spanish and English |

## Success criterion

For a month, I record **all** my expenses by voice without opening a single form, and the month's chart matches reality.
