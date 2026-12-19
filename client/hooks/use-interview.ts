"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { api, type Interview, type InterviewFocus, type InterviewLevel } from "@/lib/api";

const keys = {
  list: (repositoryId: string) => ["interviews", "list", repositoryId] as const,
  detail: (id: string) => ["interviews", "detail", id] as const,
};

export function useInterviews(repositoryId: string, enabled = true) {
  return useQuery({
    queryKey: keys.list(repositoryId),
    queryFn: () => api.listInterviews(repositoryId),
    enabled: Boolean(repositoryId) && enabled,
  });
}

export function useInterview(id: string | null) {
  return useQuery({
    queryKey: keys.detail(id ?? ""),
    queryFn: () => api.getInterview(id!),
    enabled: Boolean(id),
  });
}

function useInterviewMutation<TArgs>(
  repositoryId: string,
  fn: (args: TArgs) => Promise<Interview>,
  errorTitle: string
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (interview) => {
      queryClient.setQueryData(keys.detail(interview.id), interview);
      void queryClient.invalidateQueries({ queryKey: keys.list(repositoryId) });
    },
    onError: (error: Error) => toast.add({ title: errorTitle, description: error.message, type: "error" }),
  });
}

export function useStartInterview(repositoryId: string) {
  return useInterviewMutation(
    repositoryId,
    (args: { level: InterviewLevel; focus: InterviewFocus; questions: number }) =>
      api.startInterview({ repositoryId, ...args }),
    "Could not start the interview"
  );
}

export function useAnswerInterview(repositoryId: string) {
  return useInterviewMutation(
    repositoryId,
    (args: { id: string; answer: string }) => api.answerInterview(args.id, args.answer),
    "Your answer was not graded"
  );
}

export function useSkipQuestion(repositoryId: string) {
  return useInterviewMutation(repositoryId, (id: string) => api.skipInterview(id), "Could not skip");
}

export function useFinishInterview(repositoryId: string) {
  return useInterviewMutation(repositoryId, (id: string) => api.finishInterview(id), "Could not finish");
}

export function useDeleteInterview(repositoryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteInterview(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.list(repositoryId) }),
    onError: (error: Error) => toast.add({ title: "Could not delete", description: error.message, type: "error" }),
  });
}
