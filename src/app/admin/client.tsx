"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const LINKS = [
  { href: "/admin", label: "Today" },
  { href: "/admin/report", label: "Salary" },
  { href: "/admin/staff", label: "Staff" },
  { href: "/admin/log", label: "Punch log" },
  { href: "/admin/settings", label: "Settings" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {LINKS.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function CopyButton({
  text,
  label = "Copy link",
  className = "border-slate-300 text-slate-700 hover:bg-slate-50",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          window.prompt("Copy this link:", text);
        }
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className={`rounded-md border px-2 py-1 text-xs font-medium ${className}`}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}

/** Lat/lng inputs + "use my current location" + paste a Google Maps link. */
export function LocationFields({ lat, lng }: { lat: number | null; lng: number | null }) {
  const [la, setLa] = useState(lat == null ? "" : String(lat));
  const [ln, setLn] = useState(lng == null ? "" : String(lng));
  const [msg, setMsg] = useState<string | null>(null);

  function useHere() {
    setMsg("Getting location… stand inside the shop.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLa(p.coords.latitude.toFixed(6));
        setLn(p.coords.longitude.toFixed(6));
        setMsg(`Got it (±${Math.round(p.coords.accuracy)} m). Press Save.`);
      },
      () => setMsg("Couldn't get location. Allow location access and try again."),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function paste(v: string) {
    const m = v.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/) || v.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (m) {
      setLa(Number(m[1]).toFixed(6));
      setLn(Number(m[2]).toFixed(6));
      setMsg("Coordinates filled in. Press Save.");
    } else if (v) setMsg("Couldn't find coordinates in that. In Google Maps, long-press the spot and copy the numbers.");
  }

  const input =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Latitude</span>
          <input name="lat" value={la} onChange={(e) => setLa(e.target.value)} className={input} placeholder="28.838600" />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Longitude</span>
          <input name="lng" value={ln} onChange={(e) => setLn(e.target.value)} className={input} placeholder="78.773300" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={useHere} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">
          📍 Use my current location
        </button>
        <input
          onChange={(e) => paste(e.target.value)}
          placeholder="…or paste a Google Maps link / coordinates"
          className={`${input} min-w-0 flex-1`}
        />
      </div>
      {msg && <p className="text-xs text-slate-500">{msg}</p>}
      {la && ln && (
        <a className="text-xs text-sky-700 underline" href={`https://www.google.com/maps?q=${la},${ln}`} target="_blank" rel="noreferrer">
          Check this spot on Google Maps ↗
        </a>
      )}
    </div>
  );
}

/** Auto-submits the row form when the status dropdown changes. */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
