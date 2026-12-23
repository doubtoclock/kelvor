import type { Metadata, Viewport } from "next";
import { DM_Serif_Display, Mona_Sans } from "next/font/google";
import { Header } from "@/components/header";
import "./globals.css";

const mona = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font", display: "swap" });
// Boost AI’s own headline face, used only in its demo.
const serif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--serif", display: "swap", preload: false });

export const metadata: Metadata = {
  // Vercel names the address the site is live on, so shared links always find their picture.
  metadataBase: new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "www.kelvor.co.in"}`),
  title: { default: "Kelvor: We design and build software", template: "%s | Kelvor" },
  description: "Kelvor is a four-person tech studio in India. We design and build web apps, mobile products and AI tools, from first idea to launch.",
  openGraph: { type: "website", siteName: "Kelvor", locale: "en_IN" },
  twitter: { card: "summary_large_image", site: "@KelvorTech" },
};
export const viewport: Viewport = { themeColor: "#1c1311" };

// The preloader runs on a fresh visit to the top of the home page, unless less motion is
// asked for. If the rest of the code is late, after 2.5 seconds it is cleared and headlines
// stop waiting to be animated in.
const START = `(function(c){c.add("js");setTimeout(function(){c.contains("live")||c.add("late")},2500);if(location.pathname==="/"&&!location.hash&&!matchMedia("(prefers-reduced-motion: reduce)").matches){c.add("loading");setTimeout(function(){c.contains("open")||c.remove("loading")},2500)}})(document.documentElement.classList)`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${mona.variable} ${serif.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Motion and hidden states apply only once scripts are known to run. */}
        <script dangerouslySetInnerHTML={{ __html: START }} />
      </head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Header />
        {children}
      </body>
    </html>
  );
}
