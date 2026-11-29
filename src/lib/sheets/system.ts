// Hidden "system" tabs: extra AI-extracted details per application, and a log of every
// extraction (AI answer vs what the user saved) for measuring accuracy later.
import type { PostingExtraction } from "../schema";
import type { SheetsApi } from "./api";

export const DETAILS_SHEET = "_details";
export const EXTRACTIONS_SHEET = "_extractions";
export const DETAILS_HEADERS = ["id", "json"];
export const EXTRACTIONS_HEADERS = ["id", "savedAt", "sourceType", "sourceText", "aiJson", "finalJson", "model", "promptVersion"];
/** Google Sheets cells hold at most 50,000 characters. */
export const MAX_CELL_CHARS = 45_000;

const cut = (s: string) => (s.length > MAX_CELL_CHARS ? s.slice(0, MAX_CELL_CHARS) : s);

export async function saveDetails(api: SheetsApi, id: string, details: PostingExtraction): Promise<void> {
  await api.appendRow(DETAILS_SHEET, [id, cut(JSON.stringify(details))], { raw: true });
}

export async function getDetails(api: SheetsApi, id: string): Promise<PostingExtraction | null> {
  const rows = await api.getValues(DETAILS_SHEET);
  const row = rows.slice(1).findLast((r) => r[0] === id);
  if (!row) return null;
  try {
    return JSON.parse(String(row[1]));
  } catch {
    return null;
  }
}

export type ExtractionLog = {
  id: string;
  sourceType: "text" | "url" | "image";
  sourceText: string;
  aiJson: string;
  finalJson: string;
  model: string;
  promptVersion: string;
};

export async function logExtraction(api: SheetsApi, e: ExtractionLog): Promise<void> {
  await api.appendRow(
    EXTRACTIONS_SHEET,
    [e.id, new Date().toISOString(), e.sourceType, cut(e.sourceText), cut(e.aiJson), cut(e.finalJson), e.model, e.promptVersion],
    { raw: true },
  );
}
