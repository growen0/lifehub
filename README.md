# Life Hub

Glen's Life Hub: a dashboard over the "Life Hub" Google Sheet, Asana and Google Calendar, run by the Counsel of Elders.

## Layout
- `public/` the dashboard (v2, plain ES modules, no build step).
- `api/` server functions for Vercel. They keep every secret on the server:
  - `tool.js`: Google Sheets, Google Calendar and Asana, using the same tool names the dashboard used inside Claude.
  - `claude.js`: the Elders' thinking (Claude API).
  - `tts.js`: each Elder's ElevenLabs voice, from the Agents tab, column N.
  - `config.js`: public sign-in settings.
- `family/` the "How Glen is doing" page (currently runs inside Claude).
- `legacy/` the original dashboard (v1), kept for reference.
- `docs/PLAN.md` the rebuild plan, decisions and progress log.

## Status
The server side is written. The browser sign-in and the adapter that connects `public/` to `api/` are not done yet, so the hosted site doesn't work yet.

## Settings (Vercel → Project → Settings → Environment Variables)
Enter these in Vercel only, never in this repository.

| Name | What it is |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | From the Supabase project (Settings → API). |
| `ADMIN_EMAILS` | Glen's sign-in email. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | The key file of a Google Cloud service account with the Sheets and Calendar APIs enabled. Share the Life Hub sheet with its email (Editor), and the calendar too ("Make changes to events"). |
| `GOOGLE_CALENDAR_ID` | Glen's calendar ID (usually his Gmail address). |
| `SHEET_ID` | `1FpbNQsC36FqH6XQkdx_WXnn7hp7X6DVYCVT5JoIzWuw` |
| `ASANA_TOKEN` | An Asana personal access token. |
| `ANTHROPIC_API_KEY` | A Claude API key (console). |
| `CLAUDE_MODEL` | Optional. Defaults to `claude-sonnet-5-5`. |
| `ELEVENLABS_API_KEY` | An ElevenLabs API key. |
| `ELEVENLABS_MODEL`, `DEFAULT_VOICE` | Optional. |
