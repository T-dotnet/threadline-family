import {
  accessiblePatientIds,
  requireCareTeamManagement,
  requirePatientAccess,
} from "../domain/access";
import type {
  CareRelationship,
  DemoState,
  DemoUser,
  NewCareMemberInput,
  NewPatientInput,
  Patient,
} from "../domain/model";
import { initialDemoState } from "./fixtures";
import { parseVerifiedEvidencePackage } from "../domain/evidence-package";
import { parseVerifiedMeasurementImport } from "../domain/measurement-import";

export const DEMO_STORAGE_KEY = "threadline-monitor.phase1.v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function cloneInitialState(): DemoState {
  return structuredClone(initialDemoState);
}

export class LocalDemoStore {
  constructor(private readonly storage: StorageLike) {}

  load(): DemoState {
    const raw = this.storage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return cloneInitialState();
    try {
      const parsed = JSON.parse(raw) as DemoState;
      return parsed.schemaVersion === 1
        ? { ...parsed, evidenceImports: parsed.evidenceImports ?? [], measurementImports: parsed.measurementImports ?? [], instrumentDefinitions: parsed.instrumentDefinitions ?? [], measurementSessions: parsed.measurementSessions ?? [], measurementResults: parsed.measurementResults ?? [], measurementBaselines: parsed.measurementBaselines ?? [], instrumentCatalogue: parsed.instrumentCatalogue ?? [], instrumentLicenses: parsed.instrumentLicenses ?? [], instrumentUsage: parsed.instrumentUsage ?? [] }
        : cloneInitialState();
    } catch {
      return cloneInitialState();
    }
  }

