import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Workspace — Gestion de votre organisation",
  description: "Votre espace de travail et de gestion de projets."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
