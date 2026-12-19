import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import "./refinement.css";
export const metadata: Metadata = {
  title: "ParcelIQ | Track with confidence",
  description: "Parcel tracking and delivery operations.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
