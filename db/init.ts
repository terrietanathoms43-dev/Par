// Idempotent schema bootstrap for the fictional fallback environment.
export const ddl = `
create table if not exists staff (id text primary key,org_id text not null,name text not null,role text not null);
create table if not exists sessions (hash text primary key,staff_id text not null references staff(id),expires_at timestamptz not null);
create table if not exists shipments (id text primary key,org_id text not null,tracking text not null unique,description text not null,destination text not null,status text not null,facility text not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists scan_events (id text primary key,shipment_id text not null references shipments(id),org_id text not null,status text not null,facility text not null,actor_id text not null references staff(id),note text not null,request_id text not null,created_at timestamptz not null default now());
create unique index if not exists scan_request on scan_events(org_id,request_id);
create index if not exists scan_timeline on scan_events(shipment_id,created_at);
create index if not exists shipment_org_status on shipments(org_id,status);
create table if not exists issues (id text primary key,shipment_id text not null references shipments(id),org_id text not null,type text not null,priority text not null,description text not null,status text not null,owner text,resolution text,created_at timestamptz not null default now());
create table if not exists issue_activity (id text primary key,issue_id text not null references issues(id),org_id text not null,actor_id text not null references staff(id),note text not null,created_at timestamptz not null default now());
`;
