import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const sourceInventory = JSON.parse(readFileSync(resolve(root, "docs/reference/transactional-communications/v1.0/registers/inventory.json"), "utf8"));
const sourceByKey = new Map(sourceInventory.rows.map((row) => [row.template_key, row]));

const emails = [
  { key: "clinician_registration", audience: "clinician", subject: "Your Threadline account has been created", preheader: "We will let you know when your access has been reviewed.", heading: "Your account has been created", hello: true, lines: ["Thanks for registering with Threadline.", "An administrator will review your access and email you with the outcome.", "Approval gives access to this evaluation environment. It does not verify professional registration."] },
  { key: "clinician_access_request", audience: "clinician", subject: "We have received your access request", preheader: "An administrator will review your request.", heading: "Access request received", lines: ["We have received your request for access to Monitor.", "An administrator will review it and email you with the outcome."] },
  { key: "clinician_account_approved", audience: "clinician", subject: "Your Threadline access is ready", preheader: "You can now sign in to Monitor.", heading: "Your access is ready", hello: true, lines: ["Your access to Monitor has been approved.", "Approval gives access to this evaluation environment. It does not verify professional registration."], cta: "Open Monitor" },
  { key: "clinician_account_rejected", audience: "clinician", subject: "An update on your access request", preheader: "Please contact us if you think this is a mistake.", heading: "Your access request", hello: true, lines: ["Your request for access to Monitor was not approved.", "If you think this is a mistake, please contact us at support@threadline.com.au."] },
  { key: "clinician_account_suspended", audience: "clinician", subject: "Your Threadline access has been paused", preheader: "Please contact us if you need help.", heading: "Your access has been paused", hello: true, lines: ["Your access to Monitor has been suspended, so you cannot sign in at the moment.", "If you were not expecting this, please contact us at support@threadline.com.au."] },
  { key: "care_team_invitation", audience: "clinician", subject: "You have been invited to a care team", preheader: "Sign in with this email address to review the invitation.", heading: "You have been invited to a care team", lines: ["A lead clinician has invited you to join a child's care team in Monitor.", "Sign in with this email address to accept or decline."], cta: "Review invitation", note: "This secure link is for this email address and will expire. Please do not forward it." },
  { key: "clinical_report_available", audience: "clinician", subject: "A report is ready in Monitor", preheader: "Sign in to view the approved report.", heading: "A report is ready", lines: ["An approved report is now available in Monitor.", "For privacy, the report is not attached to this email."], cta: "View report" },
  { key: "family_registration", audience: "family", subject: "Welcome to Threadline", preheader: "Your account is ready.", heading: "Welcome to Threadline", hello: true, lines: ["Your account is ready.", "Use Monitor to complete questionnaires, record day-to-day observations and view information shared by your care team."], cta: "Open Monitor" },
  { key: "family_invitation", audience: "family", subject: "Your care team has invited you to Threadline", preheader: "Accept your secure invitation.", heading: "You have been invited", lines: ["Your child's care team has invited you to Threadline.", "Accept the invitation to complete questionnaires and view information shared with you."], cta: "Accept invitation", note: "This secure link is for this email address and will expire. This email does not include your child's name or health information." },
  { key: "measurement_request", audience: "family", subject: "A questionnaire is ready for you", preheader: "Please complete it by {{due_date}}.", heading: "A questionnaire is ready", lines: ["Your care team has asked you to complete a questionnaire.", "Please complete it by {{due_date}}. You can save your progress and return later."], cta: "Start questionnaire", safety: true },
  { key: "measurement_reminder_upcoming", audience: "family", subject: "Reminder: your questionnaire is due {{due_date}}", preheader: "Your questionnaire is still waiting for you.", heading: "Your questionnaire is due soon", lines: ["A quick reminder that your questionnaire is due on {{due_date}}.", "If you have already started, you can continue where you left off."], cta: "Open questionnaire", safety: true },
  { key: "measurement_reminder_overdue", audience: "family", subject: "Your questionnaire is still waiting", preheader: "You can still complete it.", heading: "Your questionnaire is still waiting", lines: ["Your questionnaire has passed its due date, but you can still complete it.", "If it is no longer needed, please let your care team know."], cta: "Open questionnaire", safety: true },
  { key: "clinical_review_reminder", audience: "family", subject: "Your child's review is on {{review_date}}", preheader: "Check Monitor for anything to complete beforehand.", heading: "Your child's review is coming up", lines: ["Your child's review is scheduled for {{review_date}}.", "Anything to complete before the appointment is waiting in Monitor."], cta: "Open Monitor" },
  { key: "family_summary_available", audience: "family", subject: "Your review summary is ready", preheader: "Your clinician has shared a review summary.", heading: "Your review summary is ready", lines: ["Your clinician has shared a review summary with you.", "For privacy, the summary is not attached to this email."], cta: "Read summary" },
  { key: "teacher_questionnaire_invitation", audience: "teacher", subject: "A short questionnaire about a student", preheader: "Use the secure link to share your observations.", heading: "Your observations are requested", lines: ["A student's family or care team has asked you to complete a short questionnaire.", "Please complete it by {{due_date}}. You do not need a Threadline account."], cta: "Open questionnaire", note: "This one-time link is for this questionnaire and will expire. Please do not forward it or reply with student information.", safety: true },
  { key: "child_participation_invitation", audience: "child", subject: "We would like to hear from you", preheader: "A few questions about how things are going.", heading: "We would like to hear from you", lines: ["Your care team would like to know how things are going for you. There are no right or wrong answers.", "Use the secure link your care team gave you. A parent or another adult can help if you would like."], safety: true },
  { key: "password_recovery", audience: "account", subject: "Reset your Threadline password", preheader: "Use the secure link to choose a new password.", heading: "Reset your password", lines: ["We received a request to reset your Threadline password."], cta: "Choose a new password", note: "This secure link can be used once and will expire. If you did not request this, you can ignore this email." },
  { key: "email_verification", audience: "account", subject: "Confirm your email address", preheader: "One quick step to finish setting up your account.", heading: "Confirm your email address", lines: ["Please confirm your email address to finish setting up your Threadline account."], cta: "Confirm email", note: "This secure link can be used once and will expire. If you did not create an account, you can ignore this email." },
  { key: "account_security_notice", audience: "account", subject: "Your account has been updated", preheader: "Review this change by signing in directly.", heading: "Your account has been updated", lines: ["A change has been made to your Threadline account.", "To review this change, sign in directly at monitor.threadline.com.au.", "If you don't recognise this change, please contact us at support@threadline.com.au."] },
  { key: "account_closure_requested", audience: "account", subject: "We have received your account closure request", preheader: "Your access stays the same while we review the request.", heading: "Account closure requested", lines: ["We have received a request to close your Threadline account.", "Your access stays the same while we review it. We will email you with the outcome.", "If you did not make this request, please contact us at support@threadline.com.au."] },
];

