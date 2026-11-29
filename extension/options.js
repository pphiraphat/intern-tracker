// Saves the InternTracker site address. Must be a site the manifest can reach:
// https://<name>.vercel.app or http://localhost:3000 (host_permissions in manifest.json).
const input = document.getElementById("appUrl");
const status = document.getElementById("status");

chrome.storage.sync.get("appUrl").then(({ appUrl }) => {
  if (appUrl) input.value = appUrl;
});

document.getElementById("save").addEventListener("click", async () => {
  let url;
  try {
    url = new URL(input.value.trim());
  } catch {
    return show("ที่อยู่ไม่ถูกต้อง", true);
  }
  const allowed = (url.protocol === "https:" && url.hostname.endsWith(".vercel.app")) || (url.protocol === "http:" && url.host === "localhost:3000");
  if (!allowed) return show("ใช้ได้กับ https://….vercel.app หรือ http://localhost:3000", true);
  await chrome.storage.sync.set({ appUrl: url.origin });
  input.value = url.origin;
  show("บันทึกแล้ว — ไปที่หน้าประกาศแล้วกดปุ่ม InternTracker ได้เลย", false);
});

function show(text, isError) {
  status.textContent = text;
  status.className = isError ? "err" : "ok";
}
