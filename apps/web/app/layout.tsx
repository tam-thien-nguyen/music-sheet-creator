import type { Metadata } from "next";
import { Inter, Noto_Serif } from "next/font/google";
import { messages } from "@/lib/messages";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "vietnamese"] });
const notoSerif = Noto_Serif({ variable: "--font-noto-serif", subsets: ["latin", "vietnamese"] });

export const metadata: Metadata = {
  title: "Sheet piano",
  description: messages.en.hero.subtitle,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${notoSerif.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
