"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { useTheme } from "@/features/theme/theme-provider";
import { cn } from "@/lib/utils";

export function ThemeToggle({
  className,
  floating = false,
}: {
  className?: string;
  /** Fixed bottom-right control visible on every page. */
  floating?: boolean;
}) {
  const { resolved, toggle } = useTheme();
  const isDark = resolved === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        floating
          ? "fixed right-4 bottom-4 z-[60] inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-[0_8px_28px_-12px_rgba(12,17,24,0.45)] transition-[transform,colors,opacity] hover:border-line-strong hover:text-brand active:scale-[0.96] sm:right-6 sm:bottom-6"
          : "inline-flex size-9 items-center justify-center rounded-[10px] border border-line bg-canvas text-ink-muted transition-[colors,transform] hover:border-line-strong hover:text-ink active:scale-[0.98]",
        className,
      )}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
    >
      {isDark ? (
        <Sun weight="bold" className={floating ? "size-5" : "size-4"} />
      ) : (
        <Moon weight="bold" className={floating ? "size-5" : "size-4"} />
      )}
    </button>
  );
}

/** Always-on floating theme control for the whole app. */
export function FloatingThemeToggle() {
  return <ThemeToggle floating />;
}
