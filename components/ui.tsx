"use client";
import { useState } from "react";
import { useTheme } from "next-themes";
import {
  Sun,
  Moon,
  Package,
  PackageCheck,
  CheckCircle2,
  Clock,
  Truck,
  AlertCircle,
  MapPin,
  Box,
  ArrowRight,
  Copy,
  Check,
  ScanLine,
} from "lucide-react";
import Link from "next/link";
import { tone } from "@/lib/domain";
export function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-icon">
        <Package size={23} strokeWidth={2.1} />
      </span>
      <span>
        Parcel<span className="brand-iq">IQ</span>
      </span>
    </Link>
  );
}
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      className="icon-button"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <span className="light-icon">
        <Moon size={18} />
      </span>
      <span className="dark-icon">
        <Sun size={18} />
      </span>
    </button>
  );
}
export function Badge({ status }: { status: string }) {
  const color = tone(status);
  return (
    <span className={"badge " + color}>
      <i />
      {status}
    </span>
  );
}
export function StatusIcon({ status }: { status: string }) {
  const I =
    status === "Delivered"
      ? CheckCircle2
      : status === "Delivery attempted"
        ? AlertCircle
        : status === "In transit" || status === "Out for delivery"
          ? Truck
          : status === "At facility"
            ? MapPin
            : status === "Label created"
              ? Box
              : Clock;
  return (
    <span className={"status-icon " + tone(status)}>
      <I size={18} />
    </span>
  );
}
export function Timeline({
  events,
}: {
  events: {
    status: string;
    facility: string;
    createdAt: Date | string | number;
    note?: string;
    reason?: string | null;
    voidedAt?: number | null;
    voidedBy?: string | null;
    recordedBy?: string;
    recordedAt?: number;
  }[];
}) {
  return (
    <ol className="timeline">
      {events.map((e, i) => (
        <li key={i}>
          <StatusIcon status={e.status} />
          <div>
            <strong>
              {e.reason ? "Voided · " : ""}
              {e.status}
            </strong>
            {e.reason && (
              <p className="notice">
                {e.reason} · {e.voidedBy} ·{" "}
                {new Date(e.voidedAt!).toLocaleString("en-JM", {
                  timeZone: "America/Jamaica",
                })}
              </p>
            )}
            {e.recordedBy && (
              <small className="muted">
                Recorded by {e.recordedBy} ·{" "}
                {new Date(e.recordedAt!).toLocaleString("en-JM", {
                  timeZone: "America/Jamaica",
                })}
              </small>
            )}
            <p className="muted">
              {e.facility}
              {e.note ? " · " + e.note : ""}
            </p>
            <time>
              {new Intl.DateTimeFormat("en-JM", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "America/Jamaica",
              }).format(new Date(e.createdAt))}
            </time>
          </div>
          {i ===
            events.findIndex((a) => !a.reason && a.status !== "Exception") && (
            <span className="latest-mark">Latest</span>
          )}
        </li>
      ))}
    </ol>
  );
}
export function Empty({
  message,
  href,
  label,
}: {
  message: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="empty">
      <Package size={28} />
      <p>{message}</p>
      {href && (
        <Link className="button secondary" href={href}>
          {label}
          <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
export function CopyButton({
  value,
  label,
}: {
  value: string;
  label?: string;
}) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied");
    } catch {
      setMessage("Copy unavailable");
    }
  }
  return (
    <button
      type="button"
      className={
        label ? "button secondary copy-button" : "icon-button copy-button"
      }
      title={message || label || "Copy tracking number"}
      aria-label={message || label || "Copy tracking number"}
      onClick={copy}
    >
      {message === "Copied" ? <Check size={16} /> : <Copy size={16} />}{" "}
      {label ? message || label : null}
      <span className="sr-only" aria-live="polite">
        {message}
      </span>
    </button>
  );
}
const progress = [
  { label: "Label created", Icon: Package },
  { label: "In transit", Icon: ScanLine },
  { label: "Out for delivery", Icon: Truck },
  { label: "Delivered", Icon: PackageCheck },
];
export function ShipmentProgress({ status }: { status: string }) {
  const index =
    status === "Delivered"
      ? 3
      : status === "Out for delivery"
        ? 2
        : ["In transit", "At facility"].includes(status)
          ? 1
          : ["Label created", "Picked up"].includes(status)
            ? 0
            : -1;
  return (
    <div className="progress-wrap">
      {index < 0 ? (
        <p className="notice">
          <AlertCircle size={17} />{" "}
          {status === "Delivery attempted"
            ? "Delivery needs attention. Check the latest scan below."
            : "Parcel returned. Check the latest scan below."}
        </p>
      ) : (
        <ol className="shipment-progress">
          {progress.map(({ label, Icon }, i) => (
            <li
              className={i <= index ? "step-done" : "step-future"}
              key={label}
              aria-current={i === index ? "step" : undefined}
            >
              <span className="step-node">
                {i < index ? <Check size={18} /> : <Icon size={19} />}
              </span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
