// Suggests what to put in "อีเมลติดต่อ" so Gmail sync can later match replies to this row.
// Company email → its domain; personal email (gmail etc.) → the full address; else the company site's domain.
export const GENERIC_EMAIL_DOMAINS = ["gmail.com", "googlemail.com", "hotmail.com", "outlook.com", "live.com", "yahoo.com", "icloud.com"];
export const JOB_BOARD_DOMAINS = [
  "linkedin.com", "jobsdb.com", "jobthai.com", "indeed.com", "glassdoor.com",
  "facebook.com", "instagram.com", "forms.gle", "docs.google.com", "google.com",
];

export function suggestContacts(applyEmail: string | null, postingUrl: string | null): string {
  const email = applyEmail?.trim().toLowerCase();
  if (email && email.includes("@")) {
    const domain = email.split("@")[1];
    return GENERIC_EMAIL_DOMAINS.includes(domain) ? email : domain;
  }
  if (!postingUrl) return "";
  let host: string;
  try {
    host = new URL(postingUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
  const isBoard = JOB_BOARD_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  return isBoard ? "" : host;
}
