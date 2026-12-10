import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ClipEarn — Get Paid to Post Short-Form Clips", template: "%s · ClipEarn" },
  description:
    "ClipEarn connects brands with clippers. Join campaigns, post short-form clips on TikTok, Instagram and YouTube, and get paid per 1,000 verified views.",
};

export const viewport: Viewport = { themeColor: "#05080C", width: "device-width", initialScale: 1 };

// Applies the saved theme before paint to avoid a flash. Dark is the default.
const themeScript = `try{if(localStorage.getItem('ce-theme')==='light')document.documentElement.classList.add('light')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
