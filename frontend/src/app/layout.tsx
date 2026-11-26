import type { Metadata, Viewport } from "next";
import { Martian_Mono, Sofia_Sans, Sofia_Sans_Condensed } from "next/font/google";
import { Web3Provider } from "@/components/Web3Provider";
import "./globals.css";

/** Engraved instrument caps: headlines, section titles, controls. */
const display = Sofia_Sans_Condensed({
  variable: "--font-sofia-condensed",
  subsets: ["latin"],
});

/** Prose: the pitch, verdict summaries, explanations. */
const text = Sofia_Sans({
  variable: "--font-sofia",
  subsets: ["latin"],
});

/** Readouts only: scores, hashes, addresses, calldata, measurements. */
const readout = Martian_Mono({
  variable: "--font-martian",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Guardian KYA · Pre-Flight AI Security for Agentic Wallets",
  description:
    "Scan contracts, skill.md files and calldata before your agent signs, then build a soulbound Know-Your-Agent trust record on BNB Smart Chain.",
};

export const viewport: Viewport = {
  themeColor: "#0C100E",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${readout.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Web3Provider>{children}</Web3Provider>
      </body>
    </html>
  );
}
