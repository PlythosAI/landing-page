import type { Metadata } from "next";
import { Poppins, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const geistSans = Poppins({
  variable: "--font-sans",
  weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
  subsets: ["latin"],
});

const geistMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "PlythosAI — AI That Runs Your Negotiations",
    template: "%s | PlythosAI",
  },
  description:
    "AI that runs your negotiations — buying, selling, or brokering the spread. It works your offers 24/7 inside the limits you set and escalates the unusual. Research-backed.",
  keywords: [
    "negotiation AI",
    "automated negotiation",
    "AI negotiation agent",
    "marketplace negotiation",
    "reseller negotiation tools",
    "PlythosAI",
  ],
  authors: [{ name: "PlythosAI" }],
  creator: "PlythosAI",
  metadataBase: new URL("https://plythosai.com"),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://plythosai.com",
    siteName: "PlythosAI",
    title: "PlythosAI — AI That Runs Your Negotiations",
    description:
      "Automate the back-and-forth on deals where price is settled one counterparty at a time. 24/7, within your limits, measured against your own baseline.",
    images: [
      {
        url: "/og-image.png",
        width: 1366,
        height: 768,
        alt: "PlythosAI — AI That Runs Your Negotiations",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PlythosAI — AI That Runs Your Negotiations",
    description:
      "Automate the back-and-forth on deals where price is settled one counterparty at a time. 24/7, within your limits, measured against your own baseline.",
    images: ["/og-image.png"],
    creator: "@plythosai",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark scrollbar scrollbar-thumb-amber-500/40 scrollbar-track-transparent">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen flex flex-col`}
      >
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
