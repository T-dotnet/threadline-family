import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Shell, type AppPage } from "./app/Shell";
import { SignIn } from "./app/SignIn";
import { AccountStatus } from "./app/AccountStatus";
import { PasswordRecovery } from "./app/PasswordRecovery";
import { useDemo } from "./app/use-demo";
import { EvidenceNavigationProvider } from "./app/evidence-navigation";
import { LegalDocumentView } from "./app/LegalDocumentView";
import { PolicyAcceptanceGate } from "./app/PolicyAcceptanceGate";
import { homeLocation, locationHref, settingsSectionLabels, useAppNavigation, type OpenPatient, type AppLocation } from "./app/app-navigation";
import { Button } from "./ui/button";
import { PageContainer } from "./ui/section";
import type { ClientListView } from "./app/Patients";
import { featureFlags } from "./lib/feature-flags";

const ClinicianHome = lazy(() => import("./app/ClinicianHome").then((module) => ({ default: module.ClinicianHome })));
const FamilyHome = lazy(() => import("./app/FamilyHome").then((module) => ({ default: module.FamilyHome })));
const PatientWorkspace = lazy(() => import("./app/PatientWorkspace").then((module) => ({ default: module.PatientWorkspace })));
const Patients = lazy(() => import("./app/Patients").then((module) => ({ default: module.Patients })));
const SettingsPage = lazy(() => import("./app/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const AdminHome = lazy(() => import("./app/AdminHome").then((module) => ({ default: module.AdminHome })));
const ExternalCollection = lazy(() => import("./app/ExternalCollection").then((module) => ({ default: module.ExternalCollection })));

export default function App() {
  const { user, state, store, loading, recoveringPassword } = useDemo();
  const inviteToken = new URLSearchParams(window.location.search).get("invite");
  const legalPolicyKey = new URLSearchParams(window.location.search).get("policy") ?? undefined;
  const { location, navigate: go } = useAppNavigation();
  const evidenceKey = location.explanationKey;
  const navigationOwnerId = useRef<string | null>(null);
  const [clientListView, setClientListView] = useState<ClientListView>({ query: "", filter: "all", sort: "name" });
  const activeUserId = user?.id ?? null;
  const identityChanged = navigationOwnerId.current !== null && activeUserId !== navigationOwnerId.current;
  const settingsSection = (location.settingsSection === "practice" && user?.role !== "clinician") || (location.settingsSection === "connections" && user?.role === "clinician") || (location.settingsSection === "permissions" && user?.role !== "family") ? "account" : location.settingsSection;
  const movedFamilySection = location.sharingSection === "connections" || location.sharingSection === "permissions" ? location.sharingSection : null;
  const legacyFamilySettings = user?.role === "family" && location.page === "home" && location.panel === "sharing" && location.patientId && movedFamilySection;
  const legacyFamilyResources = location.page === "home" && location.panel === "sharing" && location.sharingSection === "resources";
  const legacyFamilyStory = featureFlags.threadChapters && user?.role === "family" && Boolean(location.patientId) && location.panel === "story";
  const permittedLocation: AppLocation = user?.role === "family"
    ? legacyFamilySettings
      ? { ...homeLocation, page: "settings", family: true, settingsSection: movedFamilySection!, settingsPatientId: location.patientId! }
      : legacyFamilyResources
        ? { ...homeLocation, patientId: location.patientId, family: true, familyView: "resources" }
        : { ...location, ...(legacyFamilyStory ? { familyView: "understanding" as const } : {}), settingsSection, page: location.page === "patients" ? "home" : location.page, family: true, reviewOpen: false, panel: legacyFamilyStory ? "overview" : ["story", "evidence", "sharing"].includes(location.panel) || (location.family && (location.panel === "overview" || Boolean(location.familyView))) ? location.panel : "story" }
    : { ...location, settingsSection, family: false, page: location.patientId ? "patients" : location.page };
  const visiblePatientId = identityChanged ? null : permittedLocation.patientId;
  useEffect(() => {
    if (!loading && user && !identityChanged && locationHref(permittedLocation) !== locationHref(location)) go(permittedLocation, true);
  }, [loading, user, identityChanged, location, go]);
  useEffect(() => {
    const section = user?.role === "family" && permittedLocation.familyView === "measurements" ? "Understanding" : user?.role === "family" && permittedLocation.familyView === "understanding" ? "Your story" : user?.role === "family" && permittedLocation.familyView === "documents" ? "Document Locker" : user?.role === "family" && permittedLocation.panel === "evidence" ? "Questionnaires" : user?.role === "family" && permittedLocation.familyView ? permittedLocation.familyView[0].toUpperCase() + permittedLocation.familyView.slice(1) : permittedLocation.reviewOpen ? "Review" : permittedLocation.panel === "reports" ? "Reviews" : permittedLocation.panel[0].toUpperCase() + permittedLocation.panel.slice(1);
    if (loading) document.title = "Threadline";
    else if (!user) document.title = "Threadline · Sign in";
    else if (user.role === "admin") document.title = "Threadline · Administration";
    else if (user.role === "family" && permittedLocation.familyView === "all-children") document.title = "Threadline · All children";
    else if (visiblePatientId) document.title = `Threadline · ${section}`;
    else if (location.page === "patients") document.title = "Threadline · Clients";
    else if (location.page === "settings" && (evidenceKey || location.settingsSection === "evidence")) document.title = "Threadline · Evidence Library";
    else if (location.page === "settings") document.title = `Threadline · ${settingsSectionLabels[location.settingsSection ?? "account"]} · Settings`;
    else document.title = "Threadline · Home";
  }, [loading, user, visiblePatientId, location, evidenceKey]);
  useEffect(() => {
    if (loading) return;
    if (navigationOwnerId.current && navigationOwnerId.current !== activeUserId) { go({ ...homeLocation }, true); setClientListView({ query: "", filter: "all", sort: "name" }); }
    navigationOwnerId.current = activeUserId;
  }, [activeUserId, loading, go]);
  if (window.location.pathname.startsWith("/legal")) return <LegalDocumentView policyKey={legalPolicyKey} />;
  if (inviteToken) return <Suspense fallback={<LoadingView />}><ExternalCollection token={inviteToken} /></Suspense>;
  if (loading) return <main className="flex min-h-screen items-center justify-center bg-workspace-bg text-heading">Loading Threadline</main>;
  if (recoveringPassword) return <PasswordRecovery />;
  if (!user) return <SignIn />;
  if (user.role === "clinician" && user.status !== "approved") return <AccountStatus />;
  if (user.status === "suspended") return <AccountStatus />;
  if (user.role === "admin") return <PolicyAcceptanceGate role={user.role}><Suspense fallback={<LoadingView />}><AdminHome /></Suspense></PolicyAcceptanceGate>;
  function navigate(nextPage: AppPage) {
    go({ ...homeLocation, page: nextPage });
  }
  function openEvidence(explanationKey: string) {
    go({ ...homeLocation, page: "settings", settingsSection: "evidence", explanationKey });
  }
  const openPatient: OpenPatient = (id, panel) => go({ ...homeLocation, page: user!.role === "family" ? "home" : "patients", patientId: id, family: user!.role === "family", panel: panel === "review" ? "reports" : panel ?? (user!.role === "family" ? "story" : "overview"), reviewOpen: panel === "review" });
  const accessible = !visiblePatientId || store.accessiblePatients(state, user).some((patient) => patient.id === visiblePatientId);
  const familyArea = featureFlags.threadChapters && user.role === "family";
  return <PolicyAcceptanceGate role={user.role}>
    <EvidenceNavigationProvider onOpen={openEvidence}><Shell page={permittedLocation.page} onNavigate={navigate} location={permittedLocation} onLocationChange={go}><Suspense fallback={<LoadingView />}>
      {visiblePatientId && accessible && !familyArea ? <PatientWorkspace key={visiblePatientId} patientId={visiblePatientId} initialPanel={permittedLocation.panel === "evidence" ? "evidence" : "story"} location={permittedLocation} onLocationChange={(next) => go({ ...permittedLocation, ...next })} onBack={() => navigate(user.role === "clinician" ? "patients" : "home")} /> : null}
      {!accessible ? <PageContainer><h1 className="font-serif text-3xl text-heading">This record is unavailable</h1><p className="mt-3 text-text-secondary">Return to your available records to continue.</p><Button className="mt-5" onClick={() => navigate(user.role === "clinician" ? "patients" : "home")}>Back to {user.role === "clinician" ? "Clients" : "Home"}</Button></PageContainer> : null}
      {!visiblePatientId && permittedLocation.page === "home" && user.role === "clinician" ? <ClinicianHome onOpenPatient={openPatient} onOpenThread={() => navigate("settings")} /> : null}
      {accessible && (!visiblePatientId || familyArea) && permittedLocation.page === "home" && user.role === "family" ? <FamilyHome location={familyArea ? permittedLocation : undefined} onLocationChange={familyArea ? go : undefined} onOpenPatient={openPatient} onOpenQuestionnaire={(patientId, requestId) => go({ ...homeLocation, page: "home", patientId, family: true, panel: "evidence", requestId })} onOpenThread={() => navigate("settings")} /> : null}
      {!visiblePatientId && permittedLocation.page === "patients" && user.role === "clinician" ? <Patients onOpenPatient={openPatient} view={clientListView} onViewChange={setClientListView} /> : null}
      {!visiblePatientId && permittedLocation.page === "settings" ? <SettingsPage patientId={permittedLocation.settingsPatientId} initialEvidenceKey={evidenceKey ?? undefined} section={permittedLocation.settingsSection ?? "account"} policyKey={permittedLocation.policyKey} onSectionChange={(settingsSection, policyKey, settingsPatientId) => go({ ...homeLocation, page: "settings", settingsSection, ...(settingsPatientId ?? permittedLocation.settingsPatientId ? { settingsPatientId: settingsPatientId ?? permittedLocation.settingsPatientId } : {}), ...(policyKey ? { policyKey } : {}) })} /> : null}
    </Suspense></Shell></EvidenceNavigationProvider>
  </PolicyAcceptanceGate>;
}

function LoadingView() { return <main className="flex min-h-[50vh] items-center justify-center text-sm text-text-secondary">Loading view</main>; }
