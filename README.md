# devPilot

Chat with your GitHub repositories using RAG. Built from Chai aur Code's
"Complete Java Springboot project with RAG and GenAI" (original code: github.com/Aestheticsuraj234/devPilot),
adapted to use **Google Gemini** and a **Neon** cloud database.

| Part | Tech |
|---|---|
| `backend/` | Spring Boot 4.1, Java 21, Spring Security + GitHub OAuth, JPA, Spring AI 2.0 |
| AI | Chat: **Groq** (`openai/gpt-oss-120b`). Search embeddings: **local** `all-MiniLM-L6-v2` (runs inside the backend, no API, no limits) |
| Vector DB | Postgres + pgvector on Neon (`vector_store` table, 384-dim embeddings) |
| `client/` | Next.js 16, React 19, Tailwind, shadcn/ui, streaming markdown |

## How it works (the RAG flow)

1. **Login** with GitHub OAuth → your GitHub token is stored encrypted in `users`.
2. **Sync repos** → your GitHub repositories are saved in `repositories`.
3. **Index a repo** → the branch is downloaded as one zip, code files are split into line-numbered
   chunks (`CodeChunker`), turned into 384-number vectors by the local model, and stored in `vector_store`.
   You can **pause** (progress is kept, even across restarts), **resume** or **cancel** (chunks deleted).
4. **Chat** → your question is embedded, the most similar chunks are fetched (`CodeContextRetriever`,
   optionally limited to one file), put into a prompt with the last 6 messages, and Groq streams the
   answer over SSE with file + line citations, then suggests 3 follow-up questions.

## Features

- **Choose your AI**: switch between Groq, Gemini and OpenRouter's free models at any time (header pill
  or Settings). Each provider shows how much of today's free quota is used, with a rough estimate per chat
  question and per interview.
- **Choose the indexing model**: Gemini, OpenRouter's free embedding model (NVIDIA Nemotron) or Voyage AI
  (`voyage-code-3`, tuned for code). One model indexes for the whole app; switching asks for confirmation
  and clears the index, because vectors from different models can't be mixed.
- **Indexing estimate**: before indexing, see roughly how many chunks a repo makes and what share of the
  active indexing model's free allowance that uses.
- **Repo insights**: languages, folders, biggest files, test files and the detected tech stack.
- **Code map**: interactive graph of which file imports which (Java, Kotlin, JS/TS, Python). Hover to
  trace, click to open the file.
- **Docs writer**: README, architecture overview (with a Mermaid diagram), API reference or resume points,
  written from the indexed code. Copy or download as Markdown.
- **Interview history**: score over time, weakest and strongest topics, past reports.

- **Interview mode**: an AI interviewer asks questions about *your* repository (intern / junior / senior,
  whole project / backend / frontend / system design). Each question is written from real code, each answer
  is scored 0–10 with what worked, what to improve and a model answer, and you get a final report with next
  steps. Answer by typing or speaking (browser speech recognition); questions can be read aloud.
- **Code viewer**: click any source chip to open the file inside DevPilot with the cited lines highlighted
  (syntax-coloured), or open it on GitHub.
- Animated landing demo, animated lists, filters, score rings and feedback cards (`motion`)

- Repositories list with status filters, inline progress, current file and time left
- Pause / Resume / Cancel indexing; Re-index anytime
- Chat with history, streaming answers, sources linked to exact GitHub lines, Copy, Regenerate
- **Files** tab: browse every indexed file and ask about one file only
- Follow-up question suggestions after each answer
- Export a chat as Markdown
- **⌘K / Ctrl+K** command palette: jump to any repo, sync, switch theme, settings, log out
- Light / dark / system theme

## One-time setup

### 1. Create a GitHub OAuth App
GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**
- Homepage URL: `http://localhost:3000`
- Authorization callback URL: `http://localhost:8080/login/oauth2/code/github`

Copy the **Client ID**, click **Generate a new client secret**, and paste both into `backend/.env`.

### 2. Get AI keys
- Gemini (needed for indexing, optional for chat): https://aistudio.google.com/apikey → `GEMINI_API_KEY=`
- Groq (chat): https://console.groq.com/keys → `GROQ_API_KEY=`
- OpenRouter (free chat models, optional): https://openrouter.ai/keys → `OPENROUTER_API_KEY=`

### 3. Check `backend/.env`
All of these must be filled in (no quotes, no spaces around `=`):
`DB_URL, DB_USERNAME, DB_PASSWORD, GEMINI_API_KEY, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET,
TOKEN_ENCRYPTOR_PASSWORD, TOKEN_ENCRYPTOR_SALT`, plus at least one of `GROQ_API_KEY` / `OPENROUTER_API_KEY`
(or use Gemini for chat too). See `backend/.env.example` for every setting.

`client/.env.local` already contains `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080`.

## Run it (two terminals)

