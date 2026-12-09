import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "./components/Navbar";
import TelegramSupportWidget from "./components/TelegramSupportWidget";
import ActivityTracker from "./components/ActivityTracker";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Chukohash.io | Advanced Bitcoin Cloud Mining Platform",
  description: "Experience premium high-yield hash rate cloud mining with Chukohash.io. Real-time payouts, institutional-grade security, and simple management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-zinc-950 text-zinc-50">
        <ActivityTracker />
        <Navbar />
        {children}
        <TelegramSupportWidget />
      </body>
    </html>
  );
}

