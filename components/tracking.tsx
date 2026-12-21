import Image from "next/image";
import Link from "next/link";

import {
  ArrowUpRight,
  Search,
  Package,
  Truck,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  ScanLine,
  Headphones,
  ArrowLeft,
} from "lucide-react";
import {
  Brand,
  ThemeToggle,
  Badge,
  Timeline,
  ShipmentProgress,
  CopyButton,
} from "@/components/ui";
import { formatDate } from "@/lib/domain";
const messages: Record<string, string> = {
  "Label created": "The sender has prepared your label. Collection is next.",
  "Picked up": "The courier has collected your parcel.",
  "In transit": "Your parcel is moving between facilities.",
  "Out for delivery": "Your parcel is with the courier for delivery.",
  "Delivery attempted":
    "The courier tried to deliver your parcel. Check back for the next update.",
  Returned: "Your parcel was sent back to the sender.",
  Delivered: "Your parcel has been delivered.",
};
export type PublicResult =
  | {
      tracking: string;
      status: string;
      facility: string;
      updatedAt: number;
      needsAttention?: boolean;
      eta?: string | null;
      timeline: { status: string; facility: string; createdAt: number }[];
    }
  | null
  | "limited"
  | "error"
  | "loading";
export function TrackingForm({
  lookup = "",
  onTrack,
}: {
  lookup?: string;
  onTrack?: (code: string) => void;
}) {
  return (
    <form
      className="track-form"
      action="/"
      onSubmit={
        onTrack
          ? (e) => {
              e.preventDefault();
              onTrack(
                String(new FormData(e.currentTarget).get("tracking") ?? ""),
              );
            }
          : undefined
      }
    >
      <label htmlFor="tracking">Tracking number</label>
      <div className="track-input">
        <Search size={20} />
        <input
          id="tracking"
          name="tracking"
          placeholder="Enter your tracking number"
          defaultValue={lookup}
          required
          maxLength={40}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
        />
        <button className="button primary" type="submit">
          Track
        </button>
      </div>
    </form>
  );
}

