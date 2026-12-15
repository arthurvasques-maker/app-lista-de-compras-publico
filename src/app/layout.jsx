import { APPLE_WEB_APP_METADATA, PWA_ICONS_METADATA, THEME_COLOR_VIEWPORT } from "../lib/pwaMetadata";
import { Poppins, Space_Mono } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-poppins"
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-space-mono"
});

export const metadata = {
  title: "Lista de Compras Compartilhada",
  description: "Lista de compras em tempo real da família",
  appleWebApp: APPLE_WEB_APP_METADATA,
  icons: PWA_ICONS_METADATA
};

export const viewport = {
  themeColor: THEME_COLOR_VIEWPORT
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className={`${poppins.variable} ${spaceMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
