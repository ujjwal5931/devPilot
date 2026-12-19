import { ApiError, getApiBaseUrl, parseError, type ChatMessage } from "@/lib/api";

export type StreamChatHandlers = {
  onUserMessage?: (message: ChatMessage) => void;
  onToken?: (token: string) => void;
  onAssistantMessage?: (message: ChatMessage) => void;
  onSuggestions?: (questions: string[]) => void;
  signal?: AbortSignal;
};

export type StreamRequest =
  | { kind: "ask"; content: string; filePath?: string | null }
  | { kind: "regenerate" };

/**
 * Sends a question and reads the server-sent events answer.
 * Resolves when the answer is complete; rejects with ApiError if the server reports an error.
 */
export async function streamChatMessage(
  sessionId: string,
  request: StreamRequest,
  handlers: StreamChatHandlers = {}
): Promise<void> {
  const url =
    request.kind === "ask"
      ? `${getApiBaseUrl()}/api/chat/sessions/${sessionId}/messages`
      : `${getApiBaseUrl()}/api/chat/sessions/${sessionId}/regenerate`;
  const body =
    request.kind === "ask" ? JSON.stringify({ content: request.content, filePath: request.filePath ?? null }) : undefined;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body,
      signal: handlers.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach the DevPilot server. Make sure the backend is running on port 8080.");
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseError(res));
  }
  if (!res.body) {
    throw new Error("The server sent an empty response.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let serverError: string | null = null;

  const handleEvent = (event: string, data: string) => {
    if (event === "token") {
      handlers.onToken?.(JSON.parse(data) as string);
    } else if (event === "user_message") {
      handlers.onUserMessage?.(JSON.parse(data) as ChatMessage);
    } else if (event === "assistant_message") {
      handlers.onAssistantMessage?.(JSON.parse(data) as ChatMessage);
    } else if (event === "suggestions") {
      handlers.onSuggestions?.(JSON.parse(data) as string[]);
    } else if (event === "error") {
      try {
        serverError = (JSON.parse(data) as { message?: string }).message ?? data;
      } catch {
        serverError = data;
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      if (!part.trim()) continue;
      let event = "message";
      const dataLines: string[] = [];
      for (const line of part.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
      }
      const data = dataLines.join("\n");
      if (data) handleEvent(event, data);
    }
  }

  if (serverError) {
    throw new ApiError(500, serverError);
  }
}
