export type EmailAudience = "family" | "clinician" | "teacher" | "child" | "account";

export interface EmailLayoutOptions {
  content: string;
  preheader: string;
  audience: EmailAudience;
  optional: boolean;
  evaluation: boolean;
  includeSafety: boolean;
  assetOrigin: string;
}

const sans = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const serif = "Fraunces, Georgia, 'Times New Roman', serif";
const supportEmail = "support@threadline.com.au";

const safety: Record<EmailAudience, string> = {
  family: "Threadline isn't monitored continuously. If anyone is in immediate danger, call 000. For other concerns, contact your care team or GP.",
  teacher: "Threadline isn't monitored continuously. If a student is in immediate danger, call 000 and follow your school's procedures.",
  child: "If you're in danger right now, call 000. If something is worrying you, tell an adult you trust.",
  clinician: "Threadline is not an emergency or continuously monitored service.",
  account: "Threadline isn't monitored continuously. If anyone is in immediate danger, call 000.",
};

export function renderEmailDocument(options: EmailLayoutOptions): string {
  const audience = isAudience(options.audience) ? options.audience : "account";
  const origin = options.assetOrigin.replace(/\/$/, "");
  const preheader = escapeHtml(options.preheader);
  const preheaderPadding = "&#8199;&#847; ".repeat(40);
  const evaluationFooter = options.evaluation
    ? `<br><span style="color:#708079;">Private evaluation environment. Synthetic records only.</span>`
    : "";
  const preferenceText = options.optional ? " You can change reminder settings in Monitor under Settings." : "";
  const safetyBlock = options.includeSafety
    ? `<tr><td class="tl-pad" style="padding:0 32px 26px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="border-top:1px solid #d7e0dc;padding-top:16px;font-family:${sans};font-size:13px;line-height:1.5;color:#52635d;">${safety[audience]}</td></tr></table></td></tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="en-AU" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Threadline</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{-ms-interpolation-mode:bicubic;}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;}
@media only screen and (max-width:620px){.tl-card{width:100%!important;border-radius:0!important;}.tl-pad{padding-left:20px!important;padding-right:20px!important;}.tl-outer{padding:0!important;}}
</style>
</head>
<body style="margin:0;padding:0;background:#f5f7f6;word-spacing:normal;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${preheader}${preheaderPadding}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f5f7f6;"><tr><td class="tl-outer" align="center" style="padding:28px 12px;">
<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="tl-card" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #d7e0dc;border-radius:16px;">
<tr><td style="padding:0;border-radius:16px 16px 0 0;overflow:hidden;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;"><tr><td width="25%" height="4" style="height:4px;line-height:4px;font-size:0;background:#0b4636;">&nbsp;</td><td width="25%" height="4" style="height:4px;line-height:4px;font-size:0;background:#24966f;">&nbsp;</td><td width="25%" height="4" style="height:4px;line-height:4px;font-size:0;background:#285d72;">&nbsp;</td><td width="25%" height="4" style="height:4px;line-height:4px;font-size:0;background:#8a5b16;">&nbsp;</td></tr></table></td></tr>
<tr><td class="tl-pad" style="padding:28px 32px 8px;"><img src="${escapeHtml(origin)}/logo/threadline-email-logo.png" width="150" height="24" alt="Threadline" style="display:block;width:150px;height:auto;border:0;outline:none;text-decoration:none;font-family:${serif};font-size:22px;line-height:28px;color:#0b4636;"></td></tr>
<tr><td class="tl-pad" style="padding:0 32px 14px;">${options.content}</td></tr>
${safetyBlock}
</table>
<table role="presentation" class="tl-card" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;">
<tr><td style="padding:18px 24px 8px;font-family:${sans};font-size:12px;line-height:1.6;color:#52635d;text-align:center;">Please don't reply with health information.${preferenceText}<br>Need help? <a href="mailto:${supportEmail}" style="color:#52635d;text-decoration:underline;">${supportEmail}</a>${evaluationFooter}</td></tr>
<tr><td style="padding:4px 24px 28px;font-family:${sans};font-size:12px;line-height:1.6;color:#52635d;text-align:center;"><span style="font-family:${serif};font-style:italic;color:#0b4636;">Every child, understood.</span><br>Threadline &middot; Threadline Health Pty Ltd &middot; Melbourne, Australia</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

function isAudience(value: string): value is EmailAudience {
  return ["family", "clinician", "teacher", "child", "account"].includes(value);
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
