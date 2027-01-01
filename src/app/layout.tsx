
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import PushNotificationButton from "@/components/PushNotificationButton";
import InstallAppButton from "@/components/InstallAppButton";
import VisitorTracker from "@/components/VisitorTracker";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#facc15",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "MIKEKA YA CRIV | Free Football Tips",
  description:
    "Free football tips, booking codes, rollover and match predictions from MIKEKA YA CRIV.",
  applicationName: "MIKEKA YA CRIV",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "MIKEKA YA CRIV",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        <VisitorTracker />

        {children}

        <PushNotificationButton />

        <InstallAppButton />
      </body>
    </html>
  );
}
