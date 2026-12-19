"use client";
import {usePathname} from "next/navigation";
import Link from "next/link";
import {LayoutDashboard,Package,ScanLine,LifeBuoy,LogOut,HelpCircle,ExternalLink} from "lucide-react";
import {Brand,ThemeToggle} from "./ui";
import {signOut} from "@/actions/parcel";
import type {Viewer} from "@/lib/viewer";
const nav=[{href:"/staff",label:"Overview",icon:LayoutDashboard},{href:"/staff/shipments",label:"Shipments",icon:Package},{href:"/staff/scan",label:"Scan parcel",icon:ScanLine},{href:"/staff/issues",label:"Issues",icon:LifeBuoy}];
export function Shell({viewer,children}:{viewer:Viewer;children:React.ReactNode}){
 const path=usePathname();const links=nav.filter(x=>x.href!=="/staff/scan"||viewer.role!=="support").map(x=><Link key={x.href} href={x.href} className={(x.href==="/staff"?path===x.href:path.startsWith(x.href))?"nav-link active":"nav-link"}><x.icon size={19}/><span>{x.label}</span></Link>);
 return <div className="app-shell"><aside className="sidebar"><Brand/><div className="workspace-name"><div className="workspace-icon"><Package size={17}/></div><div><strong>Parcel operations</strong><small>Demo workspace</small></div></div><nav>{links}</nav><div className="side-bottom"><Link className="nav-link" href="/"><ExternalLink size={17}/> Public tracking</Link><Link className="nav-link" href="/staff/issues"><HelpCircle size={17}/> Delivery support</Link><div className="user-box"><div className="avatar">{viewer.name.split(" ").map(x=>x[0]).join("")}</div><div><strong>{viewer.name}</strong><small>{viewer.role}</small></div><form action={signOut}><button aria-label="Sign out" className="icon-button"><LogOut size={16}/></button></form></div></div></aside><div className="content-area"><header className="workspace-header"><div className="mobile-brand"><Brand/></div><div className="breadcrumbs">Workspace <span>/</span> {nav.find(x=>x.href===path)?.label??"Shipment details"}</div><div className="row"><span className="demo-tag">Demo</span><ThemeToggle/><form className="mobile-only" action={signOut}><button className="icon-button" aria-label="Sign out"><LogOut size={17}/></button></form></div></header><main className="workspace-main">{children}</main></div><nav className="mobile-nav">{links}</nav></div>
}
