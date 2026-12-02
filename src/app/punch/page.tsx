import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// The ONE link for the staff WhatsApp group. Each phone remembers its owner after the
// person opens their personal link once, so tapping this goes straight to their punch screen.

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Punch attendance", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#020617", width: "device-width", initialScale: 1 };

export default async function GroupPunch() {
  const t = (await cookies()).get("att_pt")?.value;
  if (t && /^[A-Za-z0-9_-]{16,64}$/.test(t)) redirect(`/p/${t}`);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-6 text-center">
      <div className="text-5xl">📱</div>
      <h1 className="mt-5 text-2xl font-semibold text-white">Set up this phone once</h1>
      <p className="mt-3 max-w-xs text-white/70">
        Open the <b className="text-white">personal attendance link</b> the owner sent you on WhatsApp. After that, this
        group link will open your punch screen directly.
      </p>
      <p className="mt-6 max-w-xs text-xs text-white/40">
        Don&apos;t have it? Ask the owner to send your link again. Open it in the same browser you use for this link.
      </p>
    </main>
  );
}
