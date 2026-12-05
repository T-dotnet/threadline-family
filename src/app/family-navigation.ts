import { familyAllChildrenLocation, homeLocation, type AppLocation } from "./app-navigation";

export type FamilySection = "all-children" | "measurements" | "home" | "understanding" | "story" | "questionnaires" | "priorities" | "reviews" | "sharing" | "resources" | "documents";

export function familySection(location: AppLocation): FamilySection {
  if (location.familyView) return location.familyView;
  if (!location.patientId || location.panel === "overview") return "home";
  if (location.panel === "evidence") return "questionnaires";
  if (location.panel === "sharing") return "sharing";
  return "understanding";
}

export function familyLocation(patientId: string, section: FamilySection): AppLocation {
  if (section === "all-children") return { ...familyAllChildrenLocation };
  if (section === "story") return familyLocation(patientId, "understanding");
  const panel = section === "questionnaires" ? "evidence" : section === "sharing" ? "sharing" : section === "measurements" || section === "home" || section === "understanding" || section === "resources" || section === "documents" ? "overview" : section === "priorities" ? "care" : section === "reviews" ? "reports" : "story";
  return { ...homeLocation, patientId, family: true, panel, ...(["measurements", "understanding", "priorities", "reviews", "resources", "documents"].includes(section) ? { familyView: section as AppLocation["familyView"] } : {}), ...(section === "sharing" ? { sharingSection: "messages" as const } : {}) };
}
