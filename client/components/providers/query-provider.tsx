"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

import { setAuthCookie } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api";

/**
 * When the backend says "not signed in" (e.g. the session expired), clear the frontend's
 * signed-in flag and go to the login page, instead of showing a confusing error.
 */
function handleSignedOut(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 401 || typeof window === "undefined") return;
  const path = window.location.pathname;
  if (path === "/" || path.startsWith("/login") || path.startsWith("/auth")) return;
  setAuthCookie(false);
  const next = encodeURIComponent(path + window.location.search);
  window.location.replace(`/login?error=expired&next=${next}`);
}

function makeClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: handleSignedOut }),
    mutationCache: new MutationCache({ onError: handleSignedOut }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        // Retry network hiccups once, but not "not found" or "not signed in"
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 1,
      },
    },
  });
}

const QueryProvider = ({ children }: { children: React.ReactNode }) => {
  const [client] = React.useState(makeClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

export default QueryProvider;
