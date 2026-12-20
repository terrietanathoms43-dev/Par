"use client";
import {
  startTransition,
  type FormEvent,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { Camera, ScanLine, Plus, ArrowRight } from "lucide-react";
import {
  registerParcel,
  captureScan,
  voidScan,
  createIssue,
  updateIssue,
  changeAccess,
  type Result,
} from "@/actions/parcel";
import { statuses, issueTypes, validTracking } from "@/lib/domain";
const initial: Result = { ok: false, message: "" };

// React resets uncontrolled fields whenever a form action resolves, including
// validation errors. Submit explicitly and clear only a confirmed write.
function useStaffForm(
  write: (previous: Result, data: FormData) => Promise<Result>,
  initialKey?: string,
) {
  const key = useRef(initialKey);
  const form = useRef<HTMLFormElement | null>(null);
  const locked = useRef(false);
  const [result, dispatch, pending] = useActionState(
    async (previous: Result, data: FormData) => {
      try {
        const result = await write(previous, data);
        if (result.ok) {
          form.current?.reset();
          key.current = undefined;
        }
        return result;
      } finally {
        locked.current = false;
      }
    },
    initial,
  );
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const data = new FormData(event.currentTarget);
    key.current ??= crypto.randomUUID();
    data.set("requestId", key.current);
    form.current = event.currentTarget;
    locked.current = true;
    startTransition(() => dispatch(data));
  }
  return { result, onSubmit, pending };
}
function Feedback({ result }: { result: Result }) {
  return result.message ? (
    <div
      role="status"
      className={result.ok ? "feedback success" : "feedback error"}
    >
      {result.message}
      {result.id && (
        <Link href={"/staff/shipments/" + result.id}>
          {" "}
          Open shipment <ArrowRight size={14} />
        </Link>
      )}
      {result.tracking && <p className="mono">{result.tracking}</p>}
    </div>
  ) : null;
}
function Facility() {
  return (
    <input
      name="facility"
      required
      minLength={2}
      maxLength={100}
      placeholder="City or region only"
      autoComplete="off"
    />
  );
}
export function RegisterForm({
  initialRequestId,
}: {
  initialRequestId: string;
}) {
  const { result, onSubmit, pending } = useStaffForm(
    registerParcel,
    initialRequestId,
  );
  return (
    <form method="post" onSubmit={onSubmit} className="form">
      <label>
        Parcel description
        <input
          name="description"
          minLength={2}
          placeholder="Contents or parcel reference"
          required
          maxLength={100}
        />
      </label>
      <label>
        Sender name
        <input required name="sender" maxLength={100} />
      </label>
      <label>
        Recipient name
        <input required name="recipient" maxLength={100} />
      </label>
      <label>
        Destination parish or region
        <input required name="region" maxLength={100} />
      </label>
      <label>
        Full delivery address
        <textarea required minLength={3} name="address" maxLength={300} />
      </label>
      <label>
        Estimated delivery (optional)
        <input type="date" name="eta" />
      </label>
      <label>
        Destination city or town
        <input
          name="destination"
          minLength={2}
          placeholder="Town or destination"
          required
          maxLength={100}
        />
      </label>
      <label>
        Origin city or region (public)
        <Facility />
      </label>
      <button disabled={pending} className="button primary">
        <Plus size={16} />
        {pending ? "Registering…" : "Register parcel"}
      </button>
      <Feedback result={result} />
    </form>
  );
}
type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};
export function ScanForm({
  lockedTracking = false,
  tracking = "",
  initialRequestId,
}: {
  tracking?: string;
  lockedTracking?: boolean;
  initialRequestId: string;
}) {
  const { result, onSubmit, pending } = useStaffForm(
    captureScan,
    initialRequestId,
  );
  const [code, setCode] = useState(tracking);
  const [cameraError, setCameraError] = useState("");
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  useEffect(() => {
    if (!camera) return;
    let closed = false;
    let timer: ReturnType<typeof setInterval>;
    const start = async () => {
      try {
        const Detector = (
          window as unknown as {
            BarcodeDetector?: new (options: {
              formats: string[];
            }) => BarcodeDetectorInstance;
          }
        ).BarcodeDetector;
        const detector = Detector
          ? new Detector({ formats: ["qr_code"] })
          : null;
        const decode = detector ? null : (await import("jsqr")).default;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (closed) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        if (video.current) {
          video.current.srcObject = media;
          await video.current.play();
        }
        if (closed) return;
        timer = setInterval(async () => {
          try {
            if (!video.current) return;
            let raw = "";
            if (detector)
              raw = (await detector.detect(video.current))[0]?.rawValue || "";
            else if (ctx && decode && video.current.videoWidth) {
              const width = (canvas.width = Math.min(
                800,
                video.current.videoWidth,
              ));
              const height = (canvas.height = Math.round(
                (width * video.current.videoHeight) / video.current.videoWidth,
              ));
              ctx.drawImage(video.current, 0, 0, width, height);
              raw =
                decode(
                  ctx.getImageData(0, 0, width, height).data,
                  width,
                  height,
                )?.data || "";
            }
            if (raw && !closed) {
              if (validTracking(raw.toUpperCase())) setCode(raw.toUpperCase());
              else
                setCameraError(
                  "This QR code is not a ParcelIQ tracking number.",
                );
              setCamera(false);
            }
          } catch {}
        }, 300);
      } catch (e) {
        if (!closed) {
          setCameraError(e instanceof Error ? e.message : "Camera unavailable");
          setCamera(false);
        }
      }
    };
    void start();
    return () => {
      closed = true;
      clearInterval(timer);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, [camera]);
  return (
    <form method="post" onSubmit={onSubmit} className="form">
      <label>
        Tracking number
        <div className="input-group">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            name="tracking"
            readOnly={!!lockedTracking}
            placeholder="PIQ…"
            required
          />
          {!lockedTracking && (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setCameraError("");
                setCamera(!camera);
              }}
            >
              <Camera size={17} />
              {camera ? "Close" : "Camera"}
            </button>
          )}
        </div>
      </label>
      {camera && <video ref={video} className="scan-video" playsInline muted />}
      {cameraError && <p className="notice">{cameraError}</p>}
      <label>
        New milestone
        <select name="status" defaultValue="Picked up" required>
          {statuses
            .filter((x) => x !== "Label created")
            .map((x) => (
              <option key={x}>{x}</option>
            ))}
        </select>
      </label>
      <label>
        Scan city or region (public)
        <Facility />
      </label>
      <label>
        Time of scan (Jamaica, optional)
        <input type="datetime-local" name="occurredAt" step="1" />
        <small className="muted">Leave blank to record the current time.</small>
      </label>
      <label>
        Internal notes (optional)
        <textarea
          name="note"
          placeholder="Reason or relevant details"
          maxLength={500}
        />
      </label>
      <button disabled={pending} className="button primary">
        <ScanLine size={18} />
        {pending ? "Recording…" : "Record scan"}
      </button>
      <Feedback result={result} />
    </form>
  );
}
export function IssueForm({
  tracking,
  initialRequestId,
}: {
  tracking: string;
  initialRequestId: string;
}) {
  const { result, onSubmit, pending } = useStaffForm(
    createIssue,
    initialRequestId,
  );
  return (
    <form className="form" method="post" onSubmit={onSubmit}>
      <label>
        Tracking number
        <input
          name="tracking"
          placeholder="PIQ…"
          defaultValue={tracking}
          required
        />
      </label>
      <label>
        Issue type
        <select name="type">
          {issueTypes.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Priority
        <select name="priority" defaultValue="Normal">
          <option>Low</option>
          <option>Normal</option>
          <option>High</option>
        </select>
      </label>
      <label>
        Description
        <textarea name="description" required maxLength={500} />
      </label>
      <button className="button primary" disabled={pending}>
        Open issue
      </button>
      <Feedback result={result} />
    </form>
  );
}
export function CaseForm({
  team,
  id,
  status,
  initialRequestId,
}: {
  id: string;
  status: string;
  team: { id: string; name: string }[];
  initialRequestId: string;
}) {
  const { result, onSubmit, pending } = useStaffForm(
    updateIssue,
    initialRequestId,
  );
  const [mode, setMode] = useState("assign");
  return (
    <form className="form case-form" method="post" onSubmit={onSubmit}>
      <input type="hidden" name="id" value={id} />
      <label>
        Action
        <select
          name="action"
          value={status === "Resolved" ? "reopen" : mode}
          key={status}
          onChange={(e) => setMode(e.target.value)}
        >
          {status === "Resolved" ? (
            <option value="reopen">Reopen case</option>
          ) : (
            <>
              <option value="assign">Assign and investigate</option>
              <option value="note">Add internal note</option>
              <option value="resolve">Resolve case</option>
            </>
          )}
        </select>
      </label>
      {mode === "assign" && status !== "Resolved" && (
        <label>
          Assign to
          <select name="assignee">
            <option value="">Myself</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Note or resolution
        <textarea
          name="note"
          placeholder="Describe the outcome"
          maxLength={500}
        />
      </label>
      <button className="button primary" disabled={pending}>
        Save case update
      </button>
      <Feedback result={result} />
    </form>
  );
}
export function PrintLabel() {
  return (
    <button className="button secondary" onClick={() => window.print()}>
      Print label
    </button>
  );
}

export function AccessForm({ id, role }: { id: string; role: string }) {
  const [result, action, pending] = useActionState(changeAccess, initial);
  return (
    <form action={action} className="access-form">
      <input name="id" type="hidden" value={id} />
      <select
        name="role"
        aria-label="Staff role"
        required
        defaultValue={role === "pending" ? "" : role}
      >
        <option disabled value="">
          Select access
        </option>
        <option value="operations">Operations</option>
        <option value="support">Support</option>
        <option value="disabled">Disable access</option>
      </select>
      <button className="button secondary" disabled={pending}>
        Save access
      </button>
      <Feedback result={result} />
    </form>
  );
}

export function VoidForm({
  tracking,
  options,
}: {
  tracking: string;
  options: { id: string; label: string }[];
}) {
  const { result, onSubmit, pending } = useStaffForm(voidScan);
  return (
    <details className="parcel-fold">
      <summary>Correct a scan</summary>
      <form className="form" method="post" onSubmit={onSubmit}>
        <input type="hidden" name="tracking" value={tracking} />
        <label>
          Scan to void
          <select name="eventId" required defaultValue="">
            <option disabled value="">
              Choose a scan
            </option>
            {options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Reason for correction
          <textarea name="reason" required maxLength={500} />
        </label>
        <small>
          Staff keep the original scan and reason. Customers see the corrected
          timeline.
        </small>
        <button disabled={pending} className="button secondary">
          Void selected scan
        </button>
        <Feedback result={result} />
      </form>
    </details>
  );
}
