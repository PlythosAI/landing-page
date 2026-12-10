import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Latin subsets of Inter and Geist Mono from Google Fonts, the same files the prototype used.
// Licences in ./fonts/OFL.txt.
const inter = localFont({
  src: "./fonts/Inter-latin.woff2",
  weight: "400 600",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
});

const geistMono = localFont({
  src: "./fonts/GeistMono-latin.woff2",
  weight: "400 500",
  style: "normal",
  display: "swap",
  variable: "--font-geist-mono",
});

const description =
  "We build AI agents that negotiate better deals, and the tools to measure their edge.";

export const metadata: Metadata = {
  title: {
    default: "PlythosAI",
    template: "%s | PlythosAI",
  },
  description,
  keywords: [
    "negotiation AI",
    "automated negotiation",
    "AI negotiation agent",
    "agentic commerce",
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
    title: "PlythosAI",
    description,
    images: [
      {
        url: "/og-image-v3.png",
        width: 1200,
        height: 630,
        alt: "PlythosAI: We build AI agents that negotiate better deals, and the tools to measure their edge.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PlythosAI",
    description,
    images: ["/og-image-v3.png"],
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
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>{children}</body>
    </html>
  );
}
