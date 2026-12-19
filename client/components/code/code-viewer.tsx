"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Check, Copy, ExternalLink, FileCode2 } from "lucide-react";

import { useTheme } from "@/components/providers/theme-provider";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type Citation, type Repository } from "@/lib/api";

type Target = {
  repo: Pick<Repository, "id" | "fullName" | "defaultBranch">;
  filePath: string;
  startLine?: number | null;
  endLine?: number | null;
};

type CodeViewerContextValue = { openFile: (target: Target) => void };

const CodeViewerContext = createContext<CodeViewerContextValue | null>(null);

/** Opens a side panel that shows an indexed file with the cited lines highlighted. */
export function useCodeViewer() {
  const context = useContext(CodeViewerContext);
  if (!context) throw new Error("useCodeViewer must be used inside <CodeViewerProvider>");
  return context;
}

const languageByExtension: Record<string, string> = {
  java: "java", ts: "typescript", tsx: "tsx", js: "javascript", jsx: "jsx", mjs: "javascript", py: "python",
  go: "go", rs: "rust", kt: "kotlin", cpp: "cpp", c: "c", h: "c", cs: "csharp", rb: "ruby", php: "php",
  html: "html", css: "css", scss: "scss", json: "json", yml: "yaml", yaml: "yaml", xml: "xml", sql: "sql",
  md: "markdown", sh: "bash", properties: "ini", gradle: "groovy", swift: "swift", dart: "dart", vue: "vue",
};

type Token = { content: string; color?: string };

/** Colours code with shiki, loaded only when the viewer is first used. */
function useHighlightedLines(code: string | undefined, path: string, dark: boolean): Token[][] | null {
  const [result, setResult] = useState<{ key: string; lines: Token[][] } | null>(null);
  const key = `${path}:${dark}:${code?.length ?? 0}`;

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    const ext = path.split(".").pop()?.toLowerCase() ?? "";
    const lang = languageByExtension[ext] ?? "text";
    void import("shiki")
      .then(({ codeToTokens }) =>
        codeToTokens(code, { lang: lang as never, theme: dark ? "github-dark" : "github-light" })
      )
      .then((out) => {
        if (!cancelled) setResult({ key, lines: out.tokens.map((line) => line.map((t) => ({ content: t.content, color: t.color }))) });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, lines: code.split("\n").map((line) => [{ content: line }]) });
      });
    return () => {
      cancelled = true;
    };
  }, [code, path, dark, key]);

  if (!code) return null;
  if (result?.key === key) return result.lines;
  return code.split("\n").map((line): Token[] => [{ content: line }]);
}

function CodePanel({ target }: { target: Target }) {
  const { resolvedTheme } = useTheme();
  const fileQuery = useQuery({
    queryKey: ["repos", "file", target.repo.id, target.filePath],
    queryFn: () => api.fileContent(target.repo.id, target.filePath),
    staleTime: 5 * 60_000,
  });
  const lines = useHighlightedLines(fileQuery.data?.content, target.filePath, resolvedTheme === "dark");
  const firstHighlight = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const start = target.startLine ?? null;
  const end = target.endLine ?? target.startLine ?? null;

  useEffect(() => {
    if (lines && start) firstHighlight.current?.scrollIntoView({ block: "center" });
  }, [lines, start]);

  const githubUrl = `https://github.com/${target.repo.fullName}/blob/${encodeURIComponent(target.repo.defaultBranch)}/${target.filePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}${start ? `#L${start}${end && end !== start ? `-L${end}` : ""}` : ""}`;

  return (
    <>
      <SheetHeader className="gap-1 border-b pr-12">
        <SheetTitle className="flex items-center gap-2 font-mono text-sm">
          <FileCode2 className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{target.filePath}</span>
        </SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {start ? <span>Lines {start}{end && end !== start ? `–${end}` : ""} highlighted</span> : <span>Full file</span>}
          {fileQuery.data && <span>{fileQuery.data.totalLines} lines</span>}
        </SheetDescription>
        <div className="flex gap-1 pt-1">
          <Button
            size="xs"
            variant="outline"
            disabled={!fileQuery.data}
            onClick={async () => {
              await navigator.clipboard.writeText(fileQuery.data?.content ?? "");
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {copied ? "Copied" : "Copy file"}
          </Button>
          <Button size="xs" variant="ghost" render={<a href={githubUrl} target="_blank" rel="noreferrer" />}>
            <ExternalLink data-icon="inline-start" />
            Open on GitHub
          </Button>
        </div>
      </SheetHeader>

      <div className="min-h-0 flex-1 overflow-auto bg-background font-mono text-[12.5px] leading-[1.6]">
        {fileQuery.isLoading && (
          <div className="space-y-2 p-4">
            {Array.from({ length: 14 }).map((_, i) => (
              <Skeleton key={i} className="h-3.5" style={{ width: `${40 + ((i * 37) % 55)}%` }} />
            ))}
          </div>
        )}
        {fileQuery.isError && <p className="p-4 text-sm text-destructive">{(fileQuery.error as Error).message}</p>}
        {lines && (
          <div className="min-w-max py-2">
            {lines.map((tokens, index) => {
              const n = index + 1;
              const highlighted = start != null && end != null && n >= start && n <= end;
              return (
                <div
                  key={n}
                  ref={highlighted && n === start ? firstHighlight : undefined}
                  className={
                    "flex pr-6 " +
                    (highlighted ? "bg-primary/10 shadow-[inset_3px_0_0_var(--primary)]" : "")
                  }
                >
                  <span className="sticky left-0 w-12 shrink-0 bg-inherit pr-3 text-right text-muted-foreground/60 select-none">
                    {n}
                  </span>
                  <span className="whitespace-pre">
                    {tokens.length === 0 || (tokens.length === 1 && !tokens[0].content)
                      ? " "
                      : tokens.map((t, i) => (
                          <span key={i} style={t.color ? { color: t.color } : undefined}>
                            {t.content}
                          </span>
                        ))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export function CodeViewerProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [open, setOpen] = useState(false);

  const openFile = useCallback((next: Target) => {
    setTarget(next);
    setOpen(true);
  }, []);

  const value = useMemo(() => ({ openFile }), [openFile]);

  return (
    <CodeViewerContext.Provider value={value}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-2xl data-[side=right]:sm:max-w-2xl">
          {target && (
            <motion.div
              key={`${target.filePath}:${target.startLine}`}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.18 }}
              className="flex h-full min-h-0 flex-col"
            >
              <CodePanel target={target} />
            </motion.div>
          )}
        </SheetContent>
      </Sheet>
    </CodeViewerContext.Provider>
  );
}

/** Helper for citation chips. */
export function citationTarget(repo: Target["repo"], citation: Citation): Target {
  return { repo, filePath: citation.filePath, startLine: citation.startLine, endLine: citation.endLine };
}
