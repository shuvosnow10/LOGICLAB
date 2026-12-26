# LOGICLAB — Digital Electronics Laboratory

Interactive virtual digital electronics laboratory featuring a real-time 4-state breadboard simulator, virtual university-style digital logic trainer kit, verified TTL/CMOS IC catalog, experiment checker, waveform viewer, and read-only AI tutor assistant.

## Development

```bash
npm install
npm run dev
```

## Build, Lint & Test

```bash
npm run lint
npm run build
npm test
```

## Assistant setup

The read-only LogicLab Assistant streams replies from Google's Gemini API through a server-only endpoint (`POST /api/chat` in `api/chat.ts`). Your API key is never exposed to the browser bundle.

1. **Create a key in Google AI Studio**: Open [Google AI Studio](https://aistudio.google.com/), create an API key for your project, and keep it private.
2. **Configure Vercel environment variables**: In your Vercel **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` (required): your Google AI Studio API key.
   - `GEMINI_MODEL` (optional): defaults to `gemini-3.5-flash`.
   - `ALLOWED_ORIGINS` (optional): comma-separated allowed origins (defaults to same-host verification).
   - `ASSISTANT_ENABLED` (optional): set to `false` to disable the assistant endpoint (`503`).
3. **Redeploy**: Trigger a new Vercel deployment so the serverless function picks up the updated environment variables.
4. **Set a usage limit in Google AI Studio**: In Google AI Studio / Google Cloud Console API settings, configure daily/monthly quota or spending caps on your API key to control usage.

### Local development with `.env.local`

Copy `.env.example` to `.env.local` and add your server-only `GEMINI_API_KEY` (never prefix it with `VITE_`). Vite's dev middleware serves `POST /api/chat` locally using `loadEnv` so non-`VITE_` variables stay strictly on the server.
