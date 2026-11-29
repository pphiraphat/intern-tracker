// Which application an email is about (spec §6.3). Three ways, strongest first:
//   1. sender's domain = the company domain in "อีเมลติดต่อ" (subdomains too: hr@careers.scg.com → scg.com;
//      a careers-site contact like career.scg.com also matches hr@scg.com)
//   2. sender's address = a personal address in "อีเมลติดต่อ" (an HR person using Gmail)
//   3. company name in the subject or the start of the body (recruiters, Workday-style systems)
// Generic mail domains (gmail.com …) never match as a whole domain.
import { GENERIC_EMAIL_DOMAINS } from "../contacts";
import type { Application } from "../types";

/** What the Apps Script sends for each Gmail message (plain text, trimmed). */
export type IncomingEmail = { id: string; threadId: string; from: string; subject: string; date: string; body: string };

export type MatchResult = { apps: Application[]; by: "domain" | "address" | "name" | null };

/** Only the start of the body is searched for names: signatures and footers mention many companies. */
const NAME_SEARCH_CHARS = 600;
const MIN_NAME_LENGTH = 3;

export function senderAddress(from: string): string {
  const angled = from.match(/<([^>]+)>/);
  return (angled ? angled[1] : from).trim().toLowerCase();
}

function contactsOf(app: Application): string[] {
  return app.contacts
    .split(/[,\s;]+/)
    .map((c) => c.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

/**
 * The app fills "อีเมลติดต่อ" from the posting site's host, which is often a careers subdomain
 * (career.scg.com) while HR writes from the main domain (scg.com). Drop such a prefix so both match.
 */
const SITE_PREFIX = /^(www|careers?|jobs?|recruit(ment|ing)?|hr|apply|talent|join)\./;
function companyDomains(contact: string): string[] {
  const base = contact.replace(SITE_PREFIX, "");
  return base !== contact && base.includes(".") ? [contact, base] : [contact];
}
const sameOrSub = (domain: string, d: string) => domain === d || domain.endsWith(`.${d}`);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word, case-insensitive (Thai has no spaces, so "word" means not inside a Latin word/number). */
function mentions(text: string, name: string): boolean {
  return new RegExp(`(^|[^A-Za-z0-9])${escapeRe(name)}($|[^A-Za-z0-9])`, "i").test(text);
}

export function matchEmail(email: IncomingEmail, apps: Application[]): MatchResult {
  const candidates = apps.filter((a) => a.id);
  const address = senderAddress(email.from);
  const domain = address.split("@")[1] ?? "";

  const byDomain = candidates.filter((a) =>
    contactsOf(a).some((c) => !c.includes("@") && !GENERIC_EMAIL_DOMAINS.includes(c) && companyDomains(c).some((d) => sameOrSub(domain, d))),
  );
  if (byDomain.length) return { apps: byDomain, by: "domain" };

  const byAddress = candidates.filter((a) => contactsOf(a).some((c) => c.includes("@") && c === address));
  if (byAddress.length) return { apps: byAddress, by: "address" };

  const haystack = `${email.subject}\n${email.body.slice(0, NAME_SEARCH_CHARS)}`;
  const byName = candidates.filter((a) => a.company.trim().length >= MIN_NAME_LENGTH && mentions(haystack, a.company.trim()));
  if (byName.length) return { apps: byName, by: "name" };

  return { apps: [], by: null };
}
