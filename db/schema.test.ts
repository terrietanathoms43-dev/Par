import {describe,it,expect} from "vitest";
import {PGlite} from "@electric-sql/pglite";
import {drizzle} from "drizzle-orm/pglite";
import {eq,and} from "drizzle-orm";
import * as schema from "./schema";
import {ddl} from "./init";
import {seed} from "./seed";
describe("local demo persistence",()=>{
 it("seeds once and preserves scoped scan history",async()=>{
 const client=new PGlite();try{await client.exec(ddl);const db=drizzle(client,{schema});
 await seed(db);await seed(db);
 const rows=await db.select().from(schema.shipments);
 expect(rows).toHaveLength(6);
 const [parcel]=await db.select().from(schema.shipments).where(and(eq(schema.shipments.orgId,"demo"),eq(schema.shipments.tracking,"PQ-DEMO0001")));
 expect(parcel.status).toBe("Out for delivery");
 expect(await db.select().from(schema.shipments).where(eq(schema.shipments.orgId,"other"))).toHaveLength(0);
 expect((await db.select().from(schema.events).where(eq(schema.events.shipmentId,parcel.id))).length).toBeGreaterThan(1);
 await expect(db.insert(schema.events).values({id:"duplicate",shipmentId:parcel.id,orgId:"demo",status:"Received",facility:"Kingston Hub",actorId:"demo-ops",note:"",requestId:"demo-0-registered"})).rejects.toThrow();
 }finally{await client.close();}
 },30000)
});
