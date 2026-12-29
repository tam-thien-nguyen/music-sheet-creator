import type { Metadata } from "next";
import { Inter, Noto_Serif } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "vietnamese"] });
const notoSerif = Noto_Serif({ variable: "--font-noto-serif", subsets: ["latin", "vietnamese"] });

export const metadata: Metadata = {
  title: "Sheet piano",
  description: "Xem sheet, nghe lại từng nốt, rồi tải PDF để tập.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${inter.variable} ${notoSerif.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
