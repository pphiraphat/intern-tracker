// Link to the user's Google Sheet, built from SPREADSHEET_ID (kept in env, never committed).
const ID = /^[A-Za-z0-9_-]+$/;

export function sheetUrl(spreadsheetId: string | undefined): string | null {
  const id = spreadsheetId?.trim();
  if (!id || !ID.test(id)) return null;
  return `https://docs.google.com/spreadsheets/d/${id}/edit`;
}
