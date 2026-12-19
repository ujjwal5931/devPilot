"use client";

import { motion } from "motion/react";
import { FileCode2 } from "lucide-react";

import { citationTarget, useCodeViewer } from "@/components/code/code-viewer";

import type { Citation, Repository } from "@/lib/api";

export function citationHref(repo: Pick<Repository, "fullName" | "defaultBranch">, citation: Citation) {
  const line =
    citation.startLine != null
      ? `#L${citation.startLine}${
          citation.endLine && citation.endLine !== citation.startLine ? `-L${citation.endLine}` : ""
        }`
      : "";
  const path = citation.filePath.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/${repo.fullName}/blob/${encodeURIComponent(repo.defaultBranch)}/${path}${line}`;
}

function lineLabel(citation: Citation) {
  if (citation.startLine == null) return "";
  if (!citation.endLine || citation.endLine === citation.startLine) return `:${citation.startLine}`;
  return `:${citation.startLine}–${citation.endLine}`;
}

/** Merge chunks from the same file into one citation that spans all their lines. */
function mergeByFile(citations: Citation[]) {
  const byFile = new Map<string, Citation>();
  for (const c of citations) {
    const existing = byFile.get(c.filePath);
    if (!existing) {
      byFile.set(c.filePath, { ...c });
      continue;
    }
    if (c.startLine != null) {
      existing.startLine = existing.startLine == null ? c.startLine : Math.min(existing.startLine, c.startLine);
    }
    if (c.endLine != null) {
      existing.endLine = existing.endLine == null ? c.endLine : Math.max(existing.endLine, c.endLine);
    }
  }
  return [...byFile.values()];
}

export function CitationChips({
  repo,
  citations,
  label = "Sources",
  maxFiles,
}: {
  repo: Pick<Repository, "id" | "fullName" | "defaultBranch">;
  citations: Citation[];
  label?: string;
  maxFiles?: number;
}) {
  const { openFile } = useCodeViewer();
  const merged = mergeByFile(citations).slice(0, maxFiles ?? Infinity);
  if (!merged.length) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul className="flex flex-wrap gap-1.5">
        {merged.map((citation, index) => (
          <motion.li
            key={citation.filePath}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04, duration: 0.18 }}
          >
            <button
              type="button"
              onClick={() => openFile(citationTarget(repo, citation))}
              title="View the code"
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-card px-2 py-1 font-mono text-xs transition-colors hover:border-primary/40 hover:bg-accent-soft"
            >
              <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {citation.filePath}
                <span className="text-muted-foreground">{lineLabel(citation)}</span>
              </span>
            </button>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
