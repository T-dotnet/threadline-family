import { useCallback, useEffect, useRef, useState } from "react";
import type { AppPage } from "./Shell";

export const recordSections = ["overview", "story", "care", "evidence", "reports", "sharing"] as const;
export type RecordSection = typeof recordSections[number];
export const careSections = ["summary", "records", "setup", "plan", "goals", "before", "treatment", "interventions", "clinical", "physical", "tolerability", "sleep", "child"] as const;
export type CareSection = typeof careSections[number];
export const sharingSections = ["messages", "resources", "connections", "permissions"] as const;
export type SharingSection = typeof sharingSections[number];
export type WorkspaceLocation = { panel: RecordSection; careSection: CareSection; sharingSection?: SharingSection; evidenceSection?: "results" | "requests" | "history" | "trends"; requestId?: string; reviewOpen: boolean };
export const settingsSections = ["account", "notifications", "practice", "connections", "permissions", "security", "support", "evidence", "legal"] as const;
export type SettingsSection = typeof settingsSections[number];
export const settingsSectionLabels: Record<SettingsSection, string> = {
  account: "Profile",
  notifications: "Notifications",
  practice: "Practice",
  connections: "Connected products",
  permissions: "Care team and access",
  security: "Privacy and security",
  support: "Help and support",
  evidence: "Evidence Library",
  legal: "Legal and policies",
};
export type AppLocation = WorkspaceLocation & { page: AppPage; patientId: string | null; family: boolean; familyView?: "all-children" | "measurements" | "understanding" | "priorities" | "reviews" | "resources" | "documents"; explanationKey?: string; settingsSection?: SettingsSection; settingsPatientId?: string; policyKey?: string };
export type OpenPatient = (patientId: string, panel?: "story" | "overview" | "evidence" | "review" | "sharing") => void;

export const homeLocation: AppLocation = { page: "home", patientId: null, family: false, panel: "overview", careSection: "records", reviewOpen: false };
export const familyAllChildrenLocation: AppLocation = { ...homeLocation, family: true, familyView: "all-children" };
export const beforeAppNavigation = "threadline:before-navigation";
const historyIndexKey = "threadlineNavigationIndex";

function mayNavigate() {
  return window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }));
}

