import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Folio", template: "%s · Folio" },
  icons: { icon: "/favicon.svg" },
  description: "Self-hosted prompt version control. Deploy prompts like code. Roll back in one click.",
};
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
