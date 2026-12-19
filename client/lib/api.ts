export type IndexStatus = "PENDING" | "INDEXING" | "PAUSED" | "READY" | "FAILED";

export type User = {
  id: string;
  githubId: number;
  githubUsername: string;
  displayName: string;
  avatarUrl: string | null;
};

export type Repository = {
  id: string;
  githubRepoId: number;
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  language: string | null;
  htmlUrl: string | null;
  description: string | null;
  indexStatus: IndexStatus;
  indexedAt: string | null;
  chunkCount: number;
  filesTotal: number;
  filesProcessed: number;
  errorMessage: string | null;
  currentFile: string | null;
  secondsLeft: number | null;
};

export type IndexStatusResponse = {
  repositoryId: string;
  indexStatus: IndexStatus;
  filesTotal: number;
  filesProcessed: number;
  chunkCount: number;
  indexedAt: string | null;
  errorMessage: string | null;
  currentFile: string | null;
  secondsLeft: number | null;
};

export type IndexedFile = {
  path: string;
  language: string | null;
  chunks: number;
};

export type FileContent = {
  path: string;
  language: string | null;
  totalLines: number;
  content: string;
};

export type InterviewLevel = "intern" | "junior" | "senior";
export type InterviewFocus = "general" | "backend" | "frontend" | "architecture";

export type InterviewFeedback = {
  summary: string;
  strengths: string[];
  improvements: string[];
  idealAnswer: string | null;
};

export type InterviewTurn = {
  id: string;
  position: number;
  topic: string | null;
  question: string;
  sources: Citation[];
  answer: string | null;
  score: number | null;
  feedback: InterviewFeedback | null;
};

export type InterviewReport = {
  summary: string;
  strengths: string[];
  improvements: string[];
  nextSteps: string[];
};

export type Interview = {
  id: string;
  repositoryId: string;
  level: InterviewLevel;
  focus: InterviewFocus;
  totalQuestions: number;
  status: "ACTIVE" | "COMPLETED";
  overallScore: number | null;
  report: InterviewReport | null;
  turns: InterviewTurn[];
  createdAt: string;
  completedAt: string | null;
};

export type InterviewSummary = {
  id: string;
  level: InterviewLevel;
  focus: InterviewFocus;
  status: "ACTIVE" | "COMPLETED";
  overallScore: number | null;
  answered: number;
  totalQuestions: number;
  createdAt: string;
};

export type ChatSession = {
  id: string;
  repositoryId: string;
  title: string;
  createdAt: string;
};

export type Citation = {
  filePath: string;
  startLine: number | null;
  endLine: number | null;
  language: string | null;
};

export type ChatMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: Citation[];
  createdAt: string;
};

export type AiProviderId = "groq" | "gemini" | "openrouter";

export type AiModelOption = { id: string; name: string; contextLength: number | null };

export type AiProviderUsage = {
  id: AiProviderId;
  name: string;
  model: string;
  configured: boolean;
  active: boolean;
  requestsToday: number;
  requestLimit: number;
  tokensToday: number;
  tokenLimit: number;
  percentUsed: number;
  percentPerQuestion: number;
  percentPerInterview: number;
  rateLimited: boolean;
  exactCount: boolean;
  models: AiModelOption[];
};

export type AiUsage = {
  activeProvider: AiProviderId;
  providers: AiProviderUsage[];
  embedding: EmbeddingUsage;
  embeddings: EmbeddingUsage[];
  canChangeEmbedding: boolean;
  resetsAt: string;
};

export type EmbeddingProviderId = "gemini" | "openrouter" | "voyage";

export type EmbeddingUsage = {
  id: EmbeddingProviderId;
  provider: string;
  model: string;
  configured: boolean;
  active: boolean;
  requestsToday: number;
  requestLimit: number;
  unit: string;
  resetsDaily: boolean;
  percentUsed: number;
  rateLimited: boolean;
  privacyNote: string;
};

export type IndexEstimate = {
  files: number;
  estimatedChunks: number;
  percentOfDaily: number;
  remainingToday: number;
  fitsToday: boolean;
  estimatedMinutes: number;
  units: number;
  unit: string;
};

export type RepoInsights = {
  files: number;
  lines: number;
  chunks: number;
  testFiles: number;
  stack: string[];
  languages: { name: string; files: number; lines: number; percent: number }[];
  folders: { name: string; files: number; lines: number }[];
  largestFiles: { path: string; language: string; lines: number }[];
};

export type CodeMapNode = { id: string; label: string; group: string; language: string; lines: number; degree: number };
export type CodeMap = {
  mode: "imports" | "folders";
  nodes: CodeMapNode[];
  edges: { source: string; target: string }[];
  hiddenNodes: number;
};

export type DocsKind = "readme" | "architecture" | "api" | "resume";
export type DocsResult = { kind: DocsKind; title: string; markdown: string; provider: string; percentUsed: number };

export type InterviewStats = {
  completed: number;
  average: number | null;
  best: number | null;
  latest: number | null;
  trend: number | null;
  history: { id: string; repositoryId: string; date: string; score: number; level: string; focus: string }[];
  weakTopics: { topic: string; averageScore: number; answered: number }[];
  strongTopics: { topic: string; averageScore: number; answered: number }[];
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Where the backend is. Locally: http://localhost:8080. When deployed, the website forwards
 * /api, /oauth2 and /login/oauth2 to the backend (see next.config.ts), so requests stay on the
 * same site and the login cookie is a normal first-party cookie: use "" (same origin).
 */
export function getApiBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (configured !== undefined && configured !== "same-origin") {
    return configured.replace(/\/$/, "");
  }
  if (configured === "same-origin" || process.env.NODE_ENV === "production") {
    return "";
  }
  return "http://localhost:8080";
}

