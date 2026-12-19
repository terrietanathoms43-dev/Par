// Local PGlite and optional remote PostgreSQL share one Drizzle schema.
import {PGlite} from "@electric-sql/pglite";
import {drizzle as localDrizzle} from "drizzle-orm/pglite";
import {drizzle as pgDrizzle} from "drizzle-orm/node-postgres";
import {Pool} from "pg";
import * as schema from "./schema";
import {ddl} from "./init";
import {seed} from "./seed";
const setup = async () => {
 if(process.env.DATABASE_URL){
  const pool=new Pool({connectionString:process.env.DATABASE_URL,max:4});
  await pool.query(ddl);
  const db=pgDrizzle(pool,{schema});
  if(process.env.PARCELIQ_DEMO==="1") await seed(db);
  return db;
 }
 const local=new PGlite(".parcel-data"); await local.exec(ddl);
 const db=localDrizzle(local,{schema}); await seed(db); return db;
};
export type Database=Awaited<ReturnType<typeof setup>>;
const globalDb=globalThis as typeof globalThis & {parcelDb?:Promise<Database>};
export const getDB=()=>globalDb.parcelDb??=setup();