  save(state: DemoState): DemoState {
    this.storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  reset(): DemoState {
    const state = cloneInitialState();
    this.save(state);
    return state;
  }

  currentUser(state: DemoState): DemoUser | null {
    return state.users.find(({ id }) => id === state.currentUserId) ?? null;
  }

  signIn(state: DemoState, userId: string): DemoState {
    const user = state.users.find(({ id }) => id === userId);
    if (!user) throw new Error("Unknown synthetic identity.");
    return this.save({
      ...state,
      currentUserId: userId,
      auditEvents: [
        ...state.auditEvents,
        {
          id: crypto.randomUUID(),
          occurredAt: new Date().toISOString(),
          actorId: userId,
          action: "demo_session_started",
          patientId: null,
          detail: { role: user.role },
        },
      ],
    });
  }

  signOut(state: DemoState): DemoState {
    return this.save({ ...state, currentUserId: null });
  }

  accessiblePatients(state: DemoState, user: DemoUser): Patient[] {
    const ids = accessiblePatientIds(state, user);
    return state.patients.filter(({ id }) => ids.has(id));
  }

  addPatient(state: DemoState, input: NewPatientInput): DemoState {
    const actor = this.currentUser(state);
    if (!actor || actor.role !== "clinician") throw new Error("Clinician access required.");
    const patientId = crypto.randomUUID();
    const now = new Date().toISOString();
    const patient: Patient = {
      id: patientId,
      givenName: input.givenName.trim(),
      age: input.age,
      dateOfBirth: null,
      growthReferenceSex: null,
      label: "Synthetic patient",
      mode: input.mode,
      nextReviewDate: null,
      createdAt: now,
    };
    const relationship: CareRelationship = {
      id: crypto.randomUUID(),
      patientId,
      userId: actor.id,
      displayName: actor.displayName,
      role: "lead_clinician",
      status: "active",
      createdAt: now,
    };
    return this.save({
      ...state,
      patients: [...state.patients, patient],
      relationships: [...state.relationships, relationship],
      auditEvents: [
        ...state.auditEvents,
        {
          id: crypto.randomUUID(),
          occurredAt: now,
          actorId: actor.id,
          action: "synthetic_patient_created",
          patientId,
          detail: { mode: input.mode },
        },
      ],
    });
  }

  addCareMember(state: DemoState, patientId: string, input: NewCareMemberInput): DemoState {
    const actor = this.currentUser(state);
    if (!actor) throw new Error("Authentication required.");
    requireCareTeamManagement(state, actor, patientId);
    const now = new Date().toISOString();
    const memberId = crypto.randomUUID();
    const memberRole = input.role === "guardian" ? "family" : "clinician";
    const member: DemoUser = {
      id: memberId,
      displayName: input.displayName.trim(),
      role: memberRole,
      subtitle: "Synthetic care team member",
    };
    const relationship: CareRelationship = {
      id: crypto.randomUUID(),
      patientId,
      userId: memberId,
      displayName: member.displayName,
      role: input.role,
      status: "active",
      createdAt: now,
    };
    return this.save({
      ...state,
      users: [...state.users, member],
      relationships: [...state.relationships, relationship],
      auditEvents: [
        ...state.auditEvents,
        {
          id: crypto.randomUUID(),
          occurredAt: now,
          actorId: actor.id,
          action: "care_team_member_added",
          patientId,
          detail: { role: input.role },
        },
      ],
    });
  }

  completeAction(state: DemoState, actionId: string): DemoState {
    const actor = this.currentUser(state);
    if (!actor) throw new Error("Authentication required.");
    const action = state.actions.find(({ id }) => id === actionId);
    if (!action) throw new Error("Action not found.");
    requirePatientAccess(state, actor, action.patientId);
    if (action.audience !== actor.role) throw new Error("Action is outside this role's scope.");
    return this.save({
      ...state,
      actions: state.actions.map((candidate) =>
        candidate.id === actionId ? { ...candidate, status: "complete" as const } : candidate,
      ),
      auditEvents: [
        ...state.auditEvents,
        {
          id: crypto.randomUUID(),
          occurredAt: new Date().toISOString(),
          actorId: actor.id,
          action: "demo_action_completed",
          patientId: action.patientId,
          detail: { actionId },
        },
      ],
    });
  }

  patientForUser(state: DemoState, patientId: string): Patient {
    const actor = this.currentUser(state);
    if (!actor) throw new Error("Authentication required.");
    requirePatientAccess(state, actor, patientId);
    const patient = state.patients.find(({ id }) => id === patientId);
    if (!patient) throw new Error("Patient not found.");
    return patient;
  }

  async importEvidencePackage(state: DemoState, patientId: string, input: unknown): Promise<DemoState> {
    const actor = this.requireClinicianForImport(state, patientId);
    const incoming = await parseVerifiedEvidencePackage(input);
    this.requireSyntheticSubjectMatch(incoming.subject, patientId);
    if (state.evidenceImports.some(({ packageId }) => packageId === incoming.packageId)) return state;
    const now = new Date().toISOString();
    return this.save({
      ...state,
      evidenceImports: [...state.evidenceImports, {
        packageId: incoming.packageId,
        patientId,
        sourceSystem: incoming.sourceSystem,
        sourceRecordId: incoming.sourceRecordId,
        sourceVersion: incoming.sourceVersion,
        importedAt: now,
        importedBy: actor.id,
        originalPackage: incoming,
      }],
      timeline: [...state.timeline, {
        id: crypto.randomUUID(),
        patientId,
        occurredOn: now,
        title: "Evidence Package imported",
        detail: `${incoming.items.length} source item${incoming.items.length === 1 ? "" : "s"} retained without clinical interpretation.`,
        source: `${incoming.sourceSystem}, version ${incoming.sourceVersion}`,
      }],
      auditEvents: [...state.auditEvents, {
        id: crypto.randomUUID(),
        occurredAt: now,
        actorId: actor.id,
        action: "evidence_package_imported",
        patientId,
        detail: { packageId: incoming.packageId, sourceSystem: incoming.sourceSystem, sourceVersion: incoming.sourceVersion },
      }],
    });
  }

  async importMeasurement(state: DemoState, patientId: string, input: unknown): Promise<DemoState> {
    const actor = this.requireClinicianForImport(state, patientId);
    const incoming = await parseVerifiedMeasurementImport(input);
    this.requireSyntheticSubjectMatch(incoming.subject, patientId);
    const importId = incoming.schemaVersion === "1.0" ? incoming.exchangeId : incoming.importId;
    const respondent = incoming.schemaVersion === "1.0" ? incoming.informant.role : incoming.respondent;
    if (state.measurementImports.some((item) => item.exchangeId === importId || item.importId === importId)) return state;
    const now = new Date().toISOString();
    return this.save({
      ...state,
      measurementImports: [...state.measurementImports, {
        importId,
        exchangeId: incoming.schemaVersion === "1.0" ? incoming.exchangeId : null,
        patientId,
        instrumentKey: incoming.instrument.key,
        instrumentVersion: incoming.instrument.version,
        respondent,
        importedAt: now,
        importedBy: actor.id,
        originalImport: incoming,
      }],
      measurementRequests: state.measurementRequests.map((request) =>
        request.patientId === patientId
        && request.instrumentKey === incoming.instrument.key
        && request.instrumentVersion === incoming.instrument.version
        && request.respondent === respondent
          ? { ...request, status: "completed" as const, completedAt: now }
          : request,
      ),
      auditEvents: [...state.auditEvents, {
        id: crypto.randomUUID(),
        occurredAt: now,
        actorId: actor.id,
        action: "measurement_imported",
        patientId,
        detail: {
          importId,
          instrumentKey: incoming.instrument.key,
          instrumentVersion: incoming.instrument.version,
          respondent,
        },
      }],
    });
  }

  private requireClinicianForImport(state: DemoState, patientId: string): DemoUser {
    const actor = this.currentUser(state);
    if (!actor || actor.role !== "clinician") throw new Error("Clinician access required for imports.");
    requirePatientAccess(state, actor, patientId);
    return actor;
  }

  private requireSyntheticSubjectMatch(subject: { externalId: string; namespace: string }, patientId: string): void {
    if (subject.namespace !== "threadline.monitor.synthetic" || subject.externalId !== patientId) {
      throw new Error("Import subject does not exactly match the selected synthetic patient.");
    }
  }
}
