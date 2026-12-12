import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Eu! Personal!",
  description:
    "Gestão inteligente de alunos, agenda e rotas para personal trainers",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.png?v=4",
    apple: "/apple-touch-icon.png?v=4",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Eu! Personal!",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#F5F6F8",
};

const THEME_INIT_SCRIPT = `try {
  var saved = localStorage.getItem("eu_personal_theme_v1");
  var theme = saved === "classic" || saved === "fitness" || saved === "premium" ? saved : "premium";
  document.documentElement.dataset.theme = theme;
  var color = theme === "classic" ? "#123B2D" : theme === "fitness" ? "#EDF1F6" : "#F5F6F8";
  var updateMeta = function () {
    var el = document.querySelector('meta[name="theme-color"]');
    if (el) el.setAttribute("content", color);
  };
  updateMeta();
  document.addEventListener("DOMContentLoaded", updateMeta, { once: true });
} catch {}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      data-theme="premium"
      className={`${inter.variable} ${plusJakarta.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
