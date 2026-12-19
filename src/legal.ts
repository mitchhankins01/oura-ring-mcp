/**
 * Terms of Service and Privacy Policy pages served by the HTTP transport.
 *
 * Oura requires public ToS and privacy-policy URLs when registering an OAuth
 * application. These are plain-language templates for a single-operator,
 * self-hosted deployment. They are NOT legal advice: review and adapt them
 * before relying on them.
 *
 * Configure with environment variables:
 *   LEGAL_OPERATOR_NAME  Who runs this server (person or company)
 *   LEGAL_CONTACT_EMAIL  Contact address for privacy questions / deletion
 */

export interface LegalOptions {
  operatorName: string;
  contactEmail: string;
  serviceUrl: string;
}

const LAST_UPDATED = "December 19, 2026";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getLegalOptions(serviceUrl: string): LegalOptions {
  return {
    operatorName: process.env.LEGAL_OPERATOR_NAME || "the operator of this server",
    contactEmail: process.env.LEGAL_CONTACT_EMAIL || "",
    serviceUrl,
  };
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { font: 16px/1.6 system-ui, sans-serif; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; color: #222; }
  h1 { font-size: 1.6rem; } h2 { font-size: 1.15rem; margin-top: 2rem; }
  .meta { color: #666; font-size: .9rem; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p class="meta">Last updated: ${LAST_UPDATED}</p>
${body}
</body>
</html>`;
}

function contactLine(o: LegalOptions): string {
  return o.contactEmail
    ? `<a href="mailto:${escapeHtml(o.contactEmail)}">${escapeHtml(o.contactEmail)}</a>`
    : "the operator (contact details were not configured for this deployment)";
}

export function renderPrivacyPolicy(o: LegalOptions): string {
  const op = escapeHtml(o.operatorName);
  return page(
    "Privacy Policy",
    `
<p>This service (${escapeHtml(o.serviceUrl)}) is a personal, self-hosted connector that lets an AI
assistant (such as Claude) read Oura Ring data on behalf of its user. It is run by ${op}.</p>

<h2>What we access</h2>
<p>When you authorize this service through Oura, it can request the Oura data categories you
approve on Oura's consent screen: personal info, daily sleep/readiness/activity summaries, heart
rate, workouts, sessions, tags, SpO2, stress, heart health and ring configuration. You can
deselect categories on Oura's consent screen.</p>

<h2>How data is used</h2>
<p>Oura data is fetched from Oura's API only when your AI assistant makes a request, and is
returned to that assistant so it can answer your questions. It is not used for advertising,
profiling, analytics, or model training by this service, and it is not sold or shared with
third parties by this service. Once data reaches your AI assistant, that provider's own terms and
privacy policy apply.</p>

<h2>What is stored</h2>
<p>This service does not store your health data. It stores only what is needed to keep the
connection working: your Oura OAuth access and refresh tokens, and the connector's own session
tokens (stored as one-way hashes) and registered client records. These are kept on the server's
private storage volume. Server logs may record request paths and errors, but not health data.</p>

<h2>Retention and deletion</h2>
<p>Stored tokens are kept until you disconnect. You can revoke access at any time in your Oura
account settings (Connected apps), and by removing the connector in your AI assistant. To have
stored tokens deleted from this server, contact ${contactLine(o)}.</p>

<h2>Security</h2>
<p>Traffic is encrypted in transit (HTTPS). Token files are written with owner-only permissions.
No system is perfectly secure; if you believe your access has been compromised, revoke it in Oura
and contact the operator.</p>

<h2>Contact</h2>
<p>Questions or requests: ${contactLine(o)}.</p>
`
  );
}

export function renderTermsOfService(o: LegalOptions): string {
  const op = escapeHtml(o.operatorName);
  return page(
    "Terms of Service",
    `
<p>These terms govern your use of this service (${escapeHtml(o.serviceUrl)}), a personal,
self-hosted connector between your Oura account and an AI assistant, operated by ${op}.
By authorizing the service, you agree to them.</p>

<h2>The service</h2>
<p>The service reads data from your Oura account, with your permission, and presents it to your AI
assistant. It is provided for personal, non-commercial use and may change or be discontinued at
any time.</p>

<h2>Not medical advice</h2>
<p>Output from the service and from your AI assistant is informational only. It is not medical
advice, diagnosis or treatment. Consult a qualified professional for health decisions.</p>

<h2>Your responsibilities</h2>
<p>You must have the right to access the Oura account you connect, and you must comply with the
Oura Terms of Use and the Oura API Agreement. You can revoke access at any time in your Oura
account settings.</p>

<h2>No warranty; limitation of liability</h2>
<p>The service is provided "as is" without warranties of any kind. To the fullest extent permitted
by law, the operator is not liable for any damages arising from your use of the service, including
inaccurate or unavailable data.</p>

<h2>Privacy</h2>
<p>See the <a href="/privacy">Privacy Policy</a> for how data is handled.</p>

<h2>Changes and contact</h2>
<p>These terms may be updated; continued use means acceptance. Contact: ${contactLine(o)}.</p>
`
  );
}
