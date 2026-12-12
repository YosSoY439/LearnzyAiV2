import type { Metadata } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
  display: "swap",
});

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
      <body className="min-h-full bg-[#f8faf9] text-slate-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
