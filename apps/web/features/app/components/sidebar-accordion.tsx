"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CaretDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export type SidebarSectionId =
  | "workspaces"
  | "teams"
  | "lanes"
  | "manage";

type SidebarAccordionContextValue = {
  openId: SidebarSectionId | null;
  toggle: (id: SidebarSectionId) => void;
};

const SidebarAccordionContext =
  createContext<SidebarAccordionContextValue | null>(null);

export function SidebarAccordionGroup({
  activeId,
  children,
}: {
  /** Section that should be open for the current route. */
  activeId: SidebarSectionId | null;
  children: ReactNode;
}) {
  const [openId, setOpenId] = useState<SidebarSectionId | null>(activeId);

  useEffect(() => {
    setOpenId(activeId);
  }, [activeId]);

  const toggle = useCallback((id: SidebarSectionId) => {
    setOpenId((current) => (current === id ? null : id));
  }, []);

  const value = useMemo(
    () => ({ openId, toggle }),
    [openId, toggle],
  );

  return (
    <SidebarAccordionContext.Provider value={value}>
      {children}
    </SidebarAccordionContext.Provider>
  );
}

export function SidebarAccordion({
  id,
  title,
  children,
  className,
}: {
  id: SidebarSectionId;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ctx = useContext(SidebarAccordionContext);
  if (!ctx) {
    throw new Error(
      "SidebarAccordion must be used inside SidebarAccordionGroup",
    );
  }

  const open = ctx.openId === id;

  return (
    <div className={cn("border-b border-line last:border-b-0", className)}>
      <button
        type="button"
        onClick={() => ctx.toggle(id)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-canvas"
      >
        <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-ink-faint uppercase">
          {title}
        </span>
        <CaretDown
          weight="bold"
          className={cn(
            "size-3.5 shrink-0 text-ink-faint transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="px-2 pb-2">{children}</div>
        </div>
      </div>
    </div>
  );
}
