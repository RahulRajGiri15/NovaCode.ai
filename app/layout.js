import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import Providers from "./providers";

const geist = Geist({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-geist-mono", display: "swap" });
const instrument = Instrument_Serif({ subsets: ["latin"], weight: ["400"], variable: "--font-instrument", display: "swap" });

export const metadata = {
  metadataBase: new URL("https://coidai.vercel.app"),
  title: { default: "COID AI", template: "%s · COID AI" },
  description: "A free AI assistant with two modes: chat with a model you pick, or describe an app and watch it get built.",
  icons: { icon: "/icon.svg" },
  openGraph: { siteName: "COID AI", type: "website", images: ["/screens/chat-laptop.png"] },
  twitter: { card: "summary_large_image" },
};

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#110f1a" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${instrument.variable}`}>
      <head>
        {/* Google Analytics, on the live site only, so local builds and preview deploys are not counted */}
        {process.env.VERCEL_ENV === "production" && (
          <>
            <script async src="https://www.googletagmanager.com/gtag/js?id=G-8LCP3CW31G"></script>
            <script
              dangerouslySetInnerHTML={{
                __html: `
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-8LCP3CW31G');
`,
              }}
            />
          </>
        )}
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
