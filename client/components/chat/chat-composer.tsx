"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, FileCode2, Square, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

export function ChatComposer({
  disabled,
  streaming,
  onSend,
  onStop,
  initialValue = "",
  scopeFile,
  onClearScope,
}: {
  disabled?: boolean;
  streaming?: boolean;
  onSend: (content: string, filePath?: string | null) => void | Promise<void>;
  onStop?: () => void;
  /** Text to start with. Change the component's `key` to load a new value. */
  initialValue?: string;
  /** When set, the question only searches this file. */
  scopeFile?: string | null;
  onClearScope?: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Focus the box when it is (re)loaded with text, e.g. from "Ask about this file"
  useEffect(() => {
    if (!initialValue) return;
    const el = textareaRef.current;
    el?.focus();
    el?.setSelectionRange(initialValue.length, initialValue.length);
  }, [initialValue]);

  async function submit() {
    const content = value.trim();
    if (!content || disabled || streaming) return;
    setValue("");
    await onSend(content, scopeFile ?? null);
  }

  return (
    <div className="bg-gradient-to-t from-background via-background/95 to-transparent p-4 pt-6">
      <div className="mx-auto max-w-3xl space-y-2">
        <div className="rounded-2xl border bg-card p-1.5 shadow-[0_18px_50px_-30px_rgb(0_0_0/0.6)] transition-[border-color,box-shadow] duration-300 focus-within:border-primary/60 focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_14%,transparent),0_18px_50px_-30px_var(--primary)]">
          {scopeFile && (
            <div className="flex items-center gap-1.5 px-2 pt-1 pb-0.5 text-xs text-muted-foreground">
              <FileCode2 className="size-3.5" />
              <span>Only searching</span>
              <span className="truncate font-mono text-foreground">{scopeFile}</span>
              <button
                type="button"
                onClick={onClearScope}
                className="ml-0.5 rounded p-0.5 hover:bg-muted hover:text-foreground"
                aria-label="Search the whole repository again"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={scopeFile ? "Ask about this file" : "Ask a question about this repository"}
              maxLength={4000}
              aria-label="Your question"
              disabled={disabled}
              className="max-h-48 min-h-12 flex-1 border-0 bg-transparent px-3 py-2 shadow-none focus-visible:ring-0"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            {streaming ? (
              <Button size="icon-lg" variant="secondary" onClick={onStop} aria-label="Stop generating">
                <Square className="size-4" />
              </Button>
            ) : (
              <Button
                size="icon-lg"
                className="rounded-xl transition-transform active:scale-95"
                disabled={disabled || !value.trim()}
                onClick={() => void submit()}
                aria-label="Send message"
              >
                {disabled ? <Spinner /> : <ArrowUp />}
              </Button>
            )}
          </div>
        </div>
        <p className="px-1 text-xs text-muted-foreground">
          <Kbd>Enter</Kbd> to send, <Kbd>Shift</Kbd> + <Kbd>Enter</Kbd> for a new line. Answers can be
          wrong, so check the linked sources.
        </p>
      </div>
    </div>
  );
}