const sms = [
  { key: "family_invitation", text: "Threadline: Your care team has invited you. Check your email for the secure link. Do not reply with health information." },
  { key: "teacher_questionnaire_invitation", text: "Threadline: A student questionnaire is ready. Use the secure link sent to you. Do not reply with student information." },
  { key: "measurement_request", text: "Threadline: A questionnaire is ready, due {{due_date}}. Sign in at monitor.threadline.com.au to begin. Do not reply." },
  { key: "measurement_reminder_upcoming", text: "Threadline reminder: Your questionnaire is due {{due_date}}. Sign in at monitor.threadline.com.au to continue." },
  { key: "measurement_reminder_overdue", text: "Threadline reminder: Your questionnaire is still waiting. Sign in at monitor.threadline.com.au or contact your care team." },
  { key: "clinical_review_reminder", text: "Threadline: Your child's review is on {{review_date}}. Check monitor.threadline.com.au for anything to complete beforehand." },
  { key: "family_summary_available", text: "Threadline: Your clinician has shared a review summary. Sign in at monitor.threadline.com.au to read it." },
  { key: "account_security_notice", text: "Threadline: Your account has been updated. Sign in directly at monitor.threadline.com.au. Contact support if it was not you." },
];

const sans = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const serif = "Fraunces, Georgia, 'Times New Roman', serif";
const esc = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const paragraph = (value) => `<p style="margin:0 0 14px;font-family:${sans};font-size:16px;line-height:1.6;color:#1f2937;">${linkSupport(esc(value))}</p>`;
const linkSupport = (value) => value.replaceAll("support@threadline.com.au", '<a href="mailto:support@threadline.com.au" style="color:#108560;">support@threadline.com.au</a>');
const button = (label) => `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 8px;"><tr><td align="center" bgcolor="#108560" style="border-radius:12px;background:#108560;"><a href="{{action_url}}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${sans};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;">${label}</a></td></tr></table><p style="margin:0 0 18px;font-family:${sans};font-size:13px;line-height:1.5;color:#52635d;">If the button does not work, copy this link into your browser:<br><a href="{{action_url}}" style="color:#108560;word-break:break-all;">{{action_url}}</a></p>`;
const note = (value) => `<p style="margin:0 0 14px;font-family:${sans};font-size:14px;line-height:1.55;color:#52635d;">${linkSupport(esc(value))}</p>`;
const signoffHtml = `<p style="margin:22px 0 14px;font-family:${sans};font-size:16px;line-height:1.6;color:#1f2937;">The Threadline team</p>`;

