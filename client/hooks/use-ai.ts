"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type AiProviderId } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { toast } from "@/components/ui/toast";

/** Usage of today's free AI quota. Refreshes every 30 s and after every AI action. */
export function useAiUsage() {
  return useQuery({
    queryKey: queryKeys.ai.usage(),
    queryFn: api.aiUsage,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useChooseAi() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ provider, model }: { provider: AiProviderId; model?: string }) => api.chooseAi(provider, model),
    onSuccess: (usage) => {
      queryClient.setQueryData(queryKeys.ai.usage(), usage);
      const active = usage.providers.find((p) => p.active);
      if (active) {
        toast.add({ type: "success", title: `Now answering with ${active.name}`, description: active.model });
      }
    },
    onError: (error: Error) => toast.add({ type: "error", title: "Couldn't switch AI", description: error.message }),
  });
}

/** Call after something used AI so the meters update right away. */
export function useRefreshAiUsage() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.ai.usage() });
}

export function usageTone(percent: number, limited = false) {
  if (limited || percent >= 90) return "danger" as const;
  if (percent >= 60) return "warn" as const;
  return "ok" as const;
}

export function formatPercent(value: number) {
  if (value > 0 && value < 0.1) return "<0.1%";
  return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, "")}%`;
}
