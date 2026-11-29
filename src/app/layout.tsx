// Root layout: loads the two fonts and wraps every page.
// Latin text uses Google Sans Flex; Thai characters fall back to Noto Sans Thai automatically.
import type { Metadata } from "next";
import { Google_Sans_Flex, Noto_Sans_Thai } from "next/font/google";
import "./globals.css";

// Note: Turbopack logs "Failed to find font override values for Google Sans Flex" — it has no
// fallback metrics for this newer font. Harmless: the font still loads; only the fallback size tweak is skipped.
const latin = Google_Sans_Flex({ variable: "--font-latin", subsets: ["latin"] });
const thai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai"], weight: ["300", "400", "500", "600", "800"] });

export const metadata: Metadata = {
  title: "InternTracker",
  description: "ผู้ช่วยติดตามการสมัครฝึกงาน",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${latin.variable} ${thai.variable} antialiased`}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