function emailBody(entry) {
  const lines = [];
  if (entry.hello) lines.push("Hello {{display_name}},");
  lines.push(...entry.lines);
  if (entry.cta) lines.push(`${entry.cta}: {{action_url}}`);
  if (entry.note) lines.push(entry.note);
  lines.push("The Threadline team");
  return `${entry.heading}\n\n${lines.join("\n\n")}\n`;
}

function emailHtml(entry) {
  return `<h1 style="margin:16px 0 16px;font-family:${serif};font-weight:400;font-size:26px;line-height:1.25;color:#0b4636;">${esc(entry.heading)}</h1>\n${entry.hello ? paragraph("Hello {{display_name}},") : ""}\n${entry.lines.map(paragraph).join("\n")}\n${entry.cta ? button(entry.cta) : ""}\n${entry.note ? note(entry.note) : ""}\n${signoffHtml}`;
}

function sqlLiteral(value) {
  if (value.includes("$tl$")) throw new Error("Unexpected SQL delimiter");
  return `$tl$${value}$tl$`;
}

const sql = [
  "-- Simplified Threadline transactional copy and configurable evaluation presentation.",
  "-- Versions 1 and 2 remain immutable. The queue selects the highest active version.",
  "",
  "begin;",
  "",
];

for (const entry of emails) {
  const policy = { clinical_content: false, single_action: Boolean(entry.cta), preheader: entry.preheader, audience: entry.audience, design_system: "threadline-email-v1", safety_message: Boolean(entry.safety), editorial_style: "threadline-v3" };
  sql.push(`insert into public.communication_templates(template_key,channel,version,display_name,purpose,subject_template,body_template,html_template,mandatory,content_policy)\nselect template_key,'email',3,display_name,purpose,${sqlLiteral(entry.subject)},${sqlLiteral(emailBody(entry))},${sqlLiteral(emailHtml(entry))},mandatory,${sqlLiteral(JSON.stringify(policy))}::jsonb\nfrom public.communication_templates where template_key='${entry.key}' and channel='email' and version=2\non conflict (template_key,channel,version) do nothing;\n`);
}
for (const entry of sms) {
  sql.push(`insert into public.communication_templates(template_key,channel,version,display_name,purpose,subject_template,body_template,html_template,mandatory,content_policy)\nselect template_key,'sms',3,display_name,purpose,'',${sqlLiteral(entry.text)},'',mandatory,'{"clinical_content":false,"max_units":1,"editorial_style":"threadline-v3"}'::jsonb\nfrom public.communication_templates where template_key='${entry.key}' and channel='sms' and version=2\non conflict (template_key,channel,version) do nothing;\n`);
}
sql.push("commit;", "");
const migration = resolve(root, "supabase/migrations/20261128002100_simplified_transactional_copy.sql");
writeFileSync(migration, sql.join("\n"));

