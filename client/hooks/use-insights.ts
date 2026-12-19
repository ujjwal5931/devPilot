"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import { api, type DocsKind } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { useRefreshAiUsage } from "@/hooks/use-ai";

export function useInsights(repoId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.insights.repo(repoId),
    queryFn: () => api.insights(repoId),
    enabled: Boolean(repoId) && enabled,
    staleTime: 5 * 60_000,
  });
}

export function useCodeMap(repoId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.insights.codeMap(repoId),
    queryFn: () => api.codeMap(repoId),
    enabled: Boolean(repoId) && enabled,
    staleTime: 5 * 60_000,
  });
}

export function useIndexEstimate(repoId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.insights.estimate(repoId),
    queryFn: () => api.indexEstimate(repoId),
    enabled: Boolean(repoId) && enabled,
    staleTime: 60_000,
  });
}

export function useInterviewStats(repoId?: string) {
  return useQuery({
    queryKey: queryKeys.insights.interviewStats(repoId),
    queryFn: () => api.interviewStats(repoId),
  });
}

export function useGenerateDocs(repoId: string) {
  const refreshUsage = useRefreshAiUsage();
  return useMutation({
    mutationFn: (kind: DocsKind) => api.generateDocs(repoId, kind),
    onSettled: () => refreshUsage(),
  });
}