export function readLocation(hash: string): AppLocation {
  try {
    const parts = hash.replace(/^#\/?/, "").split("?")[0].split("/").map(decodeURIComponent);
    if (parts[0] === "family" && (!parts[1] || parts[1] === "all-children")) return { ...familyAllChildrenLocation };
    if (parts[0] === "settings") {
      const params = new URLSearchParams(hash.split("?")[1] ?? "");
      const explanationKey = params.get("explanation");
      const settingsPatientId = params.get("child");
      const settingsSection = explanationKey ? "evidence" : settingsSections.includes(parts[1] as SettingsSection) ? parts[1] as SettingsSection : "account";
      return { ...homeLocation, page: "settings", settingsSection, ...(settingsPatientId ? { settingsPatientId } : {}), ...(settingsSection === "legal" ? { policyKey: parts[2] } : {}), ...(explanationKey ? { explanationKey } : {}) };
    }
    if (parts[0] === "clients" || parts[0] === "family") {
      const family = parts[0] === "family";
      if (!parts[1]) return { ...homeLocation, page: family ? "home" : "patients" };
      const requested = parts[2] === "reviews" || parts[2] === "review" ? "reports" : parts[2];
      const familyView = family && ["measurements", "understanding", "priorities", "reviews", "resources", "documents"].includes(parts[2]) ? parts[2] as AppLocation["familyView"] : undefined;
      const panel = familyView === "measurements" || familyView === "understanding" || familyView === "resources" || familyView === "documents" ? "overview" : familyView === "priorities" ? "care" : recordSections.includes(requested as RecordSection) ? requested as RecordSection : family ? "story" : "overview";
      const careSection = careSections.includes(parts[3] as CareSection) ? (parts[3] === "summary" ? "records" : parts[3]) as CareSection : "records";
      const sharingSection = sharingSections.includes(parts[3] as SharingSection) ? parts[3] as SharingSection : "messages";
      const evidenceSection = parts[3] === "requests" || parts[3] === "history" || parts[3] === "trends" ? parts[3] : "results";
      const requestId = family && panel === "evidence" ? new URLSearchParams(hash.split("?")[1] ?? "").get("request") : null;
      return { page: family ? "home" : "patients", patientId: parts[1], family, panel, careSection, ...(familyView ? { familyView } : {}), ...(panel === "sharing" ? { sharingSection } : {}), ...(panel === "evidence" ? { evidenceSection } : {}), ...(requestId ? { requestId } : {}), reviewOpen: parts[2] === "review" };
    }
  } catch { /* A malformed address returns to the navigable Home surface. */ }
  return { ...homeLocation };
}

export function locationHref(location: AppLocation): string {
  if (location.family && location.familyView === "all-children") return "#/family";
  if (!location.patientId) {
    if (location.page === "settings") {
      const section = location.explanationKey ? "evidence" : location.settingsSection ?? "account";
      const params = new URLSearchParams();
      if (location.settingsPatientId) params.set("child", location.settingsPatientId);
      if (section === "evidence" && location.explanationKey) params.set("explanation", location.explanationKey);
      return `#/settings${section === "account" ? "" : `/${section}`}${section === "legal" && location.policyKey ? `/${encodeURIComponent(location.policyKey)}` : ""}${params.size ? `?${params}` : ""}`;
    }
    return `#/${location.page === "patients" ? "clients" : location.page}`;
  }
  const section = location.family && location.familyView ? location.familyView : location.reviewOpen ? "review" : location.panel === "reports" ? "reviews" : location.panel;
  return `#/${location.family ? "family" : "clients"}/${encodeURIComponent(location.patientId)}/${section}${!location.reviewOpen && location.panel === "care" && !["summary", "records"].includes(location.careSection) ? `/${location.careSection}` : location.panel === "evidence" && location.evidenceSection && location.evidenceSection !== "results" ? `/${location.evidenceSection}` : location.panel === "sharing" && (!location.family || location.sharingSection) ? `/${location.sharingSection ?? "messages"}` : ""}${location.family && location.panel === "evidence" && location.requestId ? `?request=${encodeURIComponent(location.requestId)}` : ""}`;
}

export function useAppNavigation() {
  const [location, setLocation] = useState(() => readLocation(window.location.hash));
  const current = useRef({ href: window.location.hash, index: Number(window.history.state?.[historyIndexKey] ?? 0) });
  const restoring = useRef(false);
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, [historyIndexKey]: current.current.index }, "");
    const sync = () => {
      const href = window.location.hash;
      if (href === current.current.href) { restoring.current = false; return; }
      if (restoring.current) return;
      const recordedIndex = window.history.state?.[historyIndexKey];
      const index = typeof recordedIndex === "number" ? recordedIndex : current.current.index + 1;
      if (!mayNavigate()) {
        if (typeof recordedIndex !== "number") {
          window.history.pushState({ [historyIndexKey]: current.current.index }, "", current.current.href || "#/home");
          return;
        }
        restoring.current = true;
        window.history.go(current.current.index === index ? -1 : current.current.index - index);
        return;
      }
      const nextIndex = index === current.current.index ? index + 1 : index;
      window.history.replaceState({ ...window.history.state, [historyIndexKey]: nextIndex }, "");
      current.current = { href, index: nextIndex };
      setLocation(readLocation(href));
    };
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener("hashchange", sync); };
  }, []);
  const navigate = useCallback((next: AppLocation, replace = false) => {
    const href = locationHref(next);
    if (href !== window.location.hash) {
      if (!mayNavigate()) return false;
      const index = current.current.index + (replace ? 0 : 1);
      window.history[replace ? "replaceState" : "pushState"]({ ...window.history.state, [historyIndexKey]: index }, "", href);
      current.current = { href, index };
    }
    setLocation(next);
    return true;
  }, []);
  return { location, navigate };
}
