import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import Navbar from "@/components/Navbar";
import DisclaimerModal from "@/components/DisclaimerModal";
import ReminderScheduler from "@/components/ReminderScheduler";

export const metadata: Metadata = {
  title: "ClinCalc | 看懂體檢報告的健康資訊平台",
  description:
    "把體檢的數字填進去，看懂哪幾項偏高、偏低。僅供參考，不是醫療診斷。Understand your lab report in plain words. For reference only, not a medical diagnosis.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-TW" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ThemeProvider>
          <LanguageProvider>
            <DisclaimerModal />
            <ReminderScheduler />
            <Navbar />
            {/* pb-20 = space for mobile bottom nav */}
            <main className="pb-20 md:pb-0">{children}</main>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
