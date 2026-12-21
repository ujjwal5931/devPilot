import { GitHubIcon } from "@/components/icons/github-icon";
import { LanguageIcon } from "@/components/icons/language-icon";
import { FeatureBento } from "@/components/landing/feature-bento";
import { Hero } from "@/components/landing/hero";
import { InterviewPreview } from "@/components/landing/interview-preview";
import { Magnetic, Reveal } from "@/components/landing/motion-bits";
import { Pipeline } from "@/components/landing/pipeline";
import { SiteHeader } from "@/components/landing/site-header";
import { BrandMark } from "@/components/layout/app-shell";
import { getGithubLoginUrl } from "@/lib/api";

const languages = ["Java", "TypeScript", "Python", "Go", "Kotlin", "JavaScript", "Rust", "C++", "C#", "Ruby", "PHP", "Scala", "Swift", "Dart"];

export default function HomePage() {
  const loginUrl = getGithubLoginUrl();

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />

      <main className="flex-1">
        <Hero loginUrl={loginUrl} />

        {/* languages ticker */}
        <section aria-label="Supported languages" className="relative overflow-hidden border-y bg-card/60 py-5">
          <div className="marquee flex w-max gap-10 pr-10">
            {[...languages, ...languages].map((lang, i) => (
              <span key={i} aria-hidden={i >= languages.length} className="inline-flex items-center gap-2.5 text-sm whitespace-nowrap text-muted-foreground">
                <LanguageIcon language={lang} size="sm" />
                {lang}
              </span>
            ))}
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-background to-transparent" />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-background to-transparent" />
        </section>

        {/* interview */}
        <section id="interview" className="scroll-mt-16">
          <div className="mx-auto grid w-full max-w-7xl gap-14 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-20">
            <Reveal className="space-y-6">
              <p className="font-mono text-xs tracking-[0.18em] text-primary">INTERVIEW MODE</p>
              <h2 className="text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-balance">
                An interviewer who has <span className="font-display font-normal text-primary italic">read your code.</span>
              </h2>
              <p className="max-w-md text-lg leading-relaxed text-muted-foreground">
                Pick a level and a focus. Every question is written from a real part of your repository, so you
                practise the follow-ups that catch people out: why that design, what happens when it fails, how it
                would scale.
              </p>
              <ul className="space-y-3 text-[15px]">
                {[
                  "Answer by typing or speaking; questions can be read aloud.",
                  "Each answer: a score out of 10, what worked, what to improve, a model answer.",
                  "A final report says what to study next, tied to your own code.",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                    <span className="text-muted-foreground">{t}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.1}>
              <InterviewPreview />
            </Reveal>
          </div>
        </section>

        {/* features */}
        <section id="features" className="scroll-mt-16 border-t bg-card/40">
          <div className="mx-auto w-full max-w-7xl px-4 py-24 sm:px-6 md:py-32">
            <Reveal className="mb-14 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <h2 className="max-w-2xl text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-balance">
                Everything else your repo <span className="font-display font-normal text-primary italic">can tell you.</span>
              </h2>
              <p className="max-w-xs text-muted-foreground">Try them here: hover the map, switch the AI, watch the docs write themselves.</p>
            </Reveal>
            <FeatureBento />
          </div>
        </section>

        {/* how it works */}
        <section id="how-it-works" className="scroll-mt-16 border-t">
          <div className="mx-auto w-full max-w-7xl px-4 py-24 sm:px-6 md:py-32">
            <Reveal className="mb-16 max-w-3xl">
              <p className="font-mono text-xs tracking-[0.18em] text-primary">HOW IT WORKS</p>
              <h2 className="mt-4 text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-balance">
                From repository to <span className="font-display font-normal text-primary italic">cited answer</span> in four steps.
              </h2>
            </Reveal>
            <Pipeline />
          </div>
        </section>

        {/* final call */}
        <section className="relative isolate overflow-hidden border-t">
          <div aria-hidden className="cockpit-grid hero-grid-mask absolute inset-0 -z-20" />
          <div aria-hidden className="cta-glow absolute inset-0 -z-10" />
          <div className="mx-auto flex w-full max-w-5xl flex-col items-center px-4 py-28 text-center sm:px-6 md:py-40">
            <Reveal>
              <h2 className="text-[clamp(2.4rem,6.5vw,5.2rem)] leading-[0.98] font-semibold tracking-[-0.035em] text-balance">
                Ready for the <span className="font-display font-normal text-primary italic">follow-up</span> question?
              </h2>
              <p className="mx-auto mt-6 max-w-md text-lg text-balance text-muted-foreground">
                Connect a repository, index it, and start asking. Then see how well you really know it.
              </p>
              <div className="mt-10">
                <Magnetic strength={0.35}>
                  <a
                    href={loginUrl}
                    className="group relative inline-flex h-14 items-center gap-3 overflow-hidden rounded-full bg-foreground px-8 text-base font-medium text-background transition-shadow hover:shadow-[0_14px_50px_-12px_var(--primary)]"
                  >
                    <span aria-hidden className="absolute inset-0 -translate-x-full bg-primary transition-transform duration-500 ease-out group-hover:translate-x-0" />
                    <GitHubIcon className="relative size-5" />
                    <span className="relative group-hover:text-primary-foreground">Continue with GitHub</span>
                  </a>
                </Magnetic>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <BrandMark className="text-foreground" />
          <p>Built with Spring Boot, Spring AI, pgvector, Groq, Gemini and OpenRouter.</p>
        </div>
      </footer>
    </div>
  );
}
