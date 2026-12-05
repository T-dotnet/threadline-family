import { FamilyIconButton, FamilyIconLink, FamilyNavigationButton } from "../ui/family";
import { BookOpen, CircleHelp, LockKeyhole, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Home, Info, LineChart, ListTodo, LogOut, Menu, MessageCircle, NotebookPen, Scale, Settings, Users, X } from "lucide-react";
import { createContext, useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ThreadlineLogo } from "../ui/brand";
import { Button } from "../ui/button";
import { UiThemeProvider } from "../ui/ui-theme";
import { Disclosure } from "../ui/disclosure";
import { Select } from "../ui/input";
import { familyAllChildrenLocation, homeLocation, locationHref, type AppLocation } from "./app-navigation";
import { familyLocation, familySection, type FamilySection } from "./family-navigation";
import { useDemo } from "./use-demo";
import { FamilyObservationForm, type FamilyObservationKind } from "./StoryRecord";

export const FamilyLayoutContext = createContext(false);
export const FamilyPatientContext = createContext<string | null>(null);
type NotePresentation = "inline" | "modal";
export const FamilyNoteContext = createContext<{
  open: boolean;
  presentation: NotePresentation;
  initialKind: FamilyObservationKind;
  busy: boolean;
  openNote(presentation?: NotePresentation, initialKind?: FamilyObservationKind): void;
  setOpen(open: boolean): void;
  setBusy(busy: boolean): void;
} | null>(null);

const destinations = [
  { value: "home", label: "Home", icon: Home },
  { value: "questionnaires", label: "Assessment", icon: ClipboardList },
  { value: "measurements", label: "Understanding", icon: LineChart },
  { value: "understanding", label: "Your story", icon: Info },
  { value: "priorities", label: "Priorities", icon: ListTodo },
  { value: "reviews", label: "Reviews", icon: LineChart },
  { value: "sharing", label: "Care team", icon: MessageCircle },
] as const;

const resourceDestinations = [
  { value: "legal", label: "Legal and policies", icon: Scale },
] as const;

