import { env } from "../config/env.js";
import { emailConfigured, sendEmail } from "./emailService.js";

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function firstName(application) {
  return application.personalDetails?.firstName || "there";
}

function logoUrl() {
  if (env.emailLogoUrl) return env.emailLogoUrl;
  return `${env.clientAdminUrl.replace(/\/$/, "")}/assets/Logo1.png`;
}

function emailShell(content) {
  return `<!doctype html>
<html><body style="margin:0;background:#F7F9FC;font-family:Arial,Helvetica,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F7F9FC;padding:8px;"><tr><td align="center">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:8px;overflow:hidden;">
      <tr><td style="padding:10px 14px;border-bottom:1px solid #E5E7EB;">
        <table role="presentation" cellspacing="0" cellpadding="0"><tr>
          <td width="48" valign="middle"><img src="${escapeHtml(logoUrl())}" width="38" alt="BYBS" style="display:block;height:auto;border:0;" /></td>
          <td style="padding-left:10px;color:#10233F;font-size:14px;font-weight:700;line-height:1.5;">Build Your Best Self<br /><span style="color:#B76E79;">Inspire, Heal, Evolve</span><br /><span style="color:#6B7280;font-size:11px;">Learning Management System</span></td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:18px;">${content}</td></tr>
      <tr><td style="padding:10px 18px;border-top:1px solid #E5E7EB;color:#6B7280;font-size:12px;line-height:1.6;">Build Your Best Self · Inspire, Heal, Evolve</td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

function button(url, label) {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;background:#00337C;color:#FFFFFF;text-decoration:none;border-radius:6px;padding:11px 16px;font-size:14px;font-weight:700;">${escapeHtml(label)}</a>`;
}

function buildResumeEmail({ application, cycle, resumeUrl }) {
  const content = `<h1 style="margin:0 0 10px;color:#10233F;font-size:22px;line-height:1.35;">Hi ${escapeHtml(firstName(application))}, continue your BYBS application</h1>
    <p style="margin:0 0 12px;color:#374151;font-size:14px;line-height:1.7;">Verify your email and securely return to your application for <strong>${escapeHtml(cycle.name)}</strong> (${escapeHtml(cycle.cohort?.title || "BYBS Fellowship")}). This link expires in 7 days and can only be used once.</p>
    ${button(resumeUrl, "Verify email and continue")}
    <p style="margin:14px 0 0;color:#6B7280;font-size:12px;line-height:1.6;">If you did not start this application, you can ignore this message.</p>`;
  return emailShell(content);
}

function buildConfirmationEmail({ application, cycle }) {
  const content = `<h1 style="margin:0 0 10px;color:#10233F;font-size:22px;line-height:1.35;">Application received, ${escapeHtml(firstName(application))}</h1>
    <p style="margin:0 0 12px;color:#374151;font-size:14px;line-height:1.7;">Your application for <strong>${escapeHtml(cycle.name)}</strong> (${escapeHtml(cycle.cohort?.title || "BYBS Fellowship")}) has been submitted.</p>
    <p style="margin:0 0 5px;color:#6B7280;font-size:12px;text-transform:uppercase;">Application reference</p>
    <p style="margin:0;color:#00337C;font-size:16px;font-weight:700;">${escapeHtml(application.applicationReference)}</p>
    <p style="margin:14px 0 0;color:#374151;font-size:14px;line-height:1.7;">The BYBS team will review your application and contact you about next steps. Submission does not mean admission or acceptance.</p>`;
  return emailShell(content);
}

async function deliver({ to, subject, html }) {
  if (!emailConfigured()) return { status: "notConfigured" };
  try {
    await sendEmail({ to, subject, html });
    return { status: "sent" };
  } catch {
    return { status: "failed" };
  }
}

export function sendApplicationResumeEmail({ application, cycle, resumeUrl }) {
  return deliver({
    to: application.personalDetails.email,
    subject: "Verify your email and continue your BYBS Fellowship application",
    html: buildResumeEmail({ application, cycle, resumeUrl })
  });
}

export function sendApplicationConfirmationEmail({ application, cycle }) {
  return deliver({
    to: application.personalDetails.email,
    subject: "BYBS Fellowship application received",
    html: buildConfirmationEmail({ application, cycle })
  });
}
