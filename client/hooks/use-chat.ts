"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { api, type ChatMessage, type ChatSession } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { streamChatMessage, type StreamRequest } from "@/lib/stream-chat";
import { toast } from "@/components/ui/toast";

export function useChatSessions(repositoryId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.chat.sessions(repositoryId),
    queryFn: () => api.listSessions(repositoryId),
    enabled: Boolean(repositoryId) && enabled,
  });
}

export function useChatMessages(sessionId: string | null) {
  return useQuery({
    queryKey: queryKeys.chat.messages(sessionId ?? ""),
    queryFn: () => api.getMessages(sessionId!),
    enabled: Boolean(sessionId),
  });
}

export function useCreateChatSession(repositoryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    // No title: the server names the chat after its first question
    mutationFn: () => api.createSession(repositoryId),
    onSuccess: (session) => {
      queryClient.setQueryData<ChatSession[]>(queryKeys.chat.sessions(repositoryId), (prev) => [
        session,
        ...(prev ?? []).filter((s) => s.id !== session.id),
      ]);
      queryClient.setQueryData(queryKeys.chat.messages(session.id), []);
    },
    onError: (error: Error) => {
      toast.add({ title: "Could not start a new chat", description: error.message, type: "error" });
    },
  });
}

export function useDeleteChatSession(repositoryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: string) => api.deleteSession(sessionId),
    onSuccess: (_, sessionId) => {
      queryClient.setQueryData<ChatSession[]>(queryKeys.chat.sessions(repositoryId), (prev) =>
        (prev ?? []).filter((s) => s.id !== sessionId)
      );
      queryClient.removeQueries({ queryKey: queryKeys.chat.messages(sessionId) });
    },
    onError: (error: Error) => {
      toast.add({ title: "Could not delete the chat", description: error.message, type: "error" });
    },
  });
}

export type AskOptions = { filePath?: string | null };

export function useStreamChat(sessionId: string | null, repositoryId: string) {
  const queryClient = useQueryClient();
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [suggestions, setSuggestions] = useState<{ sessionId: string; questions: string[] } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Switching chats cancels an answer that is still streaming
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, [sessionId]);

  const run = useCallback(
    async (request: StreamRequest) => {
      if (!sessionId || streaming) return;
      const controller = new AbortController();
      abortRef.current = controller;
      const messagesKey = queryKeys.chat.messages(sessionId);
      const optimisticId = `temp-${Date.now()}`;

      if (request.kind === "ask") {
        queryClient.setQueryData<ChatMessage[]>(messagesKey, (prev) => [
          ...(prev ?? []),
          { id: optimisticId, role: "USER", content: request.content, citations: [], createdAt: new Date().toISOString() },
        ]);
      } else {
        // Regenerate: drop the old answer(s) after the last question
        queryClient.setQueryData<ChatMessage[]>(messagesKey, (prev) => {
          const list = prev ?? [];
          let lastUser = list.length - 1;
          while (lastUser >= 0 && list[lastUser].role !== "USER") lastUser--;
          return list.slice(0, lastUser + 1);
        });
      }

      setStreaming(true);
      setStreamText("");
      setSuggestions(null);
      let received = "";

      try {
        await streamChatMessage(sessionId, request, {
          signal: controller.signal,
          onUserMessage: (message) => {
            queryClient.setQueryData<ChatMessage[]>(messagesKey, (prev) => {
              const list = prev ?? [];
              if (list.some((m) => m.id === message.id)) return list;
              return list.map((m) => (m.id === optimisticId ? message : m));
            });
          },
          onToken: (token) => {
            received += token;
            setStreamText(received);
          },
          onAssistantMessage: (message) => {
            queryClient.setQueryData<ChatMessage[]>(messagesKey, (prev) => [...(prev ?? []), message]);
            received = "";
            setStreamText("");
          },
          onSuggestions: (questions) => setSuggestions({ sessionId, questions }),
        });
      } catch (err) {
        const stopped = (err as Error).name === "AbortError";
        if (!stopped) {
          toast.add({
            title: "No answer",
            description: err instanceof Error ? err.message : "The answer could not be generated.",
            type: "error",
          });
        }
        setStreamText("");
        // The server keeps the question and any partial answer: reload them
        window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: messagesKey }), stopped ? 800 : 0);
      } finally {
        setStreaming(false);
        abortRef.current = null;
        // The first question renames the chat in the sidebar
        void queryClient.invalidateQueries({ queryKey: queryKeys.chat.sessions(repositoryId) });
      }
    },
    [sessionId, repositoryId, streaming, queryClient]
  );

  const send = useCallback(
    (content: string, options: AskOptions = {}) => {
      const question = content.trim();
      if (!question) return Promise.resolve();
      return run({ kind: "ask", content: question, filePath: options.filePath ?? null });
    },
    [run]
  );

  const regenerate = useCallback(() => run({ kind: "regenerate" }), [run]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return {
    send,
    regenerate,
    stop,
    streaming,
    streamText,
    suggestions: suggestions && suggestions.sessionId === sessionId ? suggestions.questions : [],
  };
}
