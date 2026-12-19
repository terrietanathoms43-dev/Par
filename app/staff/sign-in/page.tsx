import {Brand,ThemeToggle} from "@/components/ui";
import {signIn} from "@/actions/parcel";
import {demoEnabled} from "@/lib/viewer";
import {Package,ArrowRight} from "lucide-react";
export const dynamic="force-dynamic";
export default function SignIn(){return <div className="login-page"><header className="public-header"><Brand/><ThemeToggle/></header><main className="login-card panel"><div className="brand-icon big"><Package size={30}/></div><h1>Staff portal</h1><p className="muted">Choose a fictional account to explore the ParcelIQ fallback.</p>{demoEnabled()?<form action={signIn} className="form"><label htmlFor="role">Demo staff role</label><select id="role" name="role"><option value="admin">Admin · Alex Morgan</option><option value="operations">Operations · Jamie Brown</option><option value="support">Support · Sam Clarke</option></select><button className="button primary">Enter demo <ArrowRight size={16}/></button></form>:<p>Staff sign-in is disabled until production authentication is configured.</p>}<p className="notice">Demo only. Do not enter real customer information.</p></main></div>}