```bash
# Terminal 1 – backend (http://localhost:8080)
cd ~/"Java Development/devPilot/backend"
./mvnw spring-boot:run
```

```bash
# Terminal 2 – frontend (http://localhost:3000)
cd ~/"Java Development/devPilot/client"
npm install        # first time only
npm run dev
```

Open http://localhost:3000 → **Continue with GitHub** → **Index repository** on a small repo →
when it shows *Ready*, click **Chat** and ask questions about the code.

## Things to know

- **Indexing models and their free limits** (switch in the AI panel → Indexing model):
  - Gemini `gemini-embedding-001`: about 1,000 chunks a day, resets at midnight Pacific (1:30 PM IST).
  - OpenRouter `nvidia/nemotron-3.5-embed-1b:free`: counts requests (64 chunks each), shared with OpenRouter's
    free chat models (50 a day without credits). Free endpoints may keep and train on what you send:
    fine for public repos, avoid for private ones.
  - Voyage AI `voyage-code-3`: one-time free tokens (`VOYAGE_API_KEY`). Without a payment method Voyage allows
    3 requests a minute; raise `VOYAGE_REQUESTS_PER_MINUTE` after adding one.
- **Only the owner can switch the indexing model** on the deployed site: set `ADMIN_GITHUB_USERS` to your
  GitHub username.
- **Switching search models needs a re-index.** On startup DevPilot checks the vector size; if it changed
  it recreates `vector_store` and marks repositories "Not indexed".
- **Free-tier limits** used for the usage % live in `application.properties` (`app.ai.limits.*`).
  OpenRouter's real count comes from your key.
- Limits you can tune in `application.properties`: `app.indexing.chunk-size`, `app.indexing.max-files`,
  `app.indexing.max-file-bytes`.
- `.env` and `.env.local` are git-ignored. Never commit or share them.
- `_to_delete/` holds temporary setup files – safe to delete.

## Deploy (Render + Vercel + Neon)

- **Backend → Render**: Web Service, Docker, root directory `backend` (uses `backend/Dockerfile`),
  health check `/actuator/health`. Set every variable from `backend/.env.example`, with
  `FRONTEND_URL`, `CORS_ORIGINS` and `OAUTH_REDIRECT_BASE` = the Vercel address.
- **Frontend → Vercel**: root directory `client`. Set `BACKEND_URL` = the Render address and
  `NEXT_PUBLIC_API_BASE_URL=same-origin`. The site forwards `/api`, `/oauth2` and `/login/oauth2` to the
  backend, so login cookies stay first-party.
- **GitHub OAuth (production)**: a second OAuth App with Homepage = the Vercel address and callback
  `https://<vercel address>/login/oauth2/code/github`. Put its id/secret in Render.
- **Database**: the same Neon database works for local and deployed.
- Render's free server sleeps after 15 minutes without traffic; the first request then takes about a minute.

## Project map

```
backend/src/main/java/devPilot/backend
├── config/        SecurityConfig, CorsConfig, CryptoConfig, AppConfig (executors), DatabaseSetup + StartupCleanup (migrations)
├── controllers/   AuthController (/api/auth), RepoController (/api/repos), ChatController (/api/chat), InterviewController (/api/interviews)
├── entity/        User, Repository, ChatSession, ChatMessage, Interview, InterviewTurn, IndexStatus, MessageRole
├── repository/    Spring Data JPA repositories
├── security/      GithubOAuth2UserService, AppUserPrincipal, CurrentUser
├── services/      UserService, RepoService, ChatService
│   ├── interview/ InterviewService (grounded questions, grading, report)
│   ├── github/    GithubApiClient (zip download), GitHubRateLimiter
│   ├── indexing/  IndexingService (start/pause/resume/cancel), CodeChunker, CodeFileFilter
│   └── ai/        AiQuota (limits + friendly errors), CodeContextRetriever, ChatPromptBuilder, ChatStreamHandler, CitationMapper
├── dto/  exceptions/
client/
├── app/           landing, login, auth/callback, dashboard (repos, settings), chat/[repoId]
├── app/interview/[repoId]                   Interview mode (setup, session, report)
├── components/interview/                   score ring, setup, session, report
├── components/code/code-viewer.tsx         in-app code viewer (shiki)
├── components/landing/live-demo.tsx        animated landing demo
├── components/layout/command-palette.tsx   ⌘K palette
├── components/  hooks/  lib/api.ts
└── proxy.ts       redirects to /login when not signed in
```

## Chapters (from the video)

- [x] Project setup & database (Neon + pgvector)
- [x] Users, JPA & API basics
- [x] GitHub OAuth
- [x] Frontend shell, landing page & auth flow
- [x] GitHub repository sync (backend + frontend)
- [x] Code indexing pipeline (RAG)
- [x] Index status & vector retrieval
- [x] RAG chat backend (sessions, prompts, SSE streaming)
- [x] Chat UI (streaming markdown & citations)
