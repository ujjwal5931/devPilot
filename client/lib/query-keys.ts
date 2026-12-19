export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    me: () => [...queryKeys.auth.all, "me"] as const,
  },
  repos: {
    all: ["repos"] as const,
    list: () => [...queryKeys.repos.all, "list"] as const,
    detail: (id: string) => [...queryKeys.repos.all, "detail", id] as const,
    status: (id: string) => [...queryKeys.repos.all, "status", id] as const,
  },
  chat: {
    all: ["chat"] as const,
    sessions: (repositoryId: string) =>
      [...queryKeys.chat.all, "sessions", repositoryId] as const,
    messages: (sessionId: string) =>
      [...queryKeys.chat.all, "messages", sessionId] as const,
  },
  ai: {
    usage: () => ["ai", "usage"] as const,
  },
  insights: {
    repo: (id: string) => ["insights", id] as const,
    codeMap: (id: string) => ["insights", id, "codemap"] as const,
    estimate: (id: string) => ["insights", id, "estimate"] as const,
    interviewStats: (repoId?: string) => ["insights", "interviews", repoId ?? "all"] as const,
  },
};
