"use client";
import { logoutPassword } from "@/actions/staff";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  ScanLine,
  LifeBuoy,
  LogOut,
  ExternalLink,
  ChevronDown,
  Search,
  Users,
} from "lucide-react";
import { Brand, ThemeToggle } from "./ui";

import type { Viewer } from "@/lib/viewer";
const nav = [
  { href: "/staff", label: "Overview", icon: LayoutDashboard },
  { href: "/staff/shipments", label: "Shipments", icon: Package },
  { href: "/staff/scan", label: "Scan", icon: ScanLine },
  { href: "/staff/issues", label: "Issues", icon: LifeBuoy },
  { href: "/staff/team", label: "Team", icon: Users },
];
export function Shell({
  viewer,
  children,
  signOut,
}: {
  viewer: Viewer;
  signOut: string;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const links = nav
    .filter(
      (x) =>
        (x.href !== "/staff/scan" || viewer.role !== "support") &&
        (x.href !== "/staff/team" || viewer.role === "admin"),
    )
    .map((x) => {
      const active =
        x.href === "/staff" ? path === x.href : path.startsWith(x.href);
      return (
        <Link
          key={x.href}
          href={x.href}
          aria-current={active ? "page" : undefined}
          className={
            "nav-link" +
            (active ? " active" : "") +
            (x.href === "/staff/scan" ? " nav-scan" : "")
          }
        >
          <x.icon size={20} />
          <span>{x.label}</span>
        </Link>
      );
    });
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-name">
          <div className="workspace-icon">
            <Package size={18} />
          </div>
          <div>
            <strong>Parcel operations</strong>
          </div>
        </div>
        <nav aria-label="Staff navigation">{links}</nav>
        <div className="side-bottom">
          <div className="sidebar-decor" aria-hidden="true">
            <Package size={62} />
            <span />
            <TruckMark />
          </div>
          <Link className="nav-link" href="/">
            <ExternalLink size={17} /> Public tracking
          </Link>
          <div className="user-box">
            <div className="avatar">
              {viewer.name
                .split(" ")
                .slice(0, 2)
                .map((x) => x[0])
                .join("")}
            </div>
            <div>
              <strong>{viewer.name}</strong>
              <small>{viewer.role}</small>
            </div>
            {viewer.id.startsWith("sb:") ? (
              <form action={logoutPassword}>
                <button className="icon-button" aria-label="Sign out">
                  <LogOut size={16} />
                </button>
              </form>
            ) : (
              <a
                href={signOut}
                target="_top"
                aria-label="Sign out"
                className="icon-button"
              >
                <LogOut size={16} />
              </a>
            )}
          </div>
        </div>
      </aside>
      <div className="content-area">
        <header className="workspace-header">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="breadcrumbs">
            {nav.find((x) => x.href === path)?.label ?? "Shipment details"}
          </div>
          <div className="row header-actions">
            <Link className="button header-search" href="/staff/shipments">
              <Search size={17} />
              <span>Find a shipment</span>
            </Link>
            <ThemeToggle />
            <details className="mobile-profile">
              <summary aria-label="Account menu">
                <span className="avatar">
                  {viewer.name
                    .split(" ")
                    .slice(0, 2)
                    .map((x) => x[0])
                    .join("")}
                </span>
                <ChevronDown size={12} />
              </summary>
              <div className="account-menu">
                <strong>{viewer.name}</strong>
                <small>{viewer.role}</small>
                <Link href="/">Public tracking</Link>
                {viewer.id.startsWith("sb:") ? (
                  <form action={logoutPassword}>
                    <button className="button secondary">Sign out</button>
                  </form>
                ) : (
                  <a href={signOut} target="_top" className="button secondary">
                    <LogOut size={16} /> Sign out
                  </a>
                )}
              </div>
            </details>
          </div>
        </header>
        <main className="workspace-main">{children}</main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {links}
      </nav>
    </div>
  );
}
function TruckMark() {
  return <ScanLine size={30} />;
}
