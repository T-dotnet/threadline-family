import type { DemoState, MeasurementResult, MeasurementSession } from "./model";
import type { StoryDevelopment } from "./story";
import { roleName } from "./presentation";

export type StoryContributor = { key: string; name: string; contributionCount: number };
export type StoryContributorDetails = { contributors: StoryContributor[]; unattributedCount: number };

/** Counts recorded people only. Source labels, roles and recording actors are not identities. */
export function storyContributorDetails(state: DemoState, patientId: string, developments: StoryDevelopment[]): StoryContributorDetails {
  const sessions = state.measurementSessions.filter((item) => item.patientId === patientId);
  const results = state.measurementResults.filter((item) => item.patientId === patientId);
  const invitations = new Set(sessions.map((item) => item.invitationId).filter((id): id is string => Boolean(id)));
  for (const item of state.patientInvitations ?? []) if (item.patientId === patientId) invitations.add(item.id);
  function identity(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const id = value.trim();
    if (!id || /^(parent|guardian|caregiver|carer|teacher|school|child|youth|patient|self|clinician|family|admin|unknown|unidentified|system)$/i.test(id)
      || /(?:^|[:/_-])(?:unidentified|unknown)$/i.test(id) || /(?:^|[:/_-])invit(?:e|ation)(?:[:/_-]|$)/i.test(id)
      || invitations.has(id) || [...invitations].some((invitation) => id.endsWith(`:${invitation}`))) return null;
    return id;
  }
  const key = (namespace: string, id: string) => JSON.stringify([namespace, id]);
  const child = key("child", patientId);
  const names = new Map(state.users.filter((user) => string(user.displayName)).map((user) => [key("account", user.id), user.displayName.trim()]));
  names.set(child, state.patients.find((patient) => patient.id === patientId)?.givenName ?? "Child");
  const sessionById = new Map(sessions.map((item) => [item.id, item]));
  const externalAccounts = new Map<string, Set<string>>();
  for (const session of sessions) {
    const account = identity(session.contributorId);
    const external = identity(session.externalInformantId);
    if (account && external) addAlias(externalAccounts, external, key("account", account));
  }
  function sessionIdentity(session: MeasurementSession | undefined): string | null {
    const account = identity(session?.contributorId);
    if (account) return key("account", account);
    const external = identity(session?.externalInformantId);
    if (!external) return null;
    const accounts = externalAccounts.get(external);
    return accounts ? only(accounts) : key("external", external);
  }
  const aliases = new Map<string, Set<string>>();
  for (const session of sessions) {
    const person = sessionIdentity(session);
    if (!person) continue;
    for (const raw of [session.contributorId, session.externalInformantId]) {
      const alias = identity(raw);
      if (alias) addAlias(aliases, alias, person);
    }
  }
  for (const result of results) {
    const alias = identity(result.raterKey);
    const person = result.informant === "child" ? child : sessionIdentity(sessionById.get(result.sessionId));
    if (alias && person) addAlias(aliases, alias, person);
  }
  function measurementIdentity(result: MeasurementResult): string | null {
    if (result.informant === "child") return child;
    const person = sessionIdentity(sessionById.get(result.sessionId));
    if (person) return person;
    const alias = identity(result.raterKey);
    if (!alias) return null;
    const people = aliases.get(alias);
    return people ? only(people) : key("rater", alias);
  }
  const attributed = new Map<string, string | null>();
  for (const result of results) {
    const person = measurementIdentity(result);
    attributed.set(`measurement-${result.id}`, person);
    if (person && !names.has(person)) names.set(person, string(result.raterLabel) ?? string(sessionById.get(result.sessionId)?.contributorLabel) ?? `${roleName(result.informant)} (name not recorded)`);
  }
  for (const item of state.childStructuredContributions) if (item.patientId === patientId) attributed.set(`child-${item.id}`, child);
  for (const [prefix, items] of [
    ["observation", state.everydayObservations], ["strength", state.strengthReflections], ["tolerability", state.tolerabilityObservations],
  ] as const) {
    for (const item of items) if (item.patientId === patientId && item.informant === "child") attributed.set(`${prefix}-${item.id}`, child);
  }
  for (const item of state.careActivityRecords) if (item.patientId === patientId && item.reportedBy === "child") attributed.set(`life-${item.id}`, child);
  for (const item of state.receivedThreadItems) {
    if (item.patientId !== patientId) continue;
    const payload = record(item.itemSnapshot.payload);
    const informant = record(payload.informant);
    const namespace = string(record(item.itemSnapshot.origin).originNamespace);
    const id = identity(informant.sourceId ?? informant.id);
    const personRole = ["parent", "guardian", "teacher", "school", "clinician"].includes(String(informant.role));
    const person = informant.role === "child" ? child : personRole && namespace && id ? key(`source:${item.originSystem}:${namespace}`, id) : null;
    attributed.set(`shared-${item.id}`, person);
    if (person && !names.has(person)) names.set(person, string(informant.displayLabel) ?? "Name not recorded");
  }
  const counts = new Map<string, number>();
  let unattributedCount = 0;
  for (const development of developments) {
    const person = attributed.get(development.id);
    if (person) counts.set(person, (counts.get(person) ?? 0) + 1);
    else unattributedCount++;
  }
  return { contributors: [...counts].map(([person, contributionCount]) => ({ key: person, name: names.get(person) ?? "Name not recorded", contributionCount }))
    .sort((left, right) => right.contributionCount - left.contributionCount || left.name.localeCompare(right.name)), unattributedCount };
}

export function storyContributorSummary(state: DemoState, patientId: string, developments: StoryDevelopment[]): { count: number; hasUnattributed: boolean } {
  const { contributors, unattributedCount } = storyContributorDetails(state, patientId, developments);
  return { count: contributors.length, hasUnattributed: unattributedCount > 0 };
}

function addAlias(aliases: Map<string, Set<string>>, alias: string, person: string) {
  const people = aliases.get(alias) ?? new Set<string>();
  people.add(person);
  aliases.set(alias, people);
}
function only(people: Set<string>): string | null { return people.size === 1 ? [...people][0] : null; }
function record(value: unknown): Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function string(value: unknown): string | null { return typeof value === "string" && value.trim() ? value.trim() : null; }
