import Link from "next/link";
export function Pager({
  base,
  page,
  pages,
  params,
}: {
  base: string;
  page: number;
  pages: number;
  params: Record<string, string | undefined>;
}) {
  if (pages <= 1 && page === 1) return null;
  function url(number: number) {
    const query = new URLSearchParams();
    for (const key of [
      "q",
      "status",
      "facility",
      "case",
      "date",
      "category",
      "priority",
      "assignee",
    ]) {
      const value = params[key];
      if (typeof value === "string" && value) query.set(key, value);
    }
    query.set("page", String(number));
    return base + "?" + query.toString();
  }
  return (
    <nav className="row justify pager" aria-label="Results">
      {page > 1 ? (
        <Link
          className="button secondary"
          href={url(Math.max(1, Math.min(pages, page - 1)))}
        >
          Previous
        </Link>
      ) : (
        <span />
      )}
      <span className="muted">
        Page {page} of {Math.max(1, pages)}
      </span>
      {page < pages ? (
        <Link className="button secondary" href={url(page + 1)}>
          Next
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
