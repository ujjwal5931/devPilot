import { Suspense } from "react";

import { InterviewView } from "@/components/interview/interview-view";
import { RequireAuth } from "@/components/providers/require-auth";

export const metadata = { title: "Interview" };

export default async function InterviewPage({ params }: { params: Promise<{ repoId: string }> }) {
  const { repoId } = await params;
  return (
    <RequireAuth>
      <Suspense>
        <InterviewView repoId={repoId} />
      </Suspense>
    </RequireAuth>
  );
}
