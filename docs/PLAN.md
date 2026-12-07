# Life Hub v2: full rebuild plan

Glen chose a full rebuild on 7 Dec 2026. The bar he set is "excruciatingly pristine and hardcore functionality". The old dashboard keeps running at its current link until v2 matches every feature. Then he switches over.

- **Old dashboard:** artifact 13409fd3-69ee-4579-af7a-0a0abf066db0. A frozen copy of its code is in `legacy-index.html`, next to this file.
- **New dashboard:** a separate artifact, "Life Hub v2" (slug 8be8f655-29dd-46e7-bce9-32eacb87a72e, https://claude.ai/artifact/JH3mSK1JNhyU3e55X8vV4R). Its source is in `/mnt/project-files/lifehub-v2/src/`.
- **Data:** stays exactly where it is, in the Google Sheet "Life Hub" (1FpbNQsC36FqH6XQkdx_WXnn7hp7X6DVYCVT5JoIzWuw) and the Asana project "Life To-Dos" (1221217142517137). v2 reads and writes the same tabs and columns. Sheet changes stay additive only: no rows are ever deleted, and no tab is restructured.

## Standing rules (carried over unchanged)
- Helpers prepare and Glen approves. Nothing is sent, booked or bought without his yes.
- **Foundational rule:** all reasoning, wording, ideas, plans and communications of any kind are documented. Every agent action goes to the Agent Log, every sheet edit to the Change Log, and every conversation to Counsel Sessions.
- No account numbers, passwords or full ID numbers in the sheet.
- Address Glen as Sire or Majesty.

## What was wrong with v1 (why rebuild)
1. **Five separate conversation engines.** The weekly Counsel meeting, the Iteration counsel, the Elder chat, the bedtime food call and the voice check-in each had their own prompt, turn loop, save and voice code. Their behaviour drifted apart, fixes landed in one place only, and character consistency differed between them.
2. **Stale names inside prompts.** The data digest still labelled sections with the old helper names (Juniper, Sage, Basil, Ledger, Wren, Rio) while the Elders are Imhara, Oruna, Baskar, Qadrel, Seyla, Zarrin, Teyvar, Nashira and Ithrel. This feeds character drift.
3. **Hard-coded fallbacks.** AG_DEF and IIOO_DEF copied Elder data into code, alongside the Agents tab.
4. **Personality was edited in two places.** It could be changed on the Counsels-tab cards and in the Elder Manuscript popup.
5. **Elder chat lived on the Elder Manuscript tab, apart from the Counsel tab.**
6. **Layered patches.** v1 was one 445 KB file. Render hooks were wrapped five times, and functions were patched after the fact.
7. **Tabs never read.** The dashboard never read Goals, Savings, Insurance, Documents, Car, Work, Travel or Digital, so the Elders were blind to them. Imhara "looks after Goals" but could not see them.

## v2 architecture
Several small files served by one artifact, each with one job:

| File | Job |
|---|---|
| `index.html` | Shell, tab bar, styles, popup host |
| `js/core.js` | Capabilities (mcp, sample, tts, dictation, downloads); one sheet loader; one write queue that logs every edit (Change Log) with before and after; Asana; Calendar; helpers |
| `js/elders.js` | The single Elder registry, read only from the Agents tab: codex, personality, title, counsel, colour, standing instructions. Also the one prompt builder, `elderBlock(names)`, with the CHARACTER LOCK |
| `js/digest.js` | Domain digests, each owned by the Elder whose "Looks after" names the tab. Covers every tab, including the eight unread ones |
| `js/session.js` | **The one conversation engine.** A session has a type, participants, an agenda or brief, turn-taking, Glen's input (text or mic), a visible deliberation, outputs (minutes, decisions, proposals, a lock-in), voice, save to Counsel Sessions and Agent Log, End and summarise, and an archive. Meeting, Iteration review, Elder chat, bedtime food call and voice check-in are all types of it |
| `js/voice.js` | One voice layer: a queue, a status notice and Stop |
| `js/popups.js` | Floating, movable, resizable, multiple and pop-out windows |
| `js/views/*.js` | One file per tab |

## Tabs in v2
1. **Dashboard:** today, the ask box, Elder asks, review queue, week by hour, meals this week, coming up, events nearby.
2. **Meal Plan:** this week plus 4 weeks; approve and reject; drag; leftovers; per-week targets; Suggest; calendar; tonight's food routine; bedtime food call (as a session).
3. **People:** list, filters, bulk edits, table view and exports, single editor, relationship map, duplicates.
4. **Check-in:** daily check-in (form or voice session), weekly recap, reminders.
5. **Counsel:** every live session in one place (Survivalist meeting, Iteration review, Speak with the Elders, food call). Also the approval queue for proposals, and the session archive with summaries.
6. **My life:** charts, balance, streaks, body, highlights, baselines.
7. **Conversations:** Plaud recordings and the review queue.
8. **Log:** Agent Log, Change Log, readouts, filters, undo.
9. **Settings:** connections, foods and allergies, guests, meal rules and presets, meal settings, events preferences, profile, voice, resets.
10. **Elder Manuscript:** profiles only (codex, core direction, personality, settings, advanced, relational view).

## Feature checklist (parity with v1)
Each line is ticked when v2 has it and it has been checked.

### Dashboard
- [x] Greeting, date, last sync and next refresh countdown, Refresh now
- [ ] Connection pills (Asana, Calendar, Plaud, Schedules, Sheets, Spotify)
- [x] Ask box with mic, answers read aloud, tool use
- [x] Elder daily asks (focus timer, done or set aside, hear)
- [x] To review from your conversations
- [x] Your week, day by day (Calendar)
- [x] Meals this week
- [x] Coming up (Asana, bills, renewals, birthdays, errands)
- [x] Things to do nearby, Find events now (scheduled scout)
- [ ] Check-in status pill and pop-up

### Meal Plan
- [ ] Current week plus next 4; approve and reject; drag or tap to move
- [ ] Leftovers tray and placing leftovers
- [ ] Per-week target (+/−) saved to Meal Plan Weeks
- [ ] Suggest meals for empty days (respects rules, dislikes, guests, budget)
- [ ] Add approved meals to Google Calendar
- [ ] Evening routine card: 10-minute check-in, 30-minute planning, 15-minute food call; budget; calendar reminders
- [ ] Bedtime food call: private huddle (Imhara, Oruna, Qadrel), strict budget, Lock it in (Meals S/T), Asana pickup to-do

### People
- [ ] List with groups, missing-field filter, sort; add person
- [ ] Selection and bulk edits; talked today; add as meal guests; merge; delete with confirm
- [ ] Fields and groups management; duplicates; tidy; remove the example row
- [ ] Table view presets; print; CSV; printable page
- [ ] Single editor with previous and next
- [ ] Relationship map with shared interests; save link; Ask Claude

### Check-in and My life
- [ ] Daily check-in form, required questions, auto-save drafts, day picker
- [ ] Voice check-in hosted by Oruna (a session type)
- [ ] Weekly recap: confirm and lock
- [ ] Calendar reminders for the check-in and the weekly meeting
- [ ] My life charts (30 days, 90 days, year), balance, patterns, habits, autopilot, streaks, body, highlights, baselines, Apple Health sync

### Counsel
- [x] Survivalist meeting with a fixed running order and segments (money, food, activity, people…), minutes and action items
- [x] Iteration review: proposals saved as Proposed; approve or reject; backlog
- [x] Speak with the Elders: deliberation column and reply column
- [x] Session archive with summaries and subjects; the "Left open" save
- [x] Waiting for your approval panel; badges

### Conversations, Log, Settings, Elder Manuscript
- [ ] Plaud check now; filters; review cards; decided suggestions
- [ ] Log with filters, grouping, before and after, undo; readouts; Counsel actions column
- [ ] All settings sections listed above
- [x] Elder Manuscript tables, the ☰ popup, codex first, standing instructions, relational view

## Phases
1. Framework (core, elders, digest, session, voice, popups), Dashboard, Elder Manuscript, Counsel (all session types)
2. Meal Plan, Check-in, My life
3. People, Conversations, Log, Settings
4. Parity check against this list, emulator check of every tab, then Glen switches

## Decisions only Glen can make (kept in one list)
- Voice: ElevenLabs audio cannot play inside the dashboard viewer. Keep the plain built-in voice, or leave the voices silent?
- Agents columns E (Voice) and F (Pace) are now unused. Leave them, or relabel them "unused"? (No data is deleted either way.)
- Two Asana setup tasks are duplicated ("Turn on Gmail…" and "Turn on scheduled check-ins…"). OK to mark the extra copies complete?
- A disabled, older copy of the events scout scheduled task exists. OK to delete it?
- Scheduled helpers that the Asana tasks mention but that don't exist yet: morning list and Sunday review. Want them?
- Weekly food budget, evening routine times, athletedata setup and unmatched birthday people are still open from before.

## Progress log
- 7 Dec 2026, Phase 1 published: core.js (data, writes with before and after, logging, Asana, Calendar), elders.js (one registry with the codex first), data.js (digests that cover every tab, labelled by owner), session.js (one engine for the meeting, Elder Council, Iteration review and food call), ui.js (windows, voice, mic), and the Dashboard, Counsel and Elder Manuscript views. Checked in the emulator against mock data (test-mock.js). The ask box is now answered by Imhara in character, with the same sheet tools as before.
- Still to do in Phase 1 parity: the connection pills for Plaud and Spotify, and the check-in pill (both come with Phase 2).

### Dec 7, 11:55 AM: Glen's decisions, and the family page
- Voices: Glen chose the plain built-in voice (tts) for Elder lines. v2 keeps reading aloud with it.
- Duplicate Asana to-dos closed (marked complete, with a note): "Turn on Gmail for this project" and "Turn on scheduled check-ins in project settings". The longer originals stay open.
- Deleted the disabled duplicate events scout (trig_01V9E64CtVRg2srbdYUtiw7b). The active scout (trig_01SXqQ8x1u6mS5CJXNGNNVrv) is untouched.
- New scheduled helpers (each run starts a new thread in this project, push notification on finish, reads only, writes one Agent Log row):
  - Morning list, daily 7:41 AM ET (trig_01NShtR39BtQgpNV8iJy6UDb).
  - Sunday review, Sundays 5:37 PM ET (trig_01BVwE2DK5dfGTFChPaRZ5Pt).
- Glen asked for an admin login plus logins for friends and family to ask the Counsel how he is doing. Built as a separate page so the full dashboard is never exposed:
  - "How Glen is doing · Ask the Counsel", slug 34235ae4-0952-47d2-b4b1-870ef2e58fe4, https://claude.ai/artifact/7SRE1xwnPfAa37VCfQAnAo. Source copy: family-index.html.
  - Logins are Claude accounts: Glen invites each person in the page's Share menu as Contributor. Glen (owner) gets the admin view automatically.
  - Admin: the Counsel drafts an update from Daily Log and Meals; Glen edits and publishes. Two tiers: Friend (summary, plans, note) and Family (also wellbeing numbers and good moments).
  - Enforced by database rules: each person can read only their own copy (for/<their id>); only Glen writes it. Questions are saved per person (asks/<id>), readable only by Glen and the asker. Each question is saved before it is answered, so every exchange is documented.
  - The Elders answer only from what that person was sent, in character (codex), never inventing, never money, medical specifics or other people.

### Dec 7, 12:15 PM: Glen chose "Go hosted now"
- Plan: a static site plus server functions on Vercel, with Supabase for sign-in and family access. The Elders use the Claude API, voices use ElevenLabs, and Sheets and Calendar go through a Google service account. Asana uses a personal access token.
- Written so far (in lifehub-hosted/api): a server endpoint that speaks the same tool names as the in-Claude dashboard (Sheets, Asana, Calendar), a Claude API endpoint, an ElevenLabs endpoint that picks each Elder's voice from the Agents tab, and a public config endpoint.
- Not done: the browser sign-in and the adapter that connects the dashboard to these endpoints. This session could not write the sign-in part. It needs another approach.
- No GitHub account is linked yet, so the code can't be put in a repository or deployed from here.
