"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type State = {
  name: string;
  business: string;
  location: string;
  next: "in" | "out";
  lastPunch: { kind: "in" | "out"; time: string } | null;
  ready: boolean;
};

type Fix = { lat: number; lng: number; accuracy: number };

function deviceId() {
  try {
    let id = localStorage.getItem("att_device_id");
    if (!id) {
      id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
      localStorage.setItem("att_device_id", id);
    }
    return id;
  } catch {
    return "";
  }
}

async function compress(source: CanvasImageSource, w: number, h: number) {
  const maxW = 480;
  const scale = Math.min(1, maxW / w);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d")!;
  // mirror so the saved selfie matches what the person saw
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

export default function PunchClient({ token }: { token: string }) {
  const [state, setState] = useState<State | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [geoMsg, setGeoMsg] = useState("Finding your location…");
  const [camOk, setCamOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ kind: "in" | "out"; time: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const watchRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`/api/punch/state?t=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => (d.error ? setFatal(d.error) : setState(d)))
      .catch(() => setFatal("No internet connection. Check your data and reload."));
  }, [token]);

  const stopAll = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
  }, []);

  useEffect(() => {
    if (!state || done) return;

    // location: keep the most accurate fix we see
    if (!("geolocation" in navigator)) {
      setGeoMsg("This phone/browser can't share location.");
    } else {
      watchRef.current = navigator.geolocation.watchPosition(
        (p) => {
          setFix((prev) =>
            !prev || p.coords.accuracy <= prev.accuracy
              ? { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }
              : prev,
          );
        },
        (err) => {
          setGeoMsg(
            err.code === err.PERMISSION_DENIED
              ? "Location is blocked. Allow location for this site in your browser settings, then reload."
              : "Couldn't get your location. Turn on GPS / location and reload.",
          );
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
      );
    }

    // camera: live front camera so a gallery photo can't be used
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCamOk(true);
      })
      .catch(() => setCamOk(false));

    return stopAll;
  }, [state, done, stopAll]);

  async function submit(photo: string) {
    if (!fix) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...fix, photo, deviceId: deviceId() }),
      });
      const d = await r.json();
      if (d.error) setError(d.error);
      else {
        stopAll();
        setDone({ kind: d.kind, time: d.time });
      }
    } catch {
      setError("No internet connection. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function snap() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    await submit(await compress(v, v.videoWidth, v.videoHeight));
  }

  async function fromFile(f: File) {
    const img = new Image();
    img.src = URL.createObjectURL(f);
    await img.decode();
    await submit(await compress(img, img.naturalWidth, img.naturalHeight));
  }

  // ---------- screens ----------

  if (fatal)
    return (
      <Shell>
        <div className="text-5xl">⚠️</div>
        <p className="mt-4 text-lg font-medium text-white">{fatal}</p>
      </Shell>
    );

  if (!state)
    return (
      <Shell>
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white" />
      </Shell>
    );

  if (done)
    return (
      <Shell>
        <div
          className={`flex h-28 w-28 items-center justify-center rounded-full text-6xl ${done.kind === "in" ? "bg-emerald-500" : "bg-amber-500"}`}
        >
          ✓
        </div>
        <h1 className="mt-6 text-3xl font-bold text-white">Punched {done.kind === "in" ? "in" : "out"}</h1>
        <p className="mt-2 text-xl text-white/80">{done.time}</p>
        <p className="mt-8 text-sm text-white/50">You can close this page.</p>
      </Shell>
    );

  const isIn = state.next === "in";
  const accent = isIn ? "bg-emerald-500 active:bg-emerald-600" : "bg-amber-500 active:bg-amber-600";
  const locOk = !!fix;
  const canPunch = state.ready && locOk && !busy && camOk !== null;

  return (
    <Shell>
      <p className="text-sm uppercase tracking-widest text-white/50">{state.business}</p>
      <h1 className="mt-1 text-2xl font-semibold text-white">Hi {state.name.split(" ")[0]}</h1>
      {state.lastPunch && (
        <p className="mt-1 text-sm text-white/50">
          Last punch: {state.lastPunch.kind} at {state.lastPunch.time}
        </p>
      )}

      <div className="relative mt-6 h-56 w-56 overflow-hidden rounded-full border-4 border-white/10 bg-white/5">
        {camOk !== false ? (
          <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/60">
            Camera preview not available. You&apos;ll take the selfie with your camera app.
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center gap-2 text-sm">
        <span className={`h-2.5 w-2.5 rounded-full ${locOk ? "bg-emerald-400" : "animate-pulse bg-white/40"}`} />
        <span className="text-white/70">
          {locOk ? `Location found (±${Math.round(fix!.accuracy)} m)` : geoMsg}
        </span>
      </div>

      {!state.ready && (
        <p className="mt-4 rounded-lg bg-white/10 p-3 text-sm text-white/80">
          The owner hasn&apos;t set the work location yet.
        </p>
      )}

      {error && <p className="mt-4 rounded-lg bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}

      <button
        disabled={!canPunch}
        onClick={() => (camOk ? snap() : fileRef.current?.click())}
        className={`mt-6 w-full max-w-xs rounded-2xl py-4 text-lg font-semibold text-white shadow-lg transition disabled:opacity-40 ${accent}`}
      >
        {busy ? "Punching…" : `Take selfie & punch ${isIn ? "IN" : "OUT"}`}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])}
      />
      <p className="mt-4 text-xs text-white/40">Works only at {state.location}. Time is taken from the server, not your phone.</p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-6 py-10 text-center">
      {children}
    </main>
  );
}
