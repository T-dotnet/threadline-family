import { ChevronDown, Home, LogOut, Settings, UserRound, Users } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useDemo } from "./use-demo";
import { Button } from "../ui/button";
import { cn } from "../ui/utils";
import { ThreadlineLogo } from "../ui/brand";
import { FamilyWorkspaceShell } from "./FamilyWorkspaceShell";
import { featureFlags } from "../lib/feature-flags";
import { homeLocation, locationHref, type AppLocation } from "./app-navigation";

export type AppPage = "home" | "patients" | "settings";

export function Shell({
  page,
  onNavigate,
  children,
  location,
  onLocationChange,
}: {
  page: AppPage;
  onNavigate(page: AppPage): void;
  children: ReactNode;
  location?: AppLocation;
  onLocationChange?(next: AppLocation): void;
}) {
  const { user, signOut } = useDemo();
  const account = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (account.current && !account.current.contains(event.target as Node)) account.current.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  if (!user) return null;
  if (user.role === "family" && featureFlags.threadChapters && location && onLocationChange) return <FamilyWorkspaceShell location={location} onLocationChange={onLocationChange}>{children}</FamilyWorkspaceShell>;
  const items = [
    { id: "home" as const, label: "Home", icon: Home },
    ...(user.role === "clinician" ? [{ id: "patients" as const, label: "Clients", icon: Users }] : []),
    { id: "settings" as const, label: "Settings", icon: Settings },
  ];
  return (
    <div className="min-h-screen min-w-0">
      <header className="app-topbar sticky top-0 z-20 border-b border-divider bg-surface/95 backdrop-blur">
        <div className="app-topbar-inner">
          <button type="button" onClick={() => onNavigate("home")} className="app-topbar-brand flex min-h-11 items-center rounded-lg text-left">
            <ThreadlineLogo className="w-full" />
          </button>
          <nav className="app-topbar-navigation flex items-center gap-1" aria-label="Main navigation">
            {items.map(({ id, label, icon: Icon }) => (
              <a
                key={id}
                href={locationHref({ ...homeLocation, page: id })}
                aria-current={page === id ? "page" : undefined}
                onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); onNavigate(id); } }}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors",
                  page === id ? "bg-primary-light text-heading" : "text-text-secondary hover:bg-workspace-bg hover:text-heading",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </a>
            ))}
          </nav>
          <div className="app-topbar-account flex items-center justify-end gap-3">
            <details
              ref={account}
              className="relative"
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.open = false; }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && event.currentTarget.open) {
                  event.preventDefault();
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary className="app-account-trigger flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-2 text-heading hover:bg-workspace-bg" aria-label={`Account: ${user.displayName}`}>
                <UserRound className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="app-account-name min-w-0 text-left">
                  <span className="block truncate text-sm font-semibold">{user.displayName}</span>
                  <span className="block text-xs capitalize text-text-secondary">Synthetic {user.role}</span>
                </span>
                <ChevronDown className="app-account-chevron h-4 w-4 shrink-0" aria-hidden="true" />
              </summary>
              <div className="absolute right-0 z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-divider bg-surface p-2 shadow-dropdown">
                <div className="border-b border-divider px-3 pb-3 pt-2">
                  <p className="text-sm font-semibold text-heading">{user.displayName}</p>
                  <p className="mt-1 text-xs capitalize text-text-secondary">Synthetic {user.role}</p>
                </div>
                <Button className="mt-1 w-full justify-start" variant="ghost" onClick={() => void signOut()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
                </Button>
              </div>
            </details>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
