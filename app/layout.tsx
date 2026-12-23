import type { Metadata, Viewport } from "next";
import { Geist, Libre_Baskerville } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import InstallBanner from "@/components/InstallBanner";
import OfflineBanner from "@/components/OfflineBanner";
import { AuthProvider } from "@/context/AuthContext";
import TemaIzgleda from "@/components/TemaIzgleda";
import { BrziUnosProvider } from "@/context/BrziUnosContext";

const geist = Geist({ subsets: ["latin"] });
const libreBaskerville = Libre_Baskerville({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-baskerville" });

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "Priprema Proizvodnje",
  description: "Evidencija učinka inžinjera šumarstva",
  manifest: `${BASE}/manifest.json`,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PRIPREMA",
  },
};

export const viewport: Viewport = {
  themeColor: "#14432a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bs">
      <head>
        <link rel="apple-touch-icon" href={`${BASE}/icons/icon-192.png`} />
      </head>
      <body className={`${geist.className} ${libreBaskerville.variable} min-h-screen`}>
        <AuthProvider>
          <TemaIzgleda />
          <BrziUnosProvider>
            <Nav />
            <main className="max-w-[1800px] mx-auto px-4 xl:px-6 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-10">{children}</main>
          </BrziUnosProvider>
          <InstallBanner />
          <OfflineBanner />
        </AuthProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('${BASE}/sw.js');})}`,
          }}
        />
      </body>
    </html>
  );
}
