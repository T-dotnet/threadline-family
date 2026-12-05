import type { DemoState, ReceivedThreadItem, ThreadActivityRecord } from "./model";

export type ThreadContributorRole = "parent" | "child" | "school" | "clinician";

export interface ThreadContribution {
  id: string;
  patientId: string;
  role: ThreadContributorRole;
  label: string;
  date: string;
  originSystem: "monitor" | "snap5" | "navigator";
  receivedItem?: ReceivedThreadItem;
}

const roleLabels: Record<ThreadContributorRole, string> = {
  parent: "family",
  child: "child",
  school: "school",
  clinician: "clinician",
};

export function threadContributions(state: DemoState, patientId: string): ThreadContribution[] {
  const contributions: ThreadContribution[] = [];
  const add = (item: ThreadContribution) => contributions.push(item);

  for (const session of state.measurementSessions.filter((item) => item.patientId === patientId && item.status === "submitted")) {
    add({ id: `measurement-${session.id}`, patientId, role: contributorRole(session.informant), label: labelFromKey(session.instrumentKey), date: session.submittedAt ?? session.savedAt, originSystem: "monitor" });
  }
  for (const item of state.everydayObservations.filter((entry) => entry.patientId === patientId)) {
    add({ id: `observation-${item.id}`, patientId, role: contributorRole(item.informant), label: "Everyday observation", date: item.observationDate, originSystem: "monitor" });
  }
  for (const item of state.strengthReflections.filter((entry) => entry.patientId === patientId)) {
    add({ id: `strength-${item.id}`, patientId, role: contributorRole(item.informant), label: "Strength reflection", date: item.observedOn, originSystem: "monitor" });
  }
  for (const item of state.personalisedGoals.filter((entry) => entry.patientId === patientId)) {
    add({ id: `goal-${item.id}`, patientId, role: item.ownerType === "clinician_agreed" ? "clinician" : "parent", label: "Personal goal", date: item.targetDate ?? "", originSystem: "monitor" });
  }
  for (const item of state.childStructuredContributions.filter((entry) => entry.patientId === patientId)) {
    add({ id: `child-${item.id}`, patientId, role: "child", label: "Child contribution", date: item.observedOn, originSystem: "monitor" });
  }
  for (const item of state.receivedThreadItems.filter((entry) => entry.patientId === patientId)) {
    add({
      id: `received-${item.id}`,
      patientId,
      role: receivedItemRole(item),
      label: receivedItemLabel(item),
      date: receivedItemDate(item),
      originSystem: item.originSystem,
      receivedItem: item,
    });
  }

  return contributions.sort((left, right) => normaliseDate(left.date).localeCompare(normaliseDate(right.date)) || left.id.localeCompare(right.id));
}

export function threadSummary(contributions: ThreadContribution[]): string {
  if (!contributions.length) return "Your Thread begins with the first thing you add.";
  const roles = [...new Set(contributions.map((item) => roleLabels[item.role]))];
  return `${contributions.length} contribution${contributions.length === 1 ? "" : "s"} from ${joinWords(roles)}.`;
}

export function receivedItemRole(item: ReceivedThreadItem): ThreadContributorRole {
  const payload = record(item.itemSnapshot.payload);
  const informant = record(payload.informant);
  return contributorRole(String(informant.role ?? informant.type ?? "parent"));
}

export function receivedItemLabel(item: ReceivedThreadItem): string {
  const snapshot = item.itemSnapshot;
  const payload = record(snapshot.payload);
  const instrument = record(payload.instrument);
  const candidates = [payload.title, payload.displayName, instrument.displayName, instrument.name, snapshot.title, item.instrumentKey, item.category];
  const value = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  return labelFromKey(String(value ?? "Shared information"));
}

export function receivedItemDate(item: ReceivedThreadItem): string {
  const snapshot = item.itemSnapshot;
  const payload = record(snapshot.payload);
  const candidates = [payload.measuredAt, payload.observedOn, payload.submittedAt, snapshot.releasedAt, snapshot.exportedAt, item.receivedAt];
  return String(candidates.find((candidate) => typeof candidate === "string" && candidate) ?? item.receivedAt);
}

export function receivedItemProvider(item: ReceivedThreadItem): string {
  const payload = record(item.itemSnapshot.payload);
  const informant = record(payload.informant);
  const named = [informant.displayName, informant.name, informant.label].find((candidate) => typeof candidate === "string" && candidate.trim());
  return named ? String(named) : roleLabels[receivedItemRole(item)];
}

export function threadActivitySentence(entry: ThreadActivityRecord, sourceSystem?: "snap5" | "navigator"): string {
  const product = sourceSystem === "snap5" ? "SNAP-5" : sourceSystem === "navigator" ? "Threadline Navigator" : "the connected product";
  switch (entry.event) {
    case "connection.requested": return `Connection requested from ${product}.`;
    case "connection.established": return `Connected to ${product}.`;
    case "connection.disconnected": return `Disconnected from ${product}. Nothing new will be shared.`;
    case "sync.item_committed": return `Added to your Thread from ${product}.`;
    case "connection.suspended": return `Sharing from ${product} is paused.`;
    case "measurement.series_confirmed": return "A clinician confirmed a compatible measurement series.";
    default: return entry.event.startsWith("sync.") ? `Synchronisation activity recorded for ${product}.` : "Thread activity recorded.";
  }
}

export function productDisplayName(system: "snap5" | "navigator"): string {
  return system === "snap5" ? "SNAP-5" : "Threadline Navigator";
}

function contributorRole(value: string): ThreadContributorRole {
  if (value === "child") return "child";
  if (value === "teacher" || value === "school") return "school";
  if (value === "clinician") return "clinician";
  return "parent";
}

function labelFromKey(value: string): string {
  const spaced = value.replaceAll("_", " ").replaceAll("-", " ").trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : "Shared information";
}

function record(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}

function normaliseDate(value: string): string {
  return value || "9999-12-31";
}

function joinWords(values: string[]): string {
  if (values.length < 2) return values[0] ?? "the people who know your child";
  return `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;
}
