"use client";

import { ThemeProvider } from "@/features/theme/theme-provider";
import { FloatingThemeToggle } from "@/features/theme/theme-toggle";

export function RootProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      {children}
      <FloatingThemeToggle />
    </ThemeProvider>
  );
}
