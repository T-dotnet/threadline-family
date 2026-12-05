import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "../src/domain/access";
import { DEMO_STORAGE_KEY, LocalDemoStore, type StorageLike } from "../src/data/local-demo-store";

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

describe("persistent synthetic store", () => {
  it("persists identity and created patient records", () => {
    const storage = new MemoryStorage();
    const store = new LocalDemoStore(storage);
    let state = store.signIn(store.load(), "clinician-maya");
    state = store.addPatient(state, { givenName: "Noah", age: 11, mode: "clinician_connected" });
    const reloaded = new LocalDemoStore(storage).load();
    expect(reloaded.currentUserId).toBe("clinician-maya");
    expect(reloaded.patients.some(({ givenName }) => givenName === "Noah")).toBe(true);
    expect(storage.getItem(DEMO_STORAGE_KEY)).not.toBeNull();
  });

  it("creates a lead relationship and audit event atomically with a patient", () => {
    const store = new LocalDemoStore(new MemoryStorage());
    let state = store.signIn(store.load(), "clinician-maya");
    state = store.addPatient(state, { givenName: "Leo", age: 8, mode: "clinician_connected" });
    const patient = state.patients.find(({ givenName }) => givenName === "Leo")!;
    expect(state.relationships).toContainEqual(expect.objectContaining({ patientId: patient.id, userId: "clinician-maya", role: "lead_clinician" }));
    expect(state.auditEvents).toContainEqual(expect.objectContaining({ patientId: patient.id, action: "synthetic_patient_created" }));
  });

  it("blocks care-team changes from a guardian", () => {
    const store = new LocalDemoStore(new MemoryStorage());
    const state = store.signIn(store.load(), "family-asha");
    expect(() => store.addCareMember(state, "patient-priya", { displayName: "Dr Test", role: "clinician" })).toThrow(AccessDeniedError);
  });

  it("does not turn an action for another audience into a family action", () => {
    const store = new LocalDemoStore(new MemoryStorage());
    const state = store.signIn(store.load(), "family-asha");
    expect(() => store.completeAction(state, "action-review-priya")).toThrow("outside this role's scope");
  });
});
