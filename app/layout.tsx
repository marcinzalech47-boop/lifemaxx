import type { Metadata, Viewport } from "next";
import { BottomNav } from "@/components/ui/bottom-nav";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "Lifemaxx",
  title: "Lifemaxx",
  description: "Private life, mass, training, money and weekly review coach.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Lifemaxx",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/maskable-icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-title": "Lifemaxx",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#070A0F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body>
        <main className="safe-top mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-28 pt-5 sm:px-5">
          {children}
        </main>
        <BottomNav />
      </body>
    </html>
  );
}
