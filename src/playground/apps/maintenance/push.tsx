"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { removePushSubscription, savePushSubscription } from "./actions";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && !!navigator.standalone);
}

/** Bell button: subscribes this device to daily maintenance reminders (Web Push). */
export function PushToggle({ vapidPublicKey }: { vapidPublicKey: string | null }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: State;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iOS only exposes Web Push to apps added to the Home Screen.
        next = isIos() && !isStandalone() ? "ios-install" : "unsupported";
      } else if (Notification.permission === "denied") {
        next = "denied";
      } else {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        next = (await reg.pushManager.getSubscription()) ? "on" : "off";
      }
      if (!cancelled) setState(next);
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!vapidPublicKey || state === "loading" || state === "unsupported") return null;

  async function enable() {
    setBusy(true);
    setHint(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey!),
      });
      const res = await savePushSubscription(
        sub.toJSON(),
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        navigator.userAgent,
      );
      if (res.error) {
        await sub.unsubscribe();
        setHint(res.error);
        return;
      }
      setState("on");
      setHint("Reminders are on for this device. You'll get at most one notification a day.");
    } catch (e) {
      setHint(e instanceof Error ? e.message : "Could not enable notifications");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setHint(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  const label =
    state === "on" ? "🔔 On" : state === "off" ? "🔕 Notify me" : state === "denied" ? "🔕 Blocked" : "🔔 Notify me";

  return (
    <span className="relative">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (state === "on") void disable();
          else if (state === "off") void enable();
          else if (state === "denied")
            setHint("Notifications are blocked for this site. Allow them in your browser/phone settings, then reload.");
          else setHint("On iPhone: tap Share → Add to Home Screen, open the app from there and tap this button again.");
        }}
        className={cn(
          "h-8 rounded-lg border px-3 text-sm disabled:opacity-50",
          state === "on" ? "border-accent/40 bg-accent/10 text-accent" : "border-border hover:bg-muted",
        )}
        aria-pressed={state === "on"}
        title={state === "on" ? "Turn reminders off for this device" : "Get push reminders on this device"}
      >
        {busy ? "…" : label}
      </button>
      {hint ? (
        <span
          role="status"
          className="absolute right-0 top-10 z-20 w-64 rounded-lg border border-border bg-surface p-3 text-xs shadow-lg"
        >
          {hint}
          <button type="button" className="ml-2 text-fg-muted hover:text-fg" onClick={() => setHint(null)} aria-label="Dismiss">
            ✕
          </button>
        </span>
      ) : null}
    </span>
  );
}