const referenceRoot = resolve(root, "docs/reference/transactional-communications/v1.1");
rmSync(referenceRoot, { recursive: true, force: true });
mkdirSync(resolve(referenceRoot, "registers"), { recursive: true });
const inventory = {
  version: "1.1",
  editorial_principles: ["Threadline-first brand language", "Short, warm and professional copy", "Safety wording only where required", "Configurable evaluation footer"],
  rows: emails.map((entry) => ({ ...sourceByKey.get(entry.key), proposed_version: 3, subject: entry.subject, preview_text: entry.preheader, safety_message: Boolean(entry.safety) })),
  sms: sms.map((entry) => ({ template_key: entry.key, channel: "sms", proposed_version: 3, proposed_text: entry.text })),
};
writeFileSync(resolve(referenceRoot, "registers/inventory.json"), `${JSON.stringify(inventory, null, 2)}\n`);

for (const entry of emails) {
  const folder = resolve(referenceRoot, "templates", entry.key);
  mkdirSync(folder, { recursive: true });
  const source = sourceByKey.get(entry.key);
  writeFileSync(resolve(folder, "meta.json"), `${JSON.stringify({ template_key: entry.key, proposed_version: 3, audience: entry.audience, mandatory: source.mandatory, subject: entry.subject, preview_text: entry.preheader, safety_message: Boolean(entry.safety) }, null, 2)}\n`);
  writeFileSync(resolve(folder, "body.txt"), emailBody(entry));
  writeFileSync(resolve(folder, "body.html"), `${emailHtml(entry)}\n`);
}

const gallerySections = emails.map((entry) => `<section><h2>${esc(entry.heading)}</h2><p><code>${entry.key}</code> · ${esc(entry.subject)}</p><div class="preview">${emailHtml(entry)}</div></section>`).join("\n");
writeFileSync(resolve(referenceRoot, "gallery.html"), `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><title>Threadline transactional communications v1.1</title><style>body{font-family:${sans};max-width:900px;margin:40px auto;padding:0 20px;color:#1f2937}h1,h2{font-family:${serif};color:#0b4636}section{border-top:1px solid #d7e0dc;padding:28px 0}.preview{border:1px solid #d7e0dc;border-radius:16px;padding:24px;max-width:600px}</style></head><body><h1>Threadline transactional communications v1.1</h1><p>Approved simplified copy reference. Evaluation status is supplied by the shared, configurable email footer.</p>${gallerySections}</body></html>\n`);
writeFileSync(resolve(referenceRoot, "README.md"), `# Threadline transactional communications v1.1\n\nThis controlled reference records the simplified version 3 copy for all 20 application email templates and eight SMS templates. It supersedes v1.0 for implementation while preserving the original handover unchanged.\n\nThe shared layout adds a discreet evaluation footer only when evaluation mode is enabled. Safety wording is added only when a template has \`safety_message: true\`.\n`);

