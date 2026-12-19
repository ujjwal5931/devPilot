import Link from "next/link";
import { BarChart3, BookOpenText, Gauge, Waypoints } from "lucide-react";

import { GitHubIcon } from "@/components/icons/github-icon";
import { LiveDemo } from "@/components/landing/live-demo";
import { BrandMark } from "@/components/layout/app-shell";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { buttonVariants } from "@/components/ui/button";
import { getGithubLoginUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const extras = [
  { icon: BarChart3, title: "Repo insights", body: "Languages, folders, biggest files and the tech stack, worked out from the code itself." },
  { icon: Waypoints, title: "Code map", body: "An interactive map of which file imports which. Hover to trace a path, click to read the file." },
  { icon: BookOpenText, title: "Docs writer", body: "Drafts a README, architecture notes, API docs or resume points from your indexed code." },
  { icon: Gauge, title: "Your choice of AI", body: "Switch between Groq, Gemini and OpenRouter's free models, and see how much of today's quota each has used." },
];

const steps = [
  {
    title: "Connect GitHub",
    body: "Sign in with GitHub. DevPilot lists your public and private repositories; nothing is copied until you choose a repo.",
  },
  {
    title: "Index a repository",
    body: "DevPilot reads the code, splits it into chunks that remember their line numbers, and stores them for search.",
  },
  {
    title: "Ask, then get interviewed",
    body: "Ask how something works and open the exact lines it came from. Then let DevPilot interview you about the project and score your answers.",
  },
];

export default function HomePage() {
  const loginUrl = getGithubLoginUrl();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandMark />
          <nav className="flex items-center gap-1">
            <a href="#how-it-works" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
              How it works
            </a>
            <ModeToggle />
            <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
          <div className="max-w-xl space-y-6">
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-[-0.02em] text-balance sm:text-5xl">
              Know your project well enough to defend it in an interview.
            </h1>
            <p className="text-lg leading-relaxed text-muted-foreground">
              DevPilot reads your GitHub repositories, answers questions with the exact lines of code
              behind each answer, and runs mock interviews about the projects on your resume.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a href={loginUrl} className={cn(buttonVariants({ size: "lg" }), "h-10 gap-2 px-4")}>
                <GitHubIcon className="size-4" />
                Continue with GitHub
              </a>
              <a href="#how-it-works" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-10 px-4")}>
                See how it works
              </a>
            </div>
            <p className="text-sm text-muted-foreground">
              Works with Java, TypeScript, Python, Go and most other languages.
            </p>
          </div>

          <LiveDemo />
        </section>

        <section className="border-t">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-20">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold tracking-tight">An interviewer who has read your code</h2>
              <p className="leading-relaxed text-muted-foreground">
                Pick a level (intern, junior or senior) and a focus. Each question is written from a real part of
                your repository, so you practise the follow-ups that catch people out: why you chose that design,
                what happens when it fails, how it would scale.
              </p>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>Answer by typing or speaking; questions can be read aloud.</li>
                <li>Every answer gets a score out of 10, what worked, what to improve, and a model answer.</li>
                <li>A final report tells you what to study next, tied to your own code.</li>
              </ul>
            </div>
            <ul className="space-y-3 self-center" aria-label="Example questions by level">
              {[
                { level: "Intern", q: "Walk me through what ResumeController.save does, step by step." },
                { level: "Junior", q: "Why is the GitHub token encrypted before it is stored, and where is the key kept?" },
                { level: "Senior", q: "What fails first if a thousand users index repositories at the same time?" },
              ].map((item) => (
                <li key={item.level} className="rounded-xl border bg-card p-4">
                  <p className="text-xs font-medium text-primary">{item.level}</p>
                  <p className="mt-1 leading-relaxed">{item.q}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t cockpit-grid">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20">
            <h2 className="text-2xl font-semibold tracking-tight">Everything else your repo can tell you</h2>
            <ul className="mt-10 grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
              {extras.map((item) => (
                <li key={item.title} className="bg-card p-5">
                  <item.icon className="size-5 text-primary" />
                  <h3 className="mt-3 font-medium">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" className="border-t bg-card">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20">
            <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step, index) => (
                <li key={step.title} className="space-y-3 border-t-2 border-foreground pt-5">
                  <p className="font-mono text-sm text-muted-foreground">Step {index + 1}</p>
                  <h3 className="text-lg font-medium">{step.title}</h3>
                  <p className="leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-12">
              <a href={loginUrl} className={cn(buttonVariants({ size: "lg" }), "h-10 gap-2 px-4")}>
                <GitHubIcon className="size-4" />
                Continue with GitHub
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <BrandMark className="text-foreground" />
          <p>Built with Spring Boot, Spring AI, pgvector, Groq, Gemini and OpenRouter.</p>
        </div>
      </footer>
    </div>
  );
}
