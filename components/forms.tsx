"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, ScanLine, Plus, ArrowRight } from "lucide-react";
import {
  registerParcel,
  captureScan,
  createIssue,
  updateIssue,
  changeAccess,
  type Result,
} from "@/actions/parcel";
import { statuses, issueTypes } from "@/lib/domain";
const initial: Result = { ok: false, message: "" };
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
      placeholder="Public facility name"
      autoComplete="off"
    />
  );
}
export function RegisterForm({
  initialRequestId,
}: {
  initialRequestId: string;
}) {
  const [result, action, pending] = useActionState(registerParcel, initial);
  const [key, setKey] = useState(initialRequestId);
  return (
    <form
      action={(f) => {
        f.set("requestId", key);
        action(f);
        setKey(crypto.randomUUID());
      }}
      className="form"
    >
      <label>
        Parcel description
        <input
          name="description"
          placeholder="Contents or parcel reference"
          required
          maxLength={100}
        />
      </label>
      <label>
        Destination
        <input
          name="destination"
          placeholder="Town or destination"
          required
          maxLength={100}
        />
      </label>
      <label>
        Initial facility (visible in tracking)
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
  tracking = "",
  initialRequestId,
}: {
  tracking?: string;
  initialRequestId: string;
}) {
  const [result, action, pending] = useActionState(captureScan, initial);
  const [code, setCode] = useState(tracking);
  const [requestId, setRequestId] = useState(initialRequestId);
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
              if (/^PQ-[0-9A-F]{24}$/i.test(raw)) setCode(raw.toUpperCase());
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
    <form
      action={(form) => {
        form.set("requestId", requestId);
        action(form);
        setRequestId(crypto.randomUUID());
      }}
      className="form"
    >
      <label>
        Tracking number
        <div className="input-group">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            name="tracking"
            placeholder="PQ-…"
            required
          />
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
        </div>
      </label>
      {camera && <video ref={video} className="scan-video" playsInline muted />}
      {cameraError && <p className="notice">{cameraError}</p>}
      <label>
        New milestone
        <select name="status" defaultValue="Received" required>
          {statuses
            .filter((x) => x !== "Registered")
            .map((x) => (
              <option key={x}>{x}</option>
            ))}
        </select>
      </label>
      <label>
        Facility (visible in tracking)
        <Facility />
      </label>
      <label>
        Notes (required for an exception)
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
  const [result, action, pending] = useActionState(createIssue, initial);
  const [key, setKey] = useState(initialRequestId);
  return (
    <form
      className="form"
      action={(f) => {
        f.set("requestId", key);
        action(f);
        setKey(crypto.randomUUID());
      }}
    >
      <label>
        Tracking number
        <input
          name="tracking"
          placeholder="PQ-…"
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
  id,
  status,
  initialRequestId,
}: {
  id: string;
  status: string;
  initialRequestId: string;
}) {
  const [result, action, pending] = useActionState(updateIssue, initial);
  const [key, setKey] = useState(initialRequestId);
  return (
    <form
      className="form case-form"
      action={(f) => {
        f.set("requestId", key);
        action(f);
        setKey(crypto.randomUUID());
      }}
    >
      <input type="hidden" name="id" value={id} />
      <label>
        Action
        <select name="action" key={status}>
          {status === "Resolved" ? (
            <option value="reopen">Reopen case</option>
          ) : (
            <>
              <option value="assign">Assign to me</option>
              <option value="note">Add internal note</option>
              <option value="resolve">Resolve case</option>
            </>
          )}
        </select>
      </label>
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
