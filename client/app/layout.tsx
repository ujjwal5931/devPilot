import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif } from "next/font/google";

import "./globals.css";
import { CodeViewerProvider } from "@/components/code/code-viewer";
import QueryProvider from "@/components/providers/query-provider";
import { THEME_INIT_SCRIPT, ThemeProvider } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-plex-sans",
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-plex-mono",
  weight: ["400", "500"],
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: {
    default: "DevPilot · Ask questions about your code",
    template: "%s · DevPilot",
  },
  description:
    "Connect a GitHub repository and get answers about its code, with links to the exact files and lines.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn("h-full antialiased", plexSans.variable, plexMono.variable, instrumentSerif.variable)}
      suppressHydrationWarning
    >
      <head>
        {/* Sets light/dark before the first paint so the page never flashes */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <QueryProvider>
          <ThemeProvider>
            <CodeViewerProvider>{children}</CodeViewerProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
