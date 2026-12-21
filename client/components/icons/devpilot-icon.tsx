import { useId, type SVGProps } from "react";

import { cn } from "@/lib/utils";

type DevPilotIconProps = SVGProps<SVGSVGElement> & {
  variant?: "color" | "mono";
};

/**
 * The DevPilot mark: a navigation pointer (the "pilot") on a dark cockpit tile,
 * with a dotted route back to a node, like a search hopping through a code graph.
 * The same drawing lives in app/icon.svg for browser tabs.
 */
export function DevPilotIcon({ className, variant = "color", ...props }: DevPilotIconProps) {
  const id = useId().replace(/:/g, "");
  const mono = variant === "mono";
  const tile = mono ? "currentColor" : `url(#${id}-tile)`;
  const arrow = mono ? "var(--background)" : `url(#${id}-arrow)`;
  const node = mono ? "var(--background)" : "#9B8AFB";

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
      {...props}
    >
      {!mono && (
        <defs>
          <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop stopColor="#13234A" />
            <stop offset="1" stopColor="#070C18" />
          </linearGradient>
          <linearGradient id={`${id}-arrow`} x1="18" y1="47" x2="47" y2="17" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0E8F7E" />
            <stop offset="1" stopColor="#5EEAD4" />
          </linearGradient>
        </defs>
      )}
      <rect width="64" height="64" rx="16" fill={tile} />
      {!mono && (
        <rect x="1" y="1" width="62" height="62" rx="15" stroke="#2DD4BF" strokeOpacity=".28" strokeWidth="2" />
      )}
      <path
        d="M20.5 43.5 L28.5 35.5"
        stroke={node}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="0.1 4.4"
      />
      <circle cx="16.5" cy="47.5" r="3.4" fill={node} />
      <path
        d="M47.5 16.5 L19.5 29 Q17.8 29.9 19.6 30.6 L30.6 33.4 L33.4 44.4 Q34.1 46.2 35 44.5 Z"
        fill={arrow}
        stroke={arrow}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Mark plus the "DevPilot" wordmark, for places that need the full logo as one image. */
export function DevPilotLogo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <DevPilotIcon className="size-8 rounded-[10px]" {...props} />
      <span className="text-lg leading-none font-semibold tracking-tight">
        Dev<span className="text-primary">Pilot</span>
      </span>
    </span>
  );
}
