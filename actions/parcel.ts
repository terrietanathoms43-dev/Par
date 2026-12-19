"use server";
import {randomBytes,randomUUID} from "node:crypto";
import {and,eq} from "drizzle-orm";
import {z} from "zod";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {getDB} from "@/db";
import {shipments,events,issues,activity} from "@/db/schema";
import {requireViewer,createDemoSession,destroySession} from "@/lib/viewer";
import {canScan,canResolve,canTransition,statuses,locations,issueTypes,trackFormat,type Status} from "@/lib/domain";
export type Result={ok:boolean;message:string;id?:string;tracking?:string};
const fail=(message:string):Result=>({ok:false,message});
const success=(message:string,extra:Partial<Result>={}):Result=>({ok:true,message,...extra});
const value=(form:FormData,key:string)=>form.get(key)?.toString()??"";
export async function signIn(form:FormData){const role=z.enum(["admin","operations","support"]).safeParse(form.get("role"));if(!role.success)return;await createDemoSession(role.data);redirect("/staff");}
export async function signOut(){await destroySession();redirect("/staff/sign-in");}
export async function registerParcel(_:Result,form:FormData):Promise<Result>{
 const v=await requireViewer();if(!canScan(v.role))return fail("Only operations staff can register parcels.");
 const schema=z.object({description:z.string().trim().min(2).max(100),destination:z.string().trim().min(2).max(100),facility:z.enum(locations)});
 const parsed=schema.safeParse({description:value(form,"description"),destination:value(form,"destination"),facility:value(form,"facility")});if(!parsed.success)return fail("Fill in all parcel details.");
 const {description,destination,facility}=parsed.data;const id=randomUUID(),tracking="PQ-"+randomBytes(8).toString("hex").toUpperCase();
 const db=await getDB();await db.transaction(async tx=>{await tx.insert(shipments).values({id,orgId:v.orgId,tracking,description,destination,facility,status:"Registered"});await tx.insert(events).values({id:randomUUID(),orgId:v.orgId,shipmentId:id,facility,status:"Registered",note:"",actorId:v.id,requestId:randomUUID()});});
 revalidatePath("/staff");return success("Parcel registered.",{id,tracking});
}
export async function captureScan(_:Result,form:FormData):Promise<Result>{
 const v=await requireViewer();if(!canScan(v.role))return fail("Only operations staff can record scans.");
 const parsed=z.object({tracking:z.string().trim().toUpperCase().regex(trackFormat),status:z.enum(statuses),facility:z.enum(locations),note:z.string().trim().max(500),requestId:z.uuid()}).safeParse({tracking:value(form,"tracking"),status:value(form,"status"),facility:value(form,"facility"),note:value(form,"note"),requestId:value(form,"requestId")});
 if(!parsed.success)return fail("Enter a valid tracking number, status and facility.");const data=parsed.data;if(data.status==="Exception"&&!data.note)return fail("Provide an exception reason.");
 const db=await getDB();const result=await db.transaction(async tx=>{
 const [parcel]=await tx.select().from(shipments).where(and(eq(shipments.orgId,v.orgId),eq(shipments.tracking,data.tracking))).for("update");if(!parcel)return fail("Parcel not found.");
 const [duplicate]=await tx.select().from(events).where(and(eq(events.orgId,v.orgId),eq(events.requestId,data.requestId)));if(duplicate)return duplicate.shipmentId===parcel.id?success("Scan already recorded.",{id:parcel.id}):fail("Request already used.");
 if(!canTransition(parcel.status as Status,data.status))return fail("That transition is not allowed from "+parcel.status+".");
 await tx.insert(events).values({id:randomUUID(),orgId:v.orgId,shipmentId:parcel.id,actorId:v.id,status:data.status,facility:data.facility,note:data.note,requestId:data.requestId});
 await tx.update(shipments).set({status:data.status,facility:data.facility,updatedAt:new Date()}).where(and(eq(shipments.orgId,v.orgId),eq(shipments.id,parcel.id)));
 if(data.status==="Exception"){const existing=await tx.select().from(issues).where(and(eq(issues.orgId,v.orgId),eq(issues.shipmentId,parcel.id)));if(!existing.some(x=>x.status!=="Resolved"))await tx.insert(issues).values({id:randomUUID(),orgId:v.orgId,shipmentId:parcel.id,type:"Failed delivery",priority:"High",description:data.note,status:"Open"});}
 return success("Scan recorded.",{id:parcel.id});
 });revalidatePath("/staff");return result;
}
export async function createIssue(_:Result,form:FormData):Promise<Result>{
 const v=await requireViewer();const parsed=z.object({tracking:z.string().trim().toUpperCase().regex(trackFormat),type:z.enum(issueTypes),priority:z.enum(["Low","Normal","High"]),description:z.string().trim().min(3).max(500)}).safeParse({tracking:value(form,"tracking"),type:value(form,"type"),priority:value(form,"priority"),description:value(form,"description")});if(!parsed.success)return fail("Complete the issue details.");
 const db=await getDB();const result=await db.transaction(async tx=>{const [parcel]=await tx.select().from(shipments).where(and(eq(shipments.orgId,v.orgId),eq(shipments.tracking,parsed.data.tracking)));if(!parcel)return fail("Parcel not found.");const id=randomUUID();await tx.insert(issues).values({id,orgId:v.orgId,shipmentId:parcel.id,type:parsed.data.type,priority:parsed.data.priority,description:parsed.data.description,status:"Open"});await tx.insert(activity).values({id:randomUUID(),orgId:v.orgId,actorId:v.id,issueId:id,note:"Issue opened"});return success("Issue created.");});revalidatePath("/staff");return result;
}
export async function updateIssue(_:Result,form:FormData):Promise<Result>{
 const v=await requireViewer();if(!canResolve(v.role))return fail("Support access required.");
 const parsed=z.object({id:z.string().min(1).max(100),action:z.enum(["assign","resolve","note","reopen"]),note:z.string().trim().max(500)}).safeParse({id:value(form,"id"),action:value(form,"action"),note:value(form,"note")});if(!parsed.success)return fail("Invalid case action.");
 const {id,action,note}=parsed.data;if(action!=="assign"&&!note)return fail("Enter a note or resolution.");
 const db=await getDB();const result=await db.transaction(async tx=>{const [issue]=await tx.select().from(issues).where(and(eq(issues.id,id),eq(issues.orgId,v.orgId))).for("update");if(!issue)return fail("Issue not found.");
 if(action==="reopen"&&issue.status!=="Resolved")return fail("Only resolved cases can reopen.");if(action!=="reopen"&&issue.status==="Resolved")return fail("Reopen the case first.");
 const patch=action==="assign"?{status:"In progress",owner:v.name}:action==="resolve"?{status:"Resolved",resolution:note,owner:issue.owner??v.name}:action==="reopen"?{status:"Open",resolution:null}:{};if(Object.keys(patch).length)await tx.update(issues).set(patch).where(and(eq(issues.id,id),eq(issues.orgId,v.orgId)));await tx.insert(activity).values({id:randomUUID(),orgId:v.orgId,issueId:id,actorId:v.id,note:action+": "+(note||v.name)});return success("Case updated.");});revalidatePath("/staff");return result;
}
