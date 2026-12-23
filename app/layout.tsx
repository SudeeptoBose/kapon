import type { Metadata, Viewport } from "next";
import { Anek_Bangla } from "next/font/google";
import "./globals.css";

const anek = Anek_Bangla({ subsets: ["bengali", "latin"], variable: "--anek", display: "swap" });

export const metadata: Metadata = {
  title: "Kapon earthquake simulator",
  description: "Shake a typical Dhaka apartment building in 3D, see which part gives way first, and compare the rooms in a flat. Enter your own building too.",
  other: { "claude:search": "Interactive 3D earthquake simulator for a typical six-storey Dhaka apartment building. Pick the shaking, ground floor and construction quality, press start, and watch columns crack and floors fall. A short form lets you enter your own building: size, columns, rooms and condition. A coloured floor plan compares the rooms, with a household earthquake plan below. Mint green, white and brick red." },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#b9d3c3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable}>
      <body>{children}</body>
    </html>
  );
}
