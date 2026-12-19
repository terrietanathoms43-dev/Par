"use client";

import {useTheme} from "next-themes";
import {Sun,Moon,Package,CheckCircle2,Clock,Truck,AlertCircle,MapPin,Box,ArrowRight} from "lucide-react";
import Link from "next/link";
import {tone} from "@/lib/domain";
export function Brand(){return <Link href="/" className="brand"><span className="brand-icon"><Package size={21}/></span><span>Parcel<span className="brand-iq">IQ</span></span></Link>}
export function ThemeToggle(){const {resolvedTheme,setTheme}=useTheme();return <button className="icon-button" aria-label="Toggle dark mode" title="Toggle dark mode" onClick={()=>setTheme(resolvedTheme==="dark"?"light":"dark")}><span className="light-icon"><Moon size={18}/></span><span className="dark-icon"><Sun size={18}/></span></button>}
export function Badge({status}:{status:string}){const color=tone(status);return <span className={"badge "+color}><i/>{status}</span>}
export function StatusIcon({status}:{status:string}){const I=status==="Delivered"?CheckCircle2:status==="Exception"?AlertCircle:status==="In transit"||status==="Out for delivery"?Truck:status==="At facility"?MapPin:status==="Registered"?Box:Clock;return <span className={"status-icon "+tone(status)}><I size={18}/></span>}
export function Timeline({events}:{events:{status:string;facility:string;createdAt:Date|string;note?:string}[]}){return <ol className="timeline">{events.map((e,i)=><li key={i}><StatusIcon status={e.status}/><div><strong>{e.status}</strong><p className="muted">{e.facility}{e.note?" · "+e.note:""}</p><time>{new Intl.DateTimeFormat("en-JM",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Jamaica"}).format(new Date(e.createdAt))}</time></div></li>)}</ol>}
export function Empty({message,href,label}:{message:string;href?:string;label?:string}){return <div className="empty"><Package size={28}/><p>{message}</p>{href&&<Link className="button secondary" href={href}>{label}<ArrowRight size={15}/></Link>}</div>}
