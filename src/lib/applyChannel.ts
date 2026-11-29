// Maps whatever the posting says about "how to apply" onto the sheet's strict dropdown values.
import { APPLY_CHANNELS, type ApplyChannel } from "./types";

const RULES: [RegExp, ApplyChannel][] = [
  [/linkedin/i, "LinkedIn"],
  [/line\.me|lin\.ee|\bline\b/i, "LINE"], // \b keeps "online" / "deadline" out
  [/jobsdb/i, "JobsDB"],
  [/forms\.gle|docs\.google\.com\/forms|google\s*form/i, "Google Form"],
  [/e-?mail|อีเมล|[\w.+-]+@[\w-]+\.[\w.]+/i, "Email"],
  [/เว็บ(ไซต์)?บริษัท|company (web)?site|careers? (page|site)|website/i, "เว็บบริษัท"],
];

export function normalizeApplyChannel(raw: string | null, postingUrl?: string | null): ApplyChannel {
  const text = `${raw ?? ""} ${postingUrl ?? ""}`.trim();
  if ((APPLY_CHANNELS as readonly string[]).includes((raw ?? "").trim())) return (raw ?? "").trim() as ApplyChannel;
  for (const [re, channel] of RULES) if (re.test(text)) return channel;
  return "อื่น ๆ";
}