export function getGithubLoginUrl() {
  return `${getApiBaseUrl()}/oauth2/authorization/github`;
}

const statusMessages: Record<number, string> = {
  401: "Your session has ended. Sign in again.",
  403: "You don't have access to this.",
  404: "Not found.",
  429: "Too many requests right now. Wait a moment and try again.",
  500: "The server hit an error. Check the backend terminal for details.",
  502: "The server is not responding. Check that the backend is running.",
  503: "The server is not available right now. Try again in a moment.",
};

export async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data.message ?? data.error ?? statusMessages[res.status] ?? `Request failed (${res.status})`;
  } catch {
    return statusMessages[res.status] ?? (res.statusText || `Request failed (${res.status})`);
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, getApiBaseUrl().includes("localhost")
      ? "Can't reach the DevPilot server. Make sure the backend is running on port 8080."
      : "Can't reach the DevPilot server. It may be waking up; try again in a few seconds.");
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseError(res));
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const api = {
  me: () => apiFetch<User>("/api/auth/me"),
  logout: () =>
    apiFetch<void>("/api/auth/logout", {
      method: "POST",
    }),

  listRepos: (refresh = true) =>
    apiFetch<Repository[]>(`/api/repos?refresh=${refresh}`),
  getRepo: (id: string) => apiFetch<Repository>(`/api/repos/${id}`),
  startIndex: (id: string) =>
    apiFetch<Repository>(`/api/repos/${id}/index`, { method: "POST" }),
  pauseIndex: (id: string) =>
    apiFetch<Repository>(`/api/repos/${id}/index/pause`, { method: "POST" }),
  resumeIndex: (id: string) =>
    apiFetch<Repository>(`/api/repos/${id}/index/resume`, { method: "POST" }),
  cancelIndex: (id: string) =>
    apiFetch<Repository>(`/api/repos/${id}/index/cancel`, { method: "POST" }),
  indexStatus: (id: string) =>
    apiFetch<IndexStatusResponse>(`/api/repos/${id}/status`),
  indexedFiles: (id: string) => apiFetch<IndexedFile[]>(`/api/repos/${id}/files`),
  fileContent: (id: string, path: string) =>
    apiFetch<FileContent>(`/api/repos/${id}/file?path=${encodeURIComponent(path)}`),

  listInterviews: (repositoryId: string) =>
    apiFetch<InterviewSummary[]>(`/api/interviews?repositoryId=${encodeURIComponent(repositoryId)}`),
  getInterview: (id: string) => apiFetch<Interview>(`/api/interviews/${id}`),
  startInterview: (body: { repositoryId: string; level: InterviewLevel; focus: InterviewFocus; questions: number }) =>
    apiFetch<Interview>("/api/interviews", { method: "POST", body: JSON.stringify(body) }),
  answerInterview: (id: string, answer: string) =>
    apiFetch<Interview>(`/api/interviews/${id}/answer`, { method: "POST", body: JSON.stringify({ answer }) }),
  skipInterview: (id: string) => apiFetch<Interview>(`/api/interviews/${id}/skip`, { method: "POST" }),
  finishInterview: (id: string) => apiFetch<Interview>(`/api/interviews/${id}/finish`, { method: "POST" }),
  deleteInterview: (id: string) => apiFetch<void>(`/api/interviews/${id}`, { method: "DELETE" }),
   createSession: (repositoryId: string, title?: string) =>
    apiFetch<ChatSession>("/api/chat/sessions", {
      method: "POST",
      body: JSON.stringify({ repositoryId, title }),
    }),
  listSessions: (repositoryId: string) =>
    apiFetch<ChatSession[]>(
      `/api/chat/sessions?repositoryId=${encodeURIComponent(repositoryId)}`
    ),
  getMessages: (sessionId: string) =>
    apiFetch<ChatMessage[]>(`/api/chat/sessions/${sessionId}`),
  deleteSession: (sessionId: string) =>
    apiFetch<void>(`/api/chat/sessions/${sessionId}`, { method: "DELETE" }),

  aiUsage: () => apiFetch<AiUsage>("/api/ai/usage"),
  chooseAi: (provider: AiProviderId, model?: string) =>
    apiFetch<AiUsage>("/api/ai/provider", { method: "PUT", body: JSON.stringify({ provider, model }) }),
  chooseEmbedding: (provider: EmbeddingProviderId) =>
    apiFetch<AiUsage>("/api/ai/embedding", { method: "PUT", body: JSON.stringify({ provider }) }),
  indexEstimate: (id: string) => apiFetch<IndexEstimate>(`/api/repos/${id}/index/estimate`),
  insights: (id: string) => apiFetch<RepoInsights>(`/api/repos/${id}/insights`),
  codeMap: (id: string) => apiFetch<CodeMap>(`/api/repos/${id}/codemap`),
  generateDocs: (id: string, kind: DocsKind) =>
    apiFetch<DocsResult>(`/api/repos/${id}/docs`, { method: "POST", body: JSON.stringify({ kind }) }),
  interviewStats: (repositoryId?: string) =>
    apiFetch<InterviewStats>(`/api/interviews/stats${repositoryId ? `?repositoryId=${encodeURIComponent(repositoryId)}` : ""}`),
};
