"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, AlertTriangle } from "lucide-react";

type PaymentCountdownProps = {
  /** ISO string waktu expired, mis. "2024-01-15T10:30:00.000Z" */
  expiresAt: string | null | undefined;
  /** Callback saat timer habis */
  onExpire?: () => void;
  /** Tampilkan label "Kadaluarsa" */
  showLabel?: boolean;
  /** Ukuran jam */
  size?: "sm" | "md" | "lg";
  /** Saat timer habis, arahkan browser ke halaman ini (mis. "/booking/abc"). */
  redirectTo?: string;
};

export function PaymentCountdown({
  expiresAt,
  onExpire,
  showLabel = true,
  size = "md",
  redirectTo,
}: PaymentCountdownProps) {
  const router = useRouter();
  const [timeLeft, setTimeLeft] = useState<{ minutes: number; seconds: number }>({
    minutes: 0,
    seconds: 0,
  });
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    // Pastikan aksi kadaluarsa (callback + redirect) hanya dipanggil sekali.
    let handled = false;
    const handleExpired = () => {
      if (handled) return;
      handled = true;
      onExpire?.();
      if (redirectTo) router.replace(redirectTo);
    };

    if (!expiresAt) {
      setTimeLeft({ minutes: 0, seconds: 0 });
      setExpired(true);
      return;
    }

    const expiry = new Date(expiresAt).getTime();
    const now = Date.now();
    let diff = expiry - now;

    if (diff <= 0) {
      setTimeLeft({ minutes: 0, seconds: 0 });
      setExpired(true);
      handleExpired();
      return;
    }

    const update = () => {
      const now = Date.now();
      diff = expiry - now;
      if (diff <= 0) {
        setTimeLeft({ minutes: 0, seconds: 0 });
        setExpired(true);
        handleExpired();
        return;
      }
      const minutes = Math.floor(diff / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);
      setTimeLeft({ minutes, seconds });
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onExpire, redirectTo, router]);

  if (!expiresAt || expired) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
          size === "sm" ? "px-2 py-0.5 text-xs" : size === "lg" ? "px-4 py-2" : ""
        } bg-destructive/10 text-destructive border border-destructive/20`}
      >
        <AlertTriangle className={size === "sm" ? "size-3" : size === "lg" ? "size-5" : "size-4"} />
        <span>Kadaluarsa</span>
      </div>
    );
  }

  const isWarning = timeLeft.minutes <= 1;
  const isUrgent = timeLeft.minutes === 0 && timeLeft.seconds <= 30;

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-mono font-semibold ${
        size === "sm" ? "px-2 py-0.5 text-xs" : size === "lg" ? "px-4 py-2" : ""
      } ${isUrgent
          ? "bg-destructive/10 text-destructive border border-destructive/20 animate-pulse"
          : isWarning
            ? "bg-amber-50 text-amber-700 border border-amber-200"
            : "bg-primary/10 text-primary border border-primary/20"}`}
    >
      <Clock className={size === "sm" ? "size-3" : size === "lg" ? "size-5" : "size-4"} />
      {showLabel && <span className="text-xs opacity-70">Sisa:</span>}
      <span className="tabular-nums">
        {String(timeLeft.minutes).padStart(2, "0")}:{String(timeLeft.seconds).padStart(2, "0")}
      </span>
    </div>
  );
}