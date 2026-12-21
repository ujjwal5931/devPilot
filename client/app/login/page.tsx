"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AlertCircle, FolderGit2, Lock } from "lucide-react";
import { motion } from "motion/react";

import { GitHubIcon } from "@/components/icons/github-icon";
import { RepoConstellation } from "@/components/landing/repo-constellation";
import { BrandMark } from "@/components/layout/app-shell";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentUser } from "@/hooks/use-auth";
import { getGithubLoginUrl } from "@/lib/api";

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
    <div className="relative isolate grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <div aria-hidden className="hero-glow absolute inset-0 -z-10 lg:hidden" />

      <div className="flex min-h-svh flex-col">
        <header className="flex h-14 items-center justify-between px-4 sm:px-8">
          <Link href="/" aria-label="DevPilot home">
            <BrandMark />
          </Link>
          <ModeToggle />
        </header>

        <main className="flex flex-1 items-center px-4 pb-16 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto w-full max-w-md space-y-8"
          >
            <div className="space-y-4">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-primary uppercase">
                <span className="size-1.5 rounded-full bg-primary animate-signal" />
                Sign in
              </p>
              <h1 className="text-[clamp(2.2rem,4.5vw,3.25rem)] leading-[1.02] font-semibold tracking-[-0.03em]">
                Welcome to the <span className="font-display font-normal text-primary italic">flight deck.</span>
              </h1>
              <p className="leading-relaxed text-muted-foreground">
                DevPilot uses your GitHub account to list your repositories. It asks for read access to
                code so it can index the repositories you choose.
              </p>
            </div>

            {error && (
              <div role="alert" className="flex gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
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
              className="group relative inline-flex h-12 w-full items-center justify-center gap-2.5 overflow-hidden rounded-full bg-foreground text-[15px] font-medium text-background transition-shadow hover:shadow-[0_12px_40px_-12px_var(--primary)]"
            >
              <span aria-hidden className="absolute inset-0 -translate-x-full bg-primary transition-transform duration-500 ease-out group-hover:translate-x-0" />
              <GitHubIcon className="relative size-5" />
              <span className="relative group-hover:text-primary-foreground">Continue with GitHub</span>
            </a>

            <ul className="space-y-2.5 border-t pt-6 text-sm text-muted-foreground">
              {[
                { icon: Lock, text: "Your GitHub token is stored encrypted and is only used to read repositories you index." },
                { icon: FolderGit2, text: "Nothing is copied until you choose a repository to index." },
              ].map((item) => (
                <li key={item.text} className="flex gap-2.5">
                  <item.icon className="mt-0.5 size-4 shrink-0 text-primary" />
                  {item.text}
                </li>
              ))}
            </ul>
          </motion.div>
        </main>
      </div>

      {/* the same turning cloud of files as the home page */}
      <aside aria-hidden className="relative hidden overflow-hidden border-l bg-card/40 lg:block">
        <div className="cockpit-grid hero-grid-mask absolute inset-0" />
        <div className="hero-glow absolute inset-0" />
        <div className="absolute inset-0">
          <RepoConstellation />
        </div>
        <figure className="absolute inset-x-10 bottom-10 max-w-md rounded-2xl border bg-background/70 p-5 backdrop-blur-xl">
          <p className="font-mono text-[11px] text-muted-foreground">octodev/resume-builder · example</p>
          <p className="mt-2 text-[15px] leading-relaxed">
            &ldquo;Where do we check the login token on each request?&rdquo;
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border bg-accent-soft px-2 py-1 font-mono text-xs">
            security/JwtAuthFilter.java:18–42
          </p>
        </figure>
      </aside>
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
