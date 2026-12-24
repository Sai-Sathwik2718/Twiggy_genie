import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Drawn in India, so ₹ matches the digits next to it.
const anek = Anek_Latin({ subsets: ["latin", "latin-ext"], variable: "--font-anek" });

export const metadata: Metadata = { title: "Twiggy Genie", description: "Tell Genie what you feel like eating. It finds dishes that are safe for you and orders only after your yes." };
export const viewport: Viewport = { themeColor: "#fbfaf8" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={anek.variable}>
      <body>{children}</body>
    </html>
  );
}
