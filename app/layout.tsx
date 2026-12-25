import type { Metadata, Viewport } from "next";
import { Anek_Bangla } from "next/font/google";
import "./globals.css";

const anek = Anek_Bangla({ subsets: ["bengali", "latin"], variable: "--anek", display: "swap" });

const share = { url: "/share.jpg", width: 1200, height: 630, alt: "A six-storey building breaking at its ground floor, beside the words Kapon, earthquake simulator for a Dhaka building" };

export const metadata: Metadata = {
  metadataBase: new URL("https://kapon.vercel.app"),
  title: "Kapon earthquake simulator",
  description: "Shake a typical Dhaka apartment building in 3D, see which part gives way first, and compare the rooms in a flat. Enter your own building too.",
  openGraph: { type: "website", url: "/", title: "Kapon earthquake simulator", description: "Shake a typical Dhaka apartment building in 3D and see which part gives way first.", images: [share] },
  twitter: { card: "summary_large_image", images: [share] },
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