function authHtml({ title, preheader, message, buttonLabel, ignored, evaluation }) {
  const evaluationLine = evaluation ? '<br><span style="color:#708079;">Private evaluation environment. Synthetic records only.</span>' : "";
  return `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>Threadline</title></head>
<body style="margin:0;padding:0;background:#f5f7f6;word-spacing:normal;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${preheader}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f5f7f6;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #d7e0dc;border-radius:16px;">
<tr><td style="padding:0;border-radius:16px 16px 0 0;overflow:hidden;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td width="25%" height="4" style="background:#0b4636;font-size:0;">&nbsp;</td><td width="25%" height="4" style="background:#24966f;font-size:0;">&nbsp;</td><td width="25%" height="4" style="background:#285d72;font-size:0;">&nbsp;</td><td width="25%" height="4" style="background:#8a5b16;font-size:0;">&nbsp;</td></tr></table></td></tr>
<tr><td style="padding:28px 32px 8px;"><img src="{{ .SiteURL }}/logo/threadline-email-logo.png" width="150" height="24" alt="Threadline" style="display:block;width:150px;height:auto;border:0;"></td></tr>
<tr><td style="padding:0 32px 28px;"><h1 style="margin:16px 0;font-family:${serif};font-weight:400;font-size:26px;line-height:1.25;color:#0b4636;">${title}</h1><p style="margin:0 0 14px;font-family:${sans};font-size:16px;line-height:1.6;color:#1f2937;">${message}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 8px;"><tr><td bgcolor="#108560" style="border-radius:12px;"><a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${sans};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;">${buttonLabel}</a></td></tr></table>
<p style="margin:0 0 14px;font-family:${sans};font-size:13px;line-height:1.5;color:#52635d;">If the button does not work, copy this link into your browser:<br><a href="{{ .ConfirmationURL }}" style="color:#108560;word-break:break-all;">{{ .ConfirmationURL }}</a></p>
<p style="margin:0 0 14px;font-family:${sans};font-size:14px;line-height:1.55;color:#52635d;">This secure link can be used once and will expire. ${authEscape(ignored)}</p><p style="margin:22px 0 0;font-family:${sans};font-size:16px;line-height:1.6;color:#1f2937;">The Threadline team</p></td></tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;"><tr><td style="padding:18px 24px 8px;font-family:${sans};font-size:12px;line-height:1.6;color:#52635d;text-align:center;">Please don't reply with health information.<br>Need help? <a href="mailto:support@threadline.com.au" style="color:#52635d;">support@threadline.com.au</a>${evaluationLine}</td></tr><tr><td style="padding:4px 24px 28px;font-family:${sans};font-size:12px;line-height:1.6;color:#52635d;text-align:center;">Threadline · Threadline Health Pty Ltd · Melbourne, Australia</td></tr></table>
</td></tr></table></body></html>\n`;
}

function authEscape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const authTemplates = [
  { name: "confirmation", title: "Confirm your email address", preheader: "One quick step to finish setting up your account.", message: "Please confirm your email address to finish setting up your Threadline account.", buttonLabel: "Confirm email", ignored: "If you did not create an account, you can ignore this email." },
  { name: "recovery", title: "Reset your password", preheader: "Use the secure link to choose a new password.", message: "We received a request to reset your Threadline password.", buttonLabel: "Choose a new password", ignored: "If you did not request this, you can ignore this email. Your password will not change." },
];
for (const auth of authTemplates) {
  const text = `${auth.title}\n\n${auth.message}\n\n${auth.buttonLabel}: {{ .ConfirmationURL }}\n\nThis secure link can be used once and will expire.\n\n${auth.ignored}\n\nThe Threadline team\n\nNeed help? support@threadline.com.au\n\nPrivate evaluation environment. Synthetic records only.\n`;
  const productionText = text.replace("\n\nPrivate evaluation environment. Synthetic records only.\n", "\n");
  writeFileSync(resolve(root, `supabase/templates/${auth.name}.html`), authHtml({ ...auth, evaluation: true }));
  writeFileSync(resolve(root, `supabase/templates/${auth.name}.txt`), text);
  writeFileSync(resolve(root, `supabase/templates/${auth.name}.production.html`), authHtml({ ...auth, evaluation: false }));
  writeFileSync(resolve(root, `supabase/templates/${auth.name}.production.txt`), productionText);
}

console.log(`Generated ${emails.length} email templates and ${sms.length} SMS templates.`);
