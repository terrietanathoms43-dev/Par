// Parcel lifecycle and role rules, independent of database and UI.
export const statuses = [
  "Label created",
  "Picked up",
  "In transit",
  "Out for delivery",
  "Delivery attempted",
  "Delivered",
  "Returned",
] as const;
export type Status = (typeof statuses)[number];
export type Role = "admin" | "operations" | "support";
export const transitions: Record<Status, Status[]> = {
  "Label created": ["Picked up"],
  "Picked up": ["In transit"],
  "In transit": ["In transit", "Out for delivery", "Returned"],
  "Out for delivery": ["Delivered", "Delivery attempted"],
  "Delivery attempted": ["Out for delivery", "Returned"],
  Delivered: [],
  Returned: [],
};
export const legacyStatus = (s: string) =>
  s === "Registered"
    ? "Label created"
    : s === "Received"
      ? "Picked up"
      : s === "At facility"
        ? "In transit"
        : s;
export const issueTypes = [
  "Failed delivery",
  "Delayed",
  "Damaged",
  "Lost",
  "Address problem",
  "Other",
] as const;
export function validDate(s: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export const canScan = (role: Role) =>
  role === "admin" || role === "operations";
export const canResolve = (role: Role) =>
  role === "admin" || role === "support";
export const canTransition = (from: Status, to: Status) =>
  transitions[from].includes(to);
export { validTracking } from "./number.mjs";
export const tone = (status: string) =>
  ["Delivered", "Resolved"].includes(status)
    ? "green"
    : ["Delivery attempted", "Open"].includes(status)
      ? "red"
      : ["Out for delivery", "Investigating"].includes(status)
        ? "amber"
        : ["In transit", "Picked up"].includes(status)
          ? "blue"
          : "gray";
export function formatDate(value: Date | string | number) {
  return new Intl.DateTimeFormat("en-JM", {
    dateStyle: "medium",
    timeZone: "America/Jamaica",
  }).format(new Date(value));
}