export function TrackingPage({
  lookup,
  result,
  accountNav,
  accountHint,
  onTrack,
}: {
  accountNav?: React.ReactNode;
  accountHint?: React.ReactNode;
  onTrack?: (code: string) => void;
  lookup: string;
  result: PublicResult;
}) {
  return (
    <div className="public-page">
      <header className="public-header">
        <Brand />
        <div className="public-nav">
          <Link href="/" className="public-nav-link">
            Track a parcel
          </Link>
          <Link href="/staff/sign-in" className="public-nav-link">
            Staff portal <ArrowUpRight size={14} />
          </Link>
          {accountNav}
          <ThemeToggle />
        </div>
      </header>
      <main className="public-main">
        <div style={{display:"flex", justifyContent:"flex-end", padding:"8px 0"}}><a href="https://parceliq.terrietanathoms43.chatgpt.site/staff/sign-in" className="customer-link">Staff login <ArrowUpRight size={14} /></a></div>
        {lookup ? (
          <section className="tracking-layout">
            <div className="tracking-top">
              <Link href="/" className="inline-link">
                <ArrowLeft size={16} /> Track another parcel
              </Link>
              <TrackingForm key={lookup} lookup={lookup} onTrack={onTrack} />
            </div>
            {result === "loading" ? (
              <section className="panel no-tracking" role="status">
                Looking up your parcel…
              </section>
            ) : result === "error" ? (
              <section className="panel no-tracking">
                <h1>Tracking is temporarily unavailable</h1>
                <p>Try again in a moment.</p>
              </section>
            ) : result === "limited" ? (
              <section className="panel no-tracking">
                <h1>Too many tracking requests</h1>
                <p>Try again in one minute.</p>
              </section>
            ) : result ? (
              <>
                {accountHint}
                <section className="tracking-ticket panel">
                  <div className="ticket-head">
                    <div>
                      <p className="ticket-overline">Shipment</p>
                      <div className="tracking-id">
                        <h1>{result.tracking}</h1>
                        <CopyButton value={result.tracking} />
                      </div>
                    </div>
                    <Badge status={result.status} />
                  </div>
                  <div className="ticket-current">
                    <div className="ticket-icon">
                      <Truck size={35} strokeWidth={1.6} />
                    </div>
                    <div>
                      <h2>{result.status}</h2>
                      <p>{messages[result.status]}</p>
                      <p>
                        <MapPin size={15} /> {result.facility} <span>·</span>{" "}
                        {formatDate(result.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="parcel-updates">
                    {result.status === "Delivered" ? (
                      <div className="feedback success">
                        Delivered on{" "}
                        {new Date(result.updatedAt).toLocaleString("en-JM", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "America/Jamaica",
                        })}{" "}
                        (Jamaica)
                      </div>
                    ) : result.status !== "Returned" && result.eta ? (
                      <strong>
                        Estimated delivery ·{" "}
                        {formatDate(result.eta + "T12:00:00-05:00")}
                      </strong>
                    ) : null}
                    {result.needsAttention && (
                      <p className="notice" role="status">
                        The courier is reviewing a delivery issue. Your latest
                        scan is shown above.
                      </p>
                    )}
                  </div>
                  <ShipmentProgress status={result.status} />
                  <details className="parcel-fold">
                    <summary>Parcel details</summary>
                    <p>First scan · {result.timeline.at(-1)?.facility}</p>
                    <p>Latest scan · {result.facility}</p>
                    <p>All times shown in Jamaica time.</p>
                  </details>
                </section>
                <div className="tracking-details">
                  <section className="panel timeline-panel">
                    <div className="panel-head">
                      <h2>Shipment history</h2>
                      <span className="muted">
                        {result.timeline.length}{" "}
                        {result.timeline.length === 1 ? "update" : "updates"}
                      </span>
                    </div>
                    <div className="panel-body">
                      <Timeline events={result.timeline} />
                    </div>
                  </section>
                  <aside className="panel tracking-help">
                    <div className="help-icon">
                      <Headphones size={24} />
                    </div>
                    <h2>Need help with your delivery?</h2>
                    <p>
                      Keep your tracking number handy when contacting the
                      courier. Delivery staff can use it to investigate a
                      delivery issue.
                    </p>
                    <CopyButton
                      value={result.tracking}
                      label="Copy tracking number"
                    />
                  </aside>
                </div>
              </>
            ) : (
              <section className="panel no-tracking">
                <div className="help-icon">
                  <Package size={30} />
                </div>
                <h1>Parcel not found</h1>
                <p>Double-check your tracking number and try again.</p>
                <Link href="/" className="button secondary">
                  Track another parcel
                </Link>
              </section>
            )}
          </section>
        ) : (
          <>
            <section className="hero">
              <div className="hero-copy">
                <h1>
                  Good things
                  <br />
                  are <em>on the way.</em>
                </h1>
                <p>
                  Follow your parcel from its first scan to your doorstep. All
                  the updates you need, in one place.
                </p>
                <div className="tracking-widget">
                  <TrackingForm onTrack={onTrack} />
                </div>
                {accountHint}
                <div className="hero-trust">
                  <ShieldCheck size={17} /> Your personal delivery information
                  stays private.
                </div>
              </div>
              <div className="hero-image">
                <Image
                  fill
                  unoptimized
                  src="/parcel-hero.webp"
                  alt="Freshly packed parcels ready for delivery at a courier depot"
                  fetchPriority="high"
                  className="hero-photo"
                />
                <div className="photo-caption">
                  <div className="photo-icon">
                    <Package size={22} />
                  </div>
                  <div>
                    <strong>Track every milestone</strong>
                    <small>From registration to delivery</small>
                  </div>
                  <CheckCircle2 size={20} className="photo-check" />
                </div>
              </div>
            </section>
            <section className="milestone-strip" aria-label="Parcel journey">
              <div>
                <span className="milestone-icon">
                  <Package size={21} />
                </span>
                <strong>Label created</strong>
                <small>Parcel enters the system</small>
              </div>
              <div>
                <span className="milestone-icon">
                  <ScanLine size={21} />
                </span>
                <strong>Scanned</strong>
                <small>Updates at each facility</small>
              </div>
              <div>
                <span className="milestone-icon">
                  <Truck size={21} />
                </span>
                <strong>In transit</strong>
                <small>Moving to its destination</small>
              </div>
              <div>
                <span className="milestone-icon">
                  <CheckCircle2 size={21} />
                </span>
                <strong>Delivered</strong>
                <small>Journey completed</small>
              </div>
            </section>
          </>
        )}
      </main>
      <footer className="public-footer">
        <Brand />
        <Link href="/staff/sign-in">
          Staff portal <ArrowUpRight size={14} />
        </Link>
      </footer>
    </div>
  );
}
