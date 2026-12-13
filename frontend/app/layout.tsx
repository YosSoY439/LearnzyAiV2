import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { ClickEffectsLayer } from "@/components/ClickEffectsLayer";
import { Providers } from "@/components/Providers";
import { StudyBackdrop } from "@/components/StudyBackdrop";
import { ThemeSync } from "@/components/ThemeToggle";
import "./globals.css";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "LearnZy V2 — แพลตฟอร์มผู้ช่วยสอน AI ประจำโรงเรียน",
    template: "%s | LearnZy V2",
  },
  description: "ระบบจัดการโรงเรียนและแพลตฟอร์มการเรียนรู้ด้วย AI แบบปิด 4 บทบาท",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${notoSansThai.variable} h-full antialiased`}>
      <body className="min-h-full text-slate-900">
        <ThemeSync />
        <StudyBackdrop />
        <Providers>{children}</Providers>
        <ClickEffectsLayer />
      </body>
    </html>
  );
}
