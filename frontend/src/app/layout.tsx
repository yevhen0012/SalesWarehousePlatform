import type { Metadata } from "next";
import { DM_Sans, IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/providers/Providers";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-ibm-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "SWP OS V1", template: "%s | SWP OS V1" },
  description: "Enterprise Call Centre Operations Platform",
  icons: {
    icon: "/mvplogo.jpg",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${dmSans.variable} ${ibmPlexSans.variable} ${jetbrainsMono.variable} antialiased`}
      >
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.__alertQueue = window.__alertQueue || [];
              var _nativeAlert = window.alert;
              window.alert = function(msg) {
                if (typeof msg === 'string') window.__alertQueue.push(msg);
                else if (_nativeAlert) _nativeAlert.call(window, msg);
              };
            `,
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
