import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Crossword — names of the field",
  description:
    "A Memphis-style crossword built from AI models, architectures, companies, conferences and paper method names.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
