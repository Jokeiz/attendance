import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Attendance",
  description: "Staff attendance with location check and selfie",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
