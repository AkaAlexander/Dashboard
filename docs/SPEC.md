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
5. Income too: *"got paid 1,800"* / *"cobré 1.800 de nómina"*, so the month shows its **balance**.
6. A **to-do list**, said the same way (*"comprar pan y llamar al médico"*), with a **Pomodoro** timer that turns the page into a dark, full-screen focus mode.

## MVP

- [x] Dictate an expense (amount + type, optional date: "yesterday", "last Monday") and save it.
- [x] Visible confirmation of what was understood, with one-tap undo.
- [x] Change and delete by voice (and by tapping the list, in case the voice fails).
- [x] Several expenses in one sentence: "10 for gas and 5 for coffee" → two records.
- [x] Types with keywords: "supermarket", "Lidl" → Groceries.
- [x] When the type is unknown, **ask** (pick from the list or say it) and **learn** the word for next time.
- [x] Monthly pie chart by type + month total; switch months.
- [x] Interface and voice commands in Spanish and English (ES · EN switch).
- [x] Income with its own types, said by voice or added by hand, and the month's balance (income − spending).
- [x] To-do list by voice or by hand: several tasks per sentence, priority (high, normal, low), done, delete, change priority; pending and total counts on top.
- [x] Pomodoro on a task: customizable focus, break, long break and interval; full-screen dark focus mode showing only the clock; chime and notification; pomodoros counted per task.
- [x] Stopwatch next to the Pomodoro (a second tab): counts up with no breaks, same focus mode; finishing shows the total and adds it to the task.
- [x] Works on the PC (phase 1), ready to move to the phone without a rewrite (phase 2).

## Out of scope (for now)

- Budgets, savings and goals.
- Recurring income or expenses added automatically.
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
| Income | Same records with a `kind` (expense or income); income types are separate. A sentence is income only with a word like "cobré", "me han pagado", "nómina", "got paid", "salary"; it carries on through the sentence until an expense word or a clear expense type appears | "30 en un regalo" must stay an expense even though "regalo" is an income keyword. |
| Balance | Top card: balance of the month, with income and spending under it; the list mixes both (income in green, with "+"); the pie chart stays for spending | One glance answers "how am I doing this month?" |
| Tasks | Own rule-based interpreter (`task-parse.ts`): text and priority only (no due dates). A sentence with no command adds tasks; "y" / "and" splits tasks only before a verb ("comprar pan y leche" is one task). Imperatives that are also commands ("quita…", "remove…", "finish…") only act when that task exists | Dictating a list must be as quick as an expense; no dates keeps it short. |
| Pomodoro | 25/5/15 and a long break every 4 by default, all adjustable, next period starts on its own (optional). Timer and settings in localStorage; the pomodoro count per task in the database. Focus mode: full screen, dark, only the clock; controls show when the mouse moves; Space pauses, Esc leaves | The focus mode should hide everything else; a reload must not lose a session. |
| Stopwatch | A tab beside the Pomodoro; only one timer runs at a time (starting one finishes the other, keeping its time). Time per task in `tasks.seconds`; the ring goes round once a minute | To see how long a task took, without breaks. |
| Navigation | Tasks first; Finances is a menu with the overview and the expense and income types | The types belong to the money side, not to the tasks. |
| Design | Soft frosted cards, pastel-orange accent, Urbanist font; light and dark mode (a `theme` cookie, like the language) | Calm and pleasant to open every day. |

## Answered questions

| Question | Answer |
|---|---|
| Phone | Android |
| Hosting | PC only, for now |
| Unknown type | Ask and learn the word |
| Several expenses per sentence | Yes |
| Save or confirm | Save at once, with "Undo" |
| Microphone on the PC | Voice Flow (double Shift) |
| Dictation feedback | A talking carrot rises from the bottom of the page. While a Dashboard page is on screen, the Dashboard hides Voice Flow's floating bar (Voice Flow keeps running and is not modified) so they never overlap; it comes back when the page is hidden or closed. Without Voice Flow, double Shift in the page dictates through Handy |
| Editing types | Yes, in "Types" (name, color, keywords) |
| Languages | Spanish and English |
| Task fields | Text and priority |
| Pomodoro | Customizable lengths and interval, with defaults |
| Pomodoro and tasks | Pick a task; it asks whether it is finished |
| Period end | Sound and notification |
| Income types | Yes, like expenses (editable in "Types") |
| Recurring income (salary) | No: you say it when it arrives |
| Where the balance shows | In the top summary card |

## Success criterion

For a month, I record **all** my expenses by voice without opening a single form, and the month's chart matches reality.
