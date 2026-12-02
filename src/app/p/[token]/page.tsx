import type { Metadata, Viewport } from "next";
import PunchClient from "./PunchClient";

export const metadata: Metadata = {
  title: "Punch attendance",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#020617", width: "device-width", initialScale: 1 };

export default async function PunchPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PunchClient token={token} />;
}
