// Staff queries must always include the organisation boundary.
import {and,desc,eq} from "drizzle-orm";
import {getDB} from "@/db";
import {shipments,events,issues,activity} from "@/db/schema";
import type {Viewer} from "./viewer";
import {trackFormat} from "./domain";
export async function listShipments(v:Viewer){const db=await getDB();return db.select().from(shipments).where(eq(shipments.orgId,v.orgId)).orderBy(desc(shipments.updatedAt));}
export async function shipmentDetail(v:Viewer,id:string){const db=await getDB();const [parcel]=await db.select().from(shipments).where(and(eq(shipments.orgId,v.orgId),eq(shipments.id,id)));if(!parcel)return null;const timeline=await db.select().from(events).where(and(eq(events.orgId,v.orgId),eq(events.shipmentId,id))).orderBy(desc(events.createdAt),desc(events.id));return {parcel,timeline};}
export async function listIssues(v:Viewer){const db=await getDB();return db.select({issue:issues,tracking:shipments.tracking}).from(issues).innerJoin(shipments,and(eq(issues.shipmentId,shipments.id),eq(issues.orgId,shipments.orgId))).where(eq(issues.orgId,v.orgId)).orderBy(desc(issues.createdAt));}
export async function issueHistory(v:Viewer,id:string){const db=await getDB();return db.select().from(activity).where(and(eq(activity.orgId,v.orgId),eq(activity.issueId,id))).orderBy(desc(activity.createdAt));}
export async function publicTrack(input:string){const tracking=input.trim().toUpperCase();if(!trackFormat.test(tracking))return null;const db=await getDB();const [parcel]=await db.select({id:shipments.id,tracking:shipments.tracking,status:shipments.status,facility:shipments.facility,updatedAt:shipments.updatedAt}).from(shipments).where(eq(shipments.tracking,tracking)).limit(1);if(!parcel)return null; const timeline=await db.select({status:events.status,facility:events.facility,createdAt:events.createdAt}).from(events).where(eq(events.shipmentId,parcel.id)).orderBy(desc(events.createdAt),desc(events.id));return {tracking:parcel.tracking,status:parcel.status,facility:parcel.facility,updatedAt:parcel.updatedAt,timeline};}
