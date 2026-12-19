import type { ChatMessage, ChatSession, Repository } from "@/lib/api";
import { citationHref } from "@/components/chat/citation-chips";

/** Builds a Markdown copy of a chat and downloads it. */
export function downloadChatMarkdown(repo: Repository, session: ChatSession | undefined, messages: ChatMessage[]) {
  const title = session && !session.title.startsWith("Chat with ") ? session.title : `Chat about ${repo.fullName}`;
  const lines: string[] = [`# ${title}`, "", `Repository: ${repo.fullName} (${repo.defaultBranch})`, `Exported: ${new Date().toLocaleString()}`, ""];

  for (const message of messages) {
    if (message.role === "USER") {
      lines.push("---", "", `**You:** ${message.content}`, "");
    } else {
      lines.push(message.content, "");
      if (message.citations?.length) {
        lines.push("Sources:");
        for (const c of message.citations) {
          const range = c.startLine != null ? `:${c.startLine}${c.endLine && c.endLine !== c.startLine ? `-${c.endLine}` : ""}` : "";
          lines.push(`- [${c.filePath}${range}](${citationHref(repo, c)})`);
        }
        lines.push("");
      }
    }
  }

  const safeName = title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) || "chat";
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
