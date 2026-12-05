import { describe, expect, it } from "vitest";
import { instrumentName, roleName, scoreMethodName } from "../src/domain/presentation";

describe("reviewer-facing labels", () => {
  it("keeps internal instrument, scoring and role keys out of presentation copy", () => {
    expect(instrumentName("rcads-25-caregiver")).toBe("RCADS-25 Caregiver");
    expect(instrumentName("swan")).toBe("SWAN");
    expect(scoreMethodName("swan_domain_mean")).toBe("domain mean");
    expect(roleName("parent")).toBe("Caregiver");
  });
});
