// Fictional fixtures only; repeat boots do not overwrite live changes.
import {staff,shipments,events,issues} from "./schema";
import type {Database} from "./index";
export const seed=async(db:Database)=>{
 await db.insert(staff).values([{id:"demo-admin",orgId:"demo",name:"Alex Morgan",role:"admin"},{id:"demo-ops",orgId:"demo",name:"Jamie Brown",role:"operations"},{id:"demo-support",orgId:"demo",name:"Sam Clarke",role:"support"}]).onConflictDoNothing();
 const rows=[["PQ-DEMO0001","Electronics","Ocho Rios","Out for delivery","Ocho Rios Depot"],["PQ-DEMO0002","Books & stationery","Montego Bay","In transit","Kingston Hub"],["PQ-DEMO0003","Home essentials","Kingston","Delivered","Delivery route"],["PQ-DEMO0004","Apparel","Port Maria","Exception","Port Maria Depot"],["PQ-DEMO0005","Accessories","Kingston","Received","Kingston Hub"],["PQ-DEMO0006","Office supplies","Montego Bay","At facility","Montego Bay Hub"]];
 await db.transaction(async tx=>{
  for(const [i,row] of rows.entries()){
   const [tracking,description,destination,status,facility]=row;const id="demo-"+i;const at=new Date(Date.now()-(i+1)*3600000);
   const inserted=await tx.insert(shipments).values({id,orgId:"demo",tracking,description,destination,status,facility,createdAt:new Date(at.getTime()-86400000),updatedAt:at}).onConflictDoNothing().returning();
   if(!inserted.length)continue;
   await tx.insert(events).values([{id:id+"-registered",shipmentId:id,orgId:"demo",status:"Registered",facility:"Kingston Hub",actorId:"demo-ops",note:"",requestId:id+"-registered",createdAt:new Date(at.getTime()-86400000)},{id:id+"-received",shipmentId:id,orgId:"demo",status:"Received",facility:"Kingston Hub",actorId:"demo-ops",note:"",requestId:id+"-received",createdAt:new Date(at.getTime()-7200000)},...(status==="Received"?[]:[{id:id+"-latest",shipmentId:id,orgId:"demo",status,facility,actorId:"demo-ops",note:"",requestId:id+"-latest",createdAt:at}])]);
   if(status==="Exception")await tx.insert(issues).values({id:"demo-issue",shipmentId:id,orgId:"demo",type:"Failed delivery",priority:"High",description:"Recipient unavailable at first delivery attempt.",status:"Open"});
  }
 });
};
