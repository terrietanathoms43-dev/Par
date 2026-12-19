// Parcel lifecycle and role rules, independent of database and UI.
export const statuses = [
  "Registered",
  "Received",
  "In transit",
  "At facility",
  "Out for delivery",
  "Delivered",
  "Exception",
  "Returned",
] as const;
export type Status = (typeof statuses)[number];
export type Role = "admin" | "operations" | "support";
export const transitions: Record<Status, Status[]> = {
  Registered: ["Received", "Exception"],
  Received: ["In transit", "At facility", "Exception"],
  "In transit": ["At facility", "Exception"],
  "At facility": ["In transit", "Out for delivery", "Exception"],
  "Out for delivery": ["Delivered", "Exception"],
  Delivered: [],
  Exception: ["In transit", "At facility", "Out for delivery", "Returned"],
  Returned: [],
};
export const issueTypes = [
  "Failed delivery",
  "Delay",
  "Damaged parcel",
  "Missing parcel",
  "Incorrect address",
  "Other",
] as const;
export const canScan = (role: Role) =>
  role === "admin" || role === "operations";
export const canResolve = (role: Role) =>
  role === "admin" || role === "support";
export const canTransition = (from: Status, to: Status) =>
  transitions[from].includes(to);
export const trackFormat = /^PQ-[0-9A-F]{24}$/;
export const tone = (status: string) =>
  ["Delivered", "Resolved"].includes(status)
    ? "green"
    : ["Exception", "Open"].includes(status)
      ? "red"
      : ["Out for delivery", "In progress"].includes(status)
        ? "amber"
        : ["In transit", "At facility", "Received"].includes(status)
          ? "blue"
          : "gray";
export function formatDate(value: Date | string | number) {
  return new Intl.DateTimeFormat("en-JM", {
    dateStyle: "medium",
    timeZone: "America/Jamaica",
  }).format(new Date(value));
}
