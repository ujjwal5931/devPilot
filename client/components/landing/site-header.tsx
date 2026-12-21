"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";

import { BrandMark } from "@/components/layout/app-shell";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { cn } from "@/lib/utils";

const links = [
  { href: "#interview", label: "Interview" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
];

export function SiteHeader() {
  const { scrollY, scrollYProgress } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 12));

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-[background-color,border-color] duration-300",
        scrolled ? "border-b bg-background/75 backdrop-blur-xl" : "border-b border-transparent"
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="DevPilot home">
          <BrandMark />
        </Link>
        <nav className="flex items-center gap-1">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="hidden rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:inline-flex"
            >
              {l.label}
            </a>
          ))}
          <ModeToggle />
          <Link
            href="/login"
            className="ml-1 inline-flex h-8 items-center rounded-full border px-4 text-sm transition-colors hover:border-foreground"
          >
            Sign in
          </Link>
        </nav>
      </div>
      <motion.div aria-hidden className="absolute bottom-0 left-0 h-px w-full origin-left bg-primary" style={{ scaleX: scrollYProgress }} />
    </header>
  );
}
