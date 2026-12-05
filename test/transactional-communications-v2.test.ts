import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { formatCommunicationDate, isGsm7, renderCommunicationTemplate } from "../src/domain/communications";
import type { CommunicationTemplate } from "../src/domain/model";
import { validateDispatch } from "../worker/communications";

const referenceRoot = resolve(process.cwd(), "docs/reference/transactional-communications/v1.1");
const templatesRoot = `${referenceRoot}/templates`;

interface TemplateMeta {
  template_key: string;
  proposed_version: number;
  audience: "family" | "clinician" | "teacher" | "child" | "account";
  mandatory: boolean;
  subject: string;
  preview_text: string;
}

describe("transactional communications v3", () => {
  it("renders and validates all 20 application email templates", () => {
    const directories = readdirSync(templatesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    expect(directories).toHaveLength(20);
    for (const directory of directories) {
      const folder = `${templatesRoot}/${directory.name}`;
      const meta = JSON.parse(readFileSync(`${folder}/meta.json`, "utf8")) as TemplateMeta;
      const template: CommunicationTemplate = {
        id: `template-${meta.template_key}`,
        key: meta.template_key,
        channel: "email",
        version: meta.proposed_version,
        displayName: meta.template_key,
        purpose: "Controlled transactional communication",
        subjectTemplate: meta.subject,
        bodyTemplate: readFileSync(`${folder}/body.txt`, "utf8"),
        htmlTemplate: readFileSync(`${folder}/body.html`, "utf8"),
        mandatory: meta.mandatory,
        active: true,
        contentPolicy: { preheader: meta.preview_text, audience: meta.audience, clinical_content: false },
      };
      const rendered = renderCommunicationTemplate(template, {
        display_name: "Alex",
        due_date: "2026-12-15",
        review_date: "2026-12-22",
        action_url: `https://monitor.threadline.com.au/?invite=${"a".repeat(64)}`,
      });
      expect(rendered.html, meta.template_key).toContain("Private evaluation environment. Synthetic records only.");
      expect(rendered.html, meta.template_key).not.toContain("background:#fbefd9");
      expect(rendered.html, meta.template_key).toContain('alt="Threadline"');
      expect(rendered.html.match(/<img\b/gi), meta.template_key).toHaveLength(1);
      expect(rendered.html, meta.template_key).toContain("/logo/threadline-email-logo.png");
      expect(rendered.html, meta.template_key).not.toMatch(/<script|@import|<link\b/i);
      expect(`${rendered.subject}${rendered.text}${rendered.html}`, meta.template_key).not.toContain("{{");
      expect(validateDispatch({
        idempotencyKey: `template:${meta.template_key}:v3`,
        templateKey: meta.template_key,
        channel: "email",
        recipient: "reviewer@example.com",
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      }, { SMTP2GO_EMAIL_FROM: "support@threadline.com.au" }, false), meta.template_key).toBeNull();
    }
  });

  it("keeps all eight SMS templates within one GSM-7 unit after full substitution", () => {
    const inventory = JSON.parse(readFileSync(`${referenceRoot}/registers/inventory.json`, "utf8")) as { sms: Array<{ template_key: string; proposed_text: string }> };
    expect(inventory.sms).toHaveLength(8);
    for (const template of inventory.sms) {
      const text = template.proposed_text
        .replaceAll("{{due_date}}", "Wed 30 Sep")
        .replaceAll("{{review_date}}", "Wed 30 Sep")
        .replaceAll("{{action_url}}", `https://monitor.threadline.com.au/?invite=${"a".repeat(64)}`);
      expect(text.length, template.template_key).toBeLessThanOrEqual(160);
      expect(isGsm7(text), template.template_key).toBe(true);
      expect(validateDispatch({
        idempotencyKey: `template:${template.template_key}:v3:sms`,
        templateKey: template.template_key,
        channel: "sms",
        recipient: "+61400000000",
        text,
      }, {}, false), template.template_key).toBeNull();
    }
  });

  it("formats communication dates in readable Australian forms", () => {
    expect(formatCommunicationDate("2026-12-15", "email")).toBe("Tuesday 15 December");
    expect(formatCommunicationDate("2026-12-15", "sms")).toBe("Tue, 15 Dec");
  });

  it("keeps secure questionnaire tokens out of SMS copy", () => {
    const inventory = JSON.parse(readFileSync(`${referenceRoot}/registers/inventory.json`, "utf8")) as { sms: Array<{ template_key: string; proposed_text: string }> };
    for (const template of inventory.sms) expect(template.proposed_text, template.template_key).not.toContain("{{action_url}}");
  });

  it("keeps external invitation delivery consented, synthetic-only and credential-minimised", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20261128002000_controlled_transactional_delivery.sql"), "utf8");
    expect(migration).toContain("recipient delivery consent confirmation is required");
    expect(migration).toContain("teacher delivery consent confirmation is required");
    expect(migration).toContain("external invitations are restricted to synthetic evaluation records");
    expect(migration).toContain("explicit_scoped_invitation_required");
    expect(migration).toContain("child_participation_not_enabled");
    expect(migration).toContain("private.redact_invitation_credential");
    expect(migration).toContain("to_jsonb('[redacted]'::text)");
    expect(migration).not.toContain("production_delivery_enabled=true");
  });

  it("keeps hosted Auth templates branded, private and security-preserving", () => {
    for (const name of ["confirmation", "recovery"]) {
      const html = readFileSync(resolve(process.cwd(), `supabase/templates/${name}.html`), "utf8");
      const text = readFileSync(resolve(process.cwd(), `supabase/templates/${name}.txt`), "utf8");
      expect(html, name).toContain("Private evaluation environment. Synthetic records only.");
      expect(html, name).not.toContain("background:#fbefd9");
      expect(html, name).toContain("{{ .ConfirmationURL }}");
      expect(html, name).toContain("{{ .SiteURL }}/logo/threadline-email-logo.png");
      expect(html.match(/<img\b/gi), name).toHaveLength(1);
      expect(html, name).not.toMatch(/<script|@import|<link\b/i);
      expect(text, name).toContain("Private evaluation environment. Synthetic records only.");
      expect(text, name).toContain("{{ .ConfirmationURL }}");
      const productionHtml = readFileSync(resolve(process.cwd(), `supabase/templates/${name}.production.html`), "utf8");
      expect(productionHtml, name).not.toContain("Private evaluation environment");
    }
    const config = readFileSync(resolve(process.cwd(), "supabase/config.toml"), "utf8");
    expect(config).toContain('site_url = "https://monitor.threadline.com.au"');
    expect(config).toContain("enable_confirmations = true");
    expect(config).toContain('max_frequency = "1m0s"');
    expect(config).toContain("otp_length = 8");
    expect(config).toContain("enroll_enabled = true");
    expect(config).toContain("verify_enabled = true");
  });

  it("uses the approved account security wording and limits safety copy to relevant templates", () => {
    const account = readFileSync(`${templatesRoot}/account_security_notice/body.txt`, "utf8");
    expect(account).toContain("Your account has been updated");
    expect(account).toContain("A change has been made to your Threadline account.");
    expect(account).toContain("sign in directly at monitor.threadline.com.au");
    expect(account).toContain("The Threadline team");

    const inventory = JSON.parse(readFileSync(`${referenceRoot}/registers/inventory.json`, "utf8")) as { rows: Array<{ template_key: string; safety_message: boolean }> };
    const safetyKeys = inventory.rows.filter((row) => row.safety_message).map((row) => row.template_key).sort();
    expect(safetyKeys).toEqual([
      "child_participation_invitation",
      "measurement_reminder_overdue",
      "measurement_reminder_upcoming",
      "measurement_request",
      "teacher_questionnaire_invitation",
    ]);
  });
});
