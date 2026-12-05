import { randomBytes } from "node:crypto";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const [command, emailArg, displayNameArg] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const credentialPath = process.env.MONITOR_REVIEWER_CREDENTIAL_PATH;
if (!url || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
if (!command || !["provision", "reset", "status"].includes(command)) throw new Error("Use provision, reset or status.");
if (!emailArg || !emailArg.includes("@")) throw new Error("A reviewer email is required.");

const email = emailArg.trim().toLowerCase();
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUser(targetEmail = email) {
  for (let page = 1; page <= 10; page += 1) {
    const response = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (response.error) throw response.error;
    const found = response.data.users.find((item) => item.email?.toLowerCase() === targetEmail);
    if (found) return found;
    if (response.data.users.length < 100) break;
  }
  return null;
}

async function persistCredential(account) {
  if (!credentialPath) throw new Error("MONITOR_REVIEWER_CREDENTIAL_PATH is required when a new account is created.");
  let document = { schema: "threadline.monitor.expert-reviewer-credentials/1.0", syntheticOnly: true, distributionStatus: "not_distributed", accounts: [] };
  try { document = JSON.parse(await readFile(credentialPath, "utf8")); } catch {}
  document.accounts = [...(document.accounts ?? []).filter((item) => item.email !== account.email), account];
  document.updatedAt = new Date().toISOString();
  await writeFile(credentialPath, `${JSON.stringify(document, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  await chmod(credentialPath, 0o600).catch(() => undefined);
}

let user = await findUser();
let created = false;
const [emailLocal, emailDomain] = email.split("@");
const familyEmail = `${emailLocal.replace(/\+.*$/, "")}+threadline-family@${emailDomain}`;
let familyUser = await findUser(familyEmail);
let familyCreated = false;
if (command === "provision" && !user) {
  if (!displayNameArg?.trim()) throw new Error("A display name is required for a new reviewer.");
  const administrator = await admin.from("profiles").select("id").eq("role", "admin").eq("status", "active").order("created_at").limit(1).maybeSingle();
  if (administrator.error || !administrator.data) throw administrator.error ?? new Error("An active synthetic administrator is required.");
  const authorisation = await admin.from("registration_authorisations").insert({
    email,
    account_role: "clinician",
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    authorised_by: administrator.data.id,
    reason: "Product-owner-controlled synthetic expert evaluation reviewer provisioning",
  });
  if (authorisation.error) throw authorisation.error;
  const password = `${randomBytes(24).toString("base64url")}!7a`;
  const response = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayNameArg.trim(), account_type: "clinician", synthetic_evaluation_reviewer: true },
  });
  if (response.error) throw response.error;
  user = response.data.user;
  created = true;
  await persistCredential({ email, password, displayName: displayNameArg.trim(), role: "clinician", syntheticOnly: true, createdAt: new Date().toISOString() });
}
if (!user) throw new Error("Reviewer account not found.");

if (command === "provision") {
  const profile = await admin.from("profiles").select("id,role,status,display_name").eq("id", user.id).maybeSingle();
  if (profile.error) throw profile.error;
  if (!profile.data) throw new Error("Reviewer profile was not created by the approved authentication trigger.");
  if (profile.data.role !== "clinician") throw new Error("Reviewer must have a clinician profile.");
  if (profile.data.status !== "approved") {
    const update = await admin.from("profiles").update({ status: "approved", status_reason: "Synthetic expert evaluation access only. This is not professional registration verification.", reviewed_at: new Date().toISOString() }).eq("id", user.id);
    if (update.error) throw update.error;
    const audit = await admin.from("audit_events").insert({ actor_id: null, action: "synthetic_expert_reviewer_approved", detail: { reviewer_id: user.id, professional_registration_verified: false, external_invitation_sent: false, synthetic_only: true } });
    if (audit.error) throw audit.error;
  }
  const provisioned = await admin.rpc("provision_expert_reviewer_workspace", { p_reviewer_id: user.id });
  if (provisioned.error) throw provisioned.error;
}

if (command === "reset") {
  const priorWorkspace = await admin.from("expert_reviewer_workspaces").select("writable_patient_id").eq("reviewer_id", user.id).eq("status", "active").maybeSingle();
  if (priorWorkspace.error) throw priorWorkspace.error;
  if (familyUser && priorWorkspace.data) {
    const revokeFamily = await admin.from("guardian_relationships").update({ status: "revoked", revoked_at: new Date().toISOString() }).eq("patient_id", priorWorkspace.data.writable_patient_id).eq("guardian_id", familyUser.id).eq("status", "active");
    if (revokeFamily.error) throw revokeFamily.error;
  }
  const reset = await admin.rpc("reset_expert_reviewer_workspace", { p_reviewer_id: user.id, p_reason: displayNameArg?.trim() || "Authorised synthetic expert workspace reset" });
  if (reset.error) throw reset.error;
}

const workspace = await admin.from("expert_reviewer_workspaces").select("id,practice_id,template_patient_id,writable_patient_id,status,provisioned_at,ended_at").eq("reviewer_id", user.id).order("provisioned_at", { ascending: false });
if (workspace.error) throw workspace.error;
const active = workspace.data.find((item) => item.status === "active") ?? null;
if (["provision", "reset"].includes(command) && active && !familyUser) {
  const familyDisplayName = `${user.user_metadata?.display_name || displayNameArg?.trim() || "Expert reviewer"} family view`;
  const administrator = await admin.from("profiles").select("id").eq("role", "admin").eq("status", "active").order("created_at").limit(1).maybeSingle();
  if (administrator.error || !administrator.data) throw administrator.error ?? new Error("An active synthetic administrator is required.");
  const authorisation = await admin.from("registration_authorisations").insert({
    email: familyEmail,
    account_role: "family",
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    authorised_by: administrator.data.id,
    reason: "Paired synthetic family account for an isolated expert evaluation workspace",
  });
  if (authorisation.error) throw authorisation.error;
  const familyPassword = `${randomBytes(24).toString("base64url")}!7a`;
  const familyResponse = await admin.auth.admin.createUser({
    email: familyEmail,
    password: familyPassword,
    email_confirm: true,
    user_metadata: { display_name: familyDisplayName, account_type: "family", synthetic_evaluation_reviewer: true, paired_clinician_id: user.id },
  });
  if (familyResponse.error) throw familyResponse.error;
  familyUser = familyResponse.data.user;
  familyCreated = true;
  await persistCredential({ email: familyEmail, password: familyPassword, displayName: familyDisplayName, role: "family", pairedClinicianEmail: email, syntheticOnly: true, createdAt: new Date().toISOString() });
}
if (["provision", "reset"].includes(command) && active && familyUser) {
  const familyProfile = await admin.from("profiles").select("id,role,status").eq("id", familyUser.id).maybeSingle();
  if (familyProfile.error || !familyProfile.data) throw familyProfile.error ?? new Error("Paired family profile was not created.");
  if (familyProfile.data.role !== "family") throw new Error("Paired reviewer account must have the family role.");
  if (familyProfile.data.status !== "active") {
    const familyApproval = await admin.from("profiles").update({ status: "active", status_reason: "Paired synthetic family evaluation access only." }).eq("id", familyUser.id);
    if (familyApproval.error) throw familyApproval.error;
  }
  const existingRelationship = await admin.from("guardian_relationships").select("id,status,authority").eq("patient_id", active.writable_patient_id).eq("guardian_id", familyUser.id).maybeSingle();
  if (existingRelationship.error) throw existingRelationship.error;
  const familyRelationshipChanged = !existingRelationship.data || existingRelationship.data.status !== "active" || existingRelationship.data.authority !== "guardian";
  if (familyRelationshipChanged) {
    const relationship = await admin.from("guardian_relationships").upsert({ patient_id: active.writable_patient_id, guardian_id: familyUser.id, authority: "guardian", status: "active", revoked_at: null }, { onConflict: "patient_id,guardian_id" });
    if (relationship.error) throw relationship.error;
    const audit = await admin.from("audit_events").insert({ actor_id: null, patient_id: active.writable_patient_id, action: "expert_reviewer_family_access_provisioned", detail: { reviewer_id: user.id, family_user_id: familyUser.id, workspace_id: active.id, synthetic_only: true, shared_reference_access: false, external_invitation_sent: false } });
    if (audit.error) throw audit.error;
  }
}
const references = active ? await admin.from("expert_reviewer_reference_patients").select("patient_id", { count: "exact", head: true }).eq("workspace_id", active.id) : { count: 0, error: null };
if (references.error) throw references.error;

console.log(JSON.stringify({
  schema: "threadline.monitor.expert-reviewer-provisioning-result/1.0",
  command,
  syntheticOnly: true,
  reviewer: { id: user.id, email, created },
  pairedFamily: familyUser ? { id: familyUser.id, email: familyEmail, created: familyCreated, writablePatientOnly: true } : null,
  activeWorkspace: active ? { id: active.id, practiceId: active.practice_id, writablePatientId: active.writable_patient_id, referencePatientCount: references.count } : null,
  workspaceHistoryCount: workspace.data.length,
  externalInvitationSent: false,
}, null, 2));
