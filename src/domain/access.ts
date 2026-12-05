import type { CareRelationship, DemoState, DemoUser } from "./model";

export function activeRelationshipsForUser(state: DemoState, userId: string): CareRelationship[] {
  return state.relationships.filter(
    (relationship) => relationship.userId === userId && relationship.status === "active",
  );
}

export function canAccessPatient(state: DemoState, user: DemoUser, patientId: string): boolean {
  return activeRelationshipsForUser(state, user.id).some(
    (relationship) => relationship.patientId === patientId,
  );
}

export function canManageCareTeam(state: DemoState, user: DemoUser, patientId: string): boolean {
  if (user.role !== "clinician") return false;
  return activeRelationshipsForUser(state, user.id).some(
    (relationship) =>
      relationship.patientId === patientId && relationship.role === "lead_clinician",
  );
}

export function accessiblePatientIds(state: DemoState, user: DemoUser): Set<string> {
  return new Set(activeRelationshipsForUser(state, user.id).map(({ patientId }) => patientId));
}

export class AccessDeniedError extends Error {
  constructor() {
    super("You do not have access to this synthetic patient record.");
    this.name = "AccessDeniedError";
  }
}

export function requirePatientAccess(state: DemoState, user: DemoUser, patientId: string): void {
  if (!canAccessPatient(state, user, patientId)) throw new AccessDeniedError();
}

export function requireCareTeamManagement(
  state: DemoState,
  user: DemoUser,
  patientId: string,
): void {
  if (!canManageCareTeam(state, user, patientId)) throw new AccessDeniedError();
}
