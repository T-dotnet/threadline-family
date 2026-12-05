import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const client = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function signIn(email) { const db = client(); const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) throw error ?? new Error(`Unable to sign in ${email}`); return { db, user: data.user }; }
async function required(query, label) { const { data, error } = await query; if (error) throw new Error(`${label}: ${error.message}`); return data; }
async function mustFail(query, label) { const { error } = await query; if (!error) throw new Error(`${label}: expected the operation to fail`); return error.message; }

const clinician = await signIn("clinician.monitor@threadline.com.au");
const family = await signIn("family.monitor@threadline.com.au");
const admin = await signIn("admin.monitor@threadline.com.au");
const priya = await required(clinician.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "Priya").single(), "Priya lookup");
if (!priya.is_synthetic) throw new Error("Phase 7.1 test refuses non-synthetic records.");

const clinicianProfile = await required(clinician.db.from("profiles").select("display_name,phone,professional_title,registration_authority,registration_number,practice_affiliation,status").eq("id", clinician.user.id).single(), "clinician profile");
await required(clinician.db.rpc("update_own_profile", {
  p_display_name: clinicianProfile.display_name,
  p_phone: clinicianProfile.phone ?? "",
  p_professional_title: clinicianProfile.professional_title || "Synthetic clinician",
  p_registration_authority: clinicianProfile.registration_authority || "Synthetic administrative reference",
  p_registration_number: clinicianProfile.registration_number || "SYNTHETIC-NOT-VERIFIED",
  p_practice_affiliation: clinicianProfile.practice_affiliation ?? "",
}), "profile persistence");

const acceptedId = await required(clinician.db.rpc("create_patient_invitation", {
  p_patient_id: priya.id,
  p_email: "family.monitor@threadline.com.au",
  p_display_name: "Synthetic Family",
  p_relationship_role: "guardian",
  p_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
}), "family invitation creation");
const familyInvitations = await required(family.db.from("patient_invitations").select("id,status,patient_id,relationship_role").eq("id", acceptedId), "family invitation visibility");
if (familyInvitations.length !== 1) throw new Error("Invited family account could not see its invitation.");
await required(family.db.rpc("accept_patient_invitation", { p_invitation_id: acceptedId }), "family invitation acceptance");
const accepted = await required(clinician.db.from("patient_invitations").select("status,accepted_by").eq("id", acceptedId).single(), "accepted invitation state");
if (accepted.status !== "accepted" || accepted.accepted_by !== family.user.id) throw new Error("Family invitation acceptance did not persist.");

const cancelledId = await required(clinician.db.rpc("create_patient_invitation", {
  p_patient_id: priya.id,
  p_email: "phase71.cancelled@example.test",
  p_display_name: "Cancelled synthetic invitee",
  p_relationship_role: "clinician",
  p_expires_at: new Date(Date.now() + 3 * 86400000).toISOString(),
}), "clinician invitation creation");
await required(clinician.db.rpc("cancel_patient_invitation", { p_invitation_id: cancelledId, p_reason: "Synthetic cancellation verification" }), "invitation cancellation");
const cancelled = await required(clinician.db.from("patient_invitations").select("status,cancelled_at").eq("id", cancelledId).single(), "cancelled invitation state");
if (cancelled.status !== "cancelled" || !cancelled.cancelled_at) throw new Error("Invitation cancellation did not persist.");

let anika = (await required(family.db.from("patients").select("id,given_name,tracking_mode,is_synthetic").eq("given_name", "Anika"), "independent child lookup"))[0];
if (!anika) {
  const childId = await required(family.db.rpc("create_family_synthetic_patient", { p_given_name: "Anika", p_age: 7 }), "independent child creation");
  anika = await required(family.db.from("patients").select("id,given_name,tracking_mode,is_synthetic").eq("id", childId).single(), "independent child persistence");
}
if (!anika.is_synthetic || anika.tracking_mode !== "family_independent") throw new Error("Independent family record has incorrect data mode.");
const clinicianAnika = await required(clinician.db.from("patients").select("id").eq("id", anika.id), "independent child clinician isolation");
if (clinicianAnika.length) throw new Error("Independent family record leaked to an unrelated clinician.");

const closureId = await required(family.db.rpc("request_account_closure", { p_reason: "Synthetic Phase 7.1 lifecycle verification" }), "closure request");
const adminClosure = await required(admin.db.from("account_closure_requests").select("id,status,user_id").eq("id", closureId).single(), "administrator closure visibility");
if (adminClosure.status !== "pending" || adminClosure.user_id !== family.user.id) throw new Error("Closure request was not visible to the administrator.");
await required(family.db.rpc("cancel_account_closure_request", { p_request_id: closureId }), "closure request cancellation");
const closure = await required(family.db.from("account_closure_requests").select("status,resolved_at").eq("id", closureId).single(), "closure cancellation persistence");
if (closure.status !== "cancelled" || !closure.resolved_at) throw new Error("Closure request cancellation did not persist.");

const placeholder = (await required(family.db.from("policy_documents").select("id,status").eq("status", "draft_placeholder").limit(1), "policy placeholder"))[0];
const placeholderError = await mustFail(family.db.rpc("accept_policy_version", { p_policy_document_id: placeholder?.id ?? "00000000-0000-0000-0000-000000000000", p_context: {} }), "unapproved policy protection");
const unrelatedInvitations = await required(family.db.from("patient_invitations").select("id").eq("id", cancelledId), "invitation privacy");
if (unrelatedInvitations.length) throw new Error("Family account could read an invitation addressed to another email.");

const audits = await required(clinician.db.from("audit_events").select("action").eq("patient_id", priya.id).in("action", ["patient_invitation_created", "patient_invitation_accepted", "patient_invitation_cancelled"]), "invitation audit evidence");
for (const action of ["patient_invitation_created", "patient_invitation_accepted", "patient_invitation_cancelled"]) if (!audits.some((row) => row.action === action)) throw new Error(`Missing lifecycle audit action: ${action}`);
const accountCommunications = await required(admin.db.from("communication_events").select("workflow_type,status").in("workflow_type", ["patient_invitation", "account_closure"]), "lifecycle communication records");

console.log(JSON.stringify({
  patient: { priyaSynthetic: true, independentChild: anika.given_name, independentMode: anika.tracking_mode },
  profile: { persisted: true, clinicianStatus: clinicianProfile.status, professionalRegistrationVerified: false },
  invitations: { familyAccepted: accepted.status, clinicianCancelled: cancelled.status, unrelatedInvitationRowsForFamily: unrelatedInvitations.length },
  closure: { administratorObservedPending: true, finalStatus: closure.status },
  policy: { placeholderAcceptanceRejected: true, error: placeholderError },
  communications: { lifecycleRecords: accountCommunications.length, externalDeliveryAuthorised: false },
  security: { independentChildRowsForUnrelatedClinician: clinicianAnika.length, invitationPrivacyPassed: true },
  audit: { requiredActionsPresent: true },
}, null, 2));
