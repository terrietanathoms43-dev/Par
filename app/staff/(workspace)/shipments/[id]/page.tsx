import Image from "next/image";
import Link from "next/link";
import {notFound} from "next/navigation";
import QRCode from "qrcode";
import {ArrowLeft,ScanLine} from "lucide-react";
import {requireViewer} from "@/lib/viewer";
import {shipmentDetail} from "@/lib/dal";
import {Badge,Timeline} from "@/components/ui";
import {PrintLabel} from "@/components/forms";
import {canScan,formatDate} from "@/lib/domain";
export default async function Detail({params}:{params:Promise<{id:string}>}){const v=await requireViewer();const found=await shipmentDetail(v,(await params).id);if(!found)notFound();const {parcel,timeline}=found;const qr=await QRCode.toDataURL(parcel.tracking,{width:200,margin:2});return <><Link href="/staff/shipments" className="inline-link back"><ArrowLeft size={16}/> Shipments</Link><div className="page-heading"><div><h1 className="mono">{parcel.tracking}</h1><p className="muted">{parcel.description} · {parcel.destination}</p></div>{canScan(v.role)&&<Link className="button primary" href={"/staff/scan?tracking="+parcel.tracking}><ScanLine size={18}/> Record scan</Link>}</div><div className="detail-grid"><section className="panel"><div className="panel-head"><h2>Shipment timeline</h2><Badge status={parcel.status}/></div><div className="panel-body"><p className="muted">Latest facility: {parcel.facility} · Updated {formatDate(parcel.updatedAt)}</p><Timeline events={timeline}/></div></section><section className="panel label-panel"><div className="panel-head"><h2>Parcel label</h2></div><div className="panel-body label-content">{/* Printable QR is generated from the tracking identifier only. */}<Image unoptimized src={qr} alt={"QR code for "+parcel.tracking} width={200} height={200}/><strong className="mono">{parcel.tracking}</strong><p>{parcel.destination}</p><PrintLabel/><Link className="inline-link" href={"/?tracking="+parcel.tracking}>View public tracking</Link></div></section></div></>}
