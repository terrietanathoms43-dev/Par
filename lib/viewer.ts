// Session tokens are never stored in plaintext; the demo is explicitly gated.
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {createHash,randomBytes} from "node:crypto";
import {and,eq,gt} from "drizzle-orm";
import {getDB} from "@/db";
import {sessions,staff} from "@/db/schema";
import type {Role} from "./domain";
export type Viewer={id:string;orgId:string;name:string;role:Role};
const digest=(token:string)=>createHash("sha256").update(token).digest("hex");
const name="parcel_session";
export const demoEnabled=()=> process.env.PARCELIQ_DEMO==="1" || process.env.NODE_ENV!=="production";
export async function getViewer():Promise<Viewer|null>{
 const token=(await cookies()).get(name)?.value;if(!token)return null;
 const db=await getDB();
 const [row]=await db.select({id:staff.id,orgId:staff.orgId,name:staff.name,role:staff.role}).from(sessions).innerJoin(staff,eq(sessions.staffId,staff.id)).where(and(eq(sessions.hash,digest(token)),gt(sessions.expiresAt,new Date()))).limit(1);
 if(!row || !["admin","operations","support"].includes(row.role))return null;
 return {...row,role:row.role as Role};
}
export async function requireViewer(){const viewer=await getViewer();if(!viewer)redirect("/staff/sign-in");return viewer;}
export async function createDemoSession(role:Role){
 if(!demoEnabled())throw new Error("Demo sign-in unavailable");
 const id=role==="operations"?"demo-ops":role==="support"?"demo-support":"demo-admin";
 const token=randomBytes(32).toString("hex"), expiresAt=new Date(Date.now()+8*3600000);
 const db=await getDB(); await db.insert(sessions).values({hash:digest(token),staffId:id,expiresAt});
 (await cookies()).set(name,token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production" && !!process.env.VERCEL,expires:expiresAt,path:"/"});
}
export async function destroySession(){const jar=await cookies();const token=jar.get(name)?.value;if(token){const db=await getDB();await db.delete(sessions).where(eq(sessions.hash,digest(token)));}jar.delete(name);}