export function FamilyWorkspaceShell({ location, onLocationChange, children }: { location: AppLocation; onLocationChange(next: AppLocation): void; children: ReactNode }) {
  const { state, store, user, signOut } = useDemo();
  const allChildren = location.familyView === "all-children";
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedChild, setSelectedChild] = useState(() => ({ userId: user?.id ?? null, patientId: location.patientId }));
  const [noteSession, setNoteSession] = useState({ userId: user?.id ?? null, patientId: null as string | null, open: false, presentation: "inline" as NotePresentation, initialKind: "observation" as FamilyObservationKind, busy: false });
  const account = useRef<HTMLDetailsElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    setSelectedChild((current) => {
      const userId = user?.id ?? null;
      const patientId = location.settingsPatientId ?? location.patientId ?? (current.userId === userId ? current.patientId : null);
      return current.userId === userId && current.patientId === patientId ? current : { userId, patientId };
    });
  }, [user?.id, location.patientId, location.settingsPatientId]);
  useEffect(() => { if (menuOpen) sidebar.current?.querySelector<HTMLElement>("a")?.focus(); }, [menuOpen]);
  useEffect(() => {
    const desktop = window.matchMedia?.("(min-width: 768px)");
    if (!desktop) return;
    const closeOnDesktop = (event: MediaQueryListEvent) => { if (event.matches) setMenuOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  useEffect(() => {
    function close(event: PointerEvent) { if (account.current && !account.current.contains(event.target as Node)) account.current.open = false; }
    function escape(event: KeyboardEvent) { if (event.key === "Escape") { setMenuOpen(false); if (account.current) account.current.open = false; menu.current?.focus(); } }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, []);
  const patients = user ? store.accessiblePatients(state, user) : [];
  const selectedPatientId = location.settingsPatientId ?? location.patientId ?? (selectedChild.userId === user?.id ? selectedChild.patientId : null);
  const patient = patients.find((item) => item.id === selectedPatientId) ?? patients[0];
  const noteUserId = user?.id ?? null;
  const notePatientId = allChildren ? null : patient?.id ?? null;
  const noteMatches = noteSession.userId === noteUserId && noteSession.patientId === notePatientId;
  const note = noteMatches ? noteSession : { open: false, presentation: "inline" as NotePresentation, initialKind: "observation" as FamilyObservationKind, busy: false };
  useEffect(() => {
    setNoteSession((current) => current.userId === noteUserId && current.patientId === notePatientId ? current : { userId: noteUserId, patientId: notePatientId, open: false, presentation: "inline", initialKind: "observation", busy: false });
  }, [noteUserId, notePatientId]);
  useEffect(() => {
    if (location.page === "settings") setNoteSession((current) => current.presentation === "inline" && current.open && !current.busy ? { ...current, open: false } : current);
  }, [location.page]);
  const openNote = useCallback((presentation: NotePresentation = "modal", initialKind: FamilyObservationKind = "observation") => {
    if (!noteUserId || !notePatientId) return;
    setNoteSession((current) => current.userId === noteUserId && current.patientId === notePatientId && current.busy ? current : { userId: noteUserId, patientId: notePatientId, open: true, presentation, initialKind, busy: false });
  }, [noteUserId, notePatientId]);
  const setNoteOpen = useCallback((open: boolean) => {
    setNoteSession((current) => current.userId === noteUserId && current.patientId === notePatientId && current.open !== open ? { ...current, open, ...(!open ? { busy: false } : {}) } : current);
  }, [noteUserId, notePatientId]);
  const setNoteBusy = useCallback((busy: boolean) => {
    setNoteSession((current) => current.userId === noteUserId && current.patientId === notePatientId && current.busy !== busy ? { ...current, busy } : current);
  }, [noteUserId, notePatientId]);
  if (!user) return null;
  const accountName = user.displayName?.trim() || "Family account";
  const active = location.page === "settings" ? location.settingsSection === "support" || location.settingsSection === "evidence" || location.settingsSection === "legal" ? location.settingsSection : "settings" : familySection(location);
  const relationship = state.relationships.find((item) => item.patientId === patient?.id && item.status === "active" && ["lead_clinician", "clinician"].includes(item.role));
  const unread = state.careCommunicationThreads.filter((thread) => {
    if (thread.patientId !== patient?.id || thread.status !== "open") return false;
    const latest = state.careCommunicationEntries.filter((entry) => entry.threadId === thread.id && entry.authorId !== user.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
    const receipt = state.messageReadReceipts?.find((item) => item.threadId === thread.id && item.userId === user.id);
    return latest && (!receipt || receipt.readThroughAt < latest.createdAt);
  }).length;
  const destination = (section: FamilySection) => patient ? familyLocation(patient.id, section) : { ...homeLocation };
  function follow(event: MouseEvent<HTMLAnchorElement>, next: AppLocation) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault(); onLocationChange(next); setMenuOpen(false);
  }
  function link(section: FamilySection) { const next = destination(section); return { href: locationHref(next), onClick: (event: MouseEvent<HTMLAnchorElement>) => follow(event, next) }; }
  const settings = { ...homeLocation, page: "settings" as const, ...(patient ? { settingsPatientId: patient.id } : {}) };
  const support = { ...settings, settingsSection: "support" as const };
  const documents = destination("documents");
  const resources = destination("resources");

  return <UiThemeProvider value="family"><FamilyLayoutContext.Provider value={true}><FamilyPatientContext.Provider value={patient?.id ?? null}><FamilyNoteContext.Provider value={{ open: note.open, presentation: note.presentation, initialKind: note.initialKind, busy: note.busy, openNote, setOpen: setNoteOpen, setBusy: setNoteBusy }}><div className="family-workspace" data-collapsed={collapsed} data-menu-open={menuOpen}>
    <a className="family-skip-link" href={locationHref(location)} onClick={(event) => { event.preventDefault(); const target = document.getElementById("family-content") ?? document.querySelector("main"); if (target) { target.tabIndex = -1; target.focus(); } }}>Skip to family content</a>
    {menuOpen ? <FamilyNavigationButton variant="backdrop" aria-label="Close family menu" onClick={() => { setMenuOpen(false); menu.current?.focus(); }} /> : null}
    <aside ref={sidebar} id="family-sidebar-menu" className="family-sidebar" aria-label="Family workspace" role={menuOpen ? "dialog" : undefined} aria-modal={menuOpen ? true : undefined} onKeyDown={(event) => {
      if (!menuOpen || event.key !== "Tab") return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a, button")).filter((element) => element.getClientRects().length > 0);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
      <a href={locationHref(familyAllChildrenLocation)} onClick={(event) => follow(event, familyAllChildrenLocation)} className="family-sidebar-brand" aria-label="Threadline home"><ThreadlineLogo /></a>
      <FamilyNavigationButton variant="collapse" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight /> : <ChevronLeft />}</FamilyNavigationButton>
      <FamilyIconButton className="family-menu-close" label="Close navigation" onClick={() => { setMenuOpen(false); menu.current?.focus(); }}><X /></FamilyIconButton>
      <nav aria-label="Family views" className="family-sidebar-navigation">
        {allChildren ? patients.map((child) => <a key={child.id} href={locationHref(familyLocation(child.id, "home"))} onClick={(event) => follow(event, familyLocation(child.id, "home"))} title={collapsed ? `${child.givenName}'s profile` : undefined}><Home aria-hidden="true" /><span className="family-sidebar-label">{child.givenName}'s profile</span></a>) : destinations.map(({ value, label, icon: Icon }) => <a key={value} {...link(value)} aria-current={active === value ? "page" : undefined} aria-label={value === "sharing" && unread ? `Care team ${unread} unread ${unread === 1 ? "message" : "messages"}` : label} title={collapsed ? label : undefined} className={value === "sharing" ? "family-navigation-divider" : undefined}><Icon aria-hidden="true" /><span className="family-sidebar-label">{label}</span>{value === "sharing" && unread ? <span className="family-unread-count" aria-hidden="true">{unread}</span> : null}</a>)}
      </nav>
      <nav aria-label="Family resources" className="family-sidebar-navigation family-sidebar-resources">
        {resourceDestinations.map(({ value, label, icon: Icon }) => {
          const next = { ...settings, settingsSection: value };
          return <a key={value} href={locationHref(next)} onClick={(event) => follow(event, next)} aria-current={active === value ? "page" : undefined} aria-label={label} title={collapsed ? label : undefined}><Icon aria-hidden="true" /><span className="family-sidebar-label">{label}</span></a>;
        })}
        <a href={locationHref(support)} onClick={(event) => follow(event, support)} aria-current={active === "support" ? "page" : undefined} aria-label="Help and support" title={collapsed ? "Help and support" : undefined}><CircleHelp aria-hidden="true" /><span className="family-sidebar-label">Help and support</span></a>
      </nav>
      <a href={locationHref(settings)} onClick={(event) => follow(event, settings)} aria-current={active === "settings" ? "page" : undefined} aria-label="Settings" title={collapsed ? "Settings" : undefined} className="family-sidebar-settings"><Settings aria-hidden="true" /><span className="family-sidebar-label">Settings</span></a>
    </aside>
    <div className="family-workspace-main" inert={menuOpen || undefined}>
      <header className="family-topbar">
        <FamilyIconButton ref={menu} className="family-mobile-menu" label="Open family navigation" aria-controls="family-sidebar-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Menu /></FamilyIconButton>
        <label className="family-profile-switcher"><span className="family-profile-avatar" aria-hidden="true">{allChildren || !patient ? <Users className="size-4" /> : patient.givenName.slice(0, 1)}</span><span className="family-profile-copy"><Select aria-label="Switch child profile" value={allChildren || !patient ? "all-children" : patient.id} onChange={(event) => { if (event.target.value === "all-children") onLocationChange(familyAllChildrenLocation); else onLocationChange(location.page === "settings" ? { ...location, settingsPatientId: event.target.value } : familyLocation(event.target.value, active === "resources" || active === "documents" ? active : "home")); }}><option value="all-children">All Children</option>{patients.map((item) => <option key={item.id} value={item.id}>{item.givenName}</option>)}</Select><span className="family-profile-caption">{allChildren || !patient ? "Family overview" : relationship ? "Connected care" : "Your family record"}</span></span></label>
        <div className="family-topbar-tools">
          {!allChildren && <><FamilyIconLink label="Open family resources" href={locationHref(resources)} onClick={(event) => follow(event, resources)} className="family-resource-shortcut" aria-current={active === "resources" ? "page" : undefined} title="Resources"><BookOpen /></FamilyIconLink>
          <FamilyIconLink label="Open Document Locker" href={locationHref(documents)} onClick={(event) => follow(event, documents)} className="family-doclocker-shortcut" aria-current={active === "documents" ? "page" : undefined} title="Document Locker"><LockKeyhole /></FamilyIconLink>
          <FamilyIconButton label="Add to the picture" onClick={() => openNote("modal")} disabled={!patient || note.busy} className="family-story-shortcut" aria-haspopup="dialog" title="Add to the picture"><NotebookPen /></FamilyIconButton></>}
          <Disclosure ref={account} className="family-account border-0 py-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.open = false; }}><summary aria-label={`Account: ${accountName}`} className="family-account-avatar">{accountName.slice(0, 1)}<ChevronDown className="sr-only" /></summary><div className="family-account-menu"><p className="font-semibold text-heading">{accountName}</p><p className="mt-1 text-xs text-text-secondary">Synthetic family workspace</p><div className="family-account-actions"><a href={locationHref(settings)} onClick={(event) => follow(event, settings)} className="flex min-h-11 items-center gap-2 text-sm text-heading"><Settings className="size-4" aria-hidden="true" />Account settings</a><Button variant="secondary" fullWidth onClick={() => void signOut()}><LogOut className="size-4" aria-hidden="true" />Sign out</Button></div></div></Disclosure>
        </div>
      </header>
      {children}
      {patient && note.presentation === "modal" ? <FamilyObservationForm key={`${user.id}:${patient.id}:${note.initialKind}`} patientId={patient.id} childName={patient.givenName} embedded open={note.open} onOpenChange={setNoteOpen} onBusyChange={setNoteBusy} presentation="modal" initialKind={note.initialKind} /> : null}
    </div>
    <nav className="family-mobile-navigation" data-overview={allChildren || undefined} aria-label="Family shortcuts" inert={menuOpen || undefined}>{allChildren ? <a href={locationHref(familyAllChildrenLocation)} onClick={(event) => follow(event, familyAllChildrenLocation)} aria-current="page"><Users aria-hidden="true" /><span>All children</span></a> : destinations.filter((item) => ["home", "understanding", "questionnaires", "sharing"].includes(item.value)).map(({ value, label, icon: Icon }) => <a key={value} {...link(value)} aria-current={active === value ? "page" : undefined}><Icon aria-hidden="true" /><span>{value === "home" ? "Home" : label}</span></a>)}<FamilyNavigationButton variant="more" aria-label="More family pages" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Menu aria-hidden="true" /><span>More</span></FamilyNavigationButton></nav>
  </div></FamilyNoteContext.Provider></FamilyPatientContext.Provider></FamilyLayoutContext.Provider></UiThemeProvider>;
}
