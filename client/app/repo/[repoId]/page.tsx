import { Suspense } from "react";

import { RequireAuth } from "@/components/providers/require-auth";
import { RepoWorkspace } from "@/components/workspace/repo-workspace";

export const metadata = { title: "Repository" };

export default async function RepoPage({ params }: { params: Promise<{ repoId: string }> }) {
  const { repoId } = await params;
  return (
    <RequireAuth>
      <Suspense>
        <RepoWorkspace repoId={repoId} />
      </Suspense>
    </RequireAuth>
  );
}
