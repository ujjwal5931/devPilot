"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AlertCircle } from "lucide-react";

import { GitHubIcon } from "@/components/icons/github-icon";
import { BrandMark } from "@/components/layout/app-shell";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentUser } from "@/hooks/use-auth";
import { getGithubLoginUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const errorMessages: Record<string, string> = {
  oauth_failed: "GitHub sign-in was cancelled or failed. Try again.",
  session: "Your session could not be started. Check that the backend is running on port 8080, then try again.",
  expired: "Your session ended (for example, the backend restarted). Sign in again to continue where you left off.",
};

function LoginLoading() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner className="size-6" />
    </div>
  );
}

function LoginContent() {
  const params = useSearchParams();
  const router = useRouter();
  const error = params.get("error");
  const next = params.get("next") || "/dashboard";
  const { data: user, isLoading } = useCurrentUser();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(next.startsWith("/") ? next : "/dashboard");
    }
  }, [user, isLoading, next, router]);

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="DevPilot home">
          <BrandMark />
        </Link>
        <ModeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">Sign in to DevPilot</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              DevPilot uses your GitHub account to list your repositories. It asks for read access to
              code so it can index the repositories you choose.
            </p>
          </div>

          {error && (
            <div role="alert" className="flex gap-2.5 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>{errorMessages[error] ?? "Sign-in failed. Try again."}</p>
            </div>
          )}

          <a
            href={getGithubLoginUrl()}
            onClick={() => {
              // Come back to the page you were on after signing in
              if (next.startsWith("/")) sessionStorage.setItem("devpilot-next", next);
            }}
            className={cn(
              buttonVariants({ size: "lg" }),
              "h-11 w-full gap-2 bg-foreground text-background hover:bg-foreground/90"
            )}
          >
            <GitHubIcon className="size-5" />
            Continue with GitHub
          </a>

          <p className="text-xs text-muted-foreground">
            Your GitHub token is stored encrypted and is only used to read repositories you index.
          </p>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginLoading />}>
      <LoginContent />
    </Suspense>
  );
}
