import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Eu! Personal!",
  description:
    "Gestão inteligente de alunos, agenda e rotas para personal trainers",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.png?v=2",
    apple: "/apple-touch-icon.png?v=2",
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
  themeColor: "#123B2D",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try { if (localStorage.getItem("eu_personal_theme_v1") === "fitness") { document.documentElement.dataset.theme = "fitness"; const updateThemeColor = () => document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#EDF1F6"); updateThemeColor(); document.addEventListener("DOMContentLoaded", updateThemeColor, { once: true }); } } catch {}`,
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
