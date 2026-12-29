"use client";

import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { Activity, BadgeIndianRupee, Boxes, Building2, CircleHelp, ClipboardList, FileText, LayoutDashboard, LogOut, Menu, Package, Plus, Search, Settings, ShoppingCart, Users, Wallet, X } from "lucide-react";

type Profile = { id:string; full_name:string|null; role:"super_admin"|"distributor"|"customer"; business_id:string|null };
type Business = { id:string; name:string; phone:string|null; gst_number:string|null; upi_id:string|null; address:string|null };
type Customer = { id:string; full_name:string; phone:string|null; email:string|null; approved:boolean };
type Product = { id:string; name:string; sku:string|null; price:number; stock_qty:number; is_available:boolean };
type Invoice = { id:string; invoice_no:string; customer_id:string; total:number; paid:number; created_at:string; status:string };
type Order = { id:string; order_no:string; status:string; total:number; created_at:string };

const nav = [
  ["Overview", LayoutDashboard], ["Customers", Users], ["Products", Package],
  ["Invoices", FileText], ["Orders", ShoppingCart], ["Payments & Ledger", Wallet],
  ["Business Profile", Building2], ["Activity", Activity], ["Settings", Settings]
] as const;

export default function Home() {
  const [session,setSession] = useState<any>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [business,setBusiness] = useState<Business|null>(null);
  const [customers,setCustomers] = useState<Customer[]>([]);
  const [products,setProducts] = useState<Product[]>([]);
  const [invoices,setInvoices] = useState<Invoice[]>([]);
  const [orders,setOrders] = useState<Order[]>([]);
  const [section,setSection] = useState("Overview");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [authMode,setAuthMode] = useState<"login"|"signup">("login");
  const [search,setSearch] = useState("");
  const [showForm,setShowForm] = useState("");
  const [form,setForm] = useState<Record<string,string>>({});
  const [mobileNav,setMobileNav] = useState(false);
  const db = useMemo(()=> {
    try { return supabaseBrowser(); } catch { return null; }
  },[]);

  useEffect(() => {
    if (!db) return;
    db.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = db.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => subscription.unsubscribe();
  },[db]);

  useEffect(() => { if (session && db) loadData(); },[session,db]);

  async function loadData() {
    if (!db || !session) return;
    setBusy(true); setMessage("");
    const {data:p,error:pe} = await db.from("profiles").select("*").eq("id",session.user.id).single();
    if (pe) { setMessage("Profile not found. Run supabase/schema.sql, then sign out and sign in again. For first admin, follow README bootstrap instructions."); setBusy(false); return; }
    setProfile(p as Profile);
    let biz:Business|null = null;
    if (p.business_id) {
      const {data} = await db.from("businesses").select("*").eq("id",p.business_id).maybeSingle();
      biz = data as Business|null; setBusiness(biz);
    }
    const [c,pr,iv,od] = await Promise.all([
      db.from("customers").select("id,full_name,phone,email,approved").order("created_at",{ascending:false}).limit(200),
      db.from("products").select("id,name,sku,price,stock_qty,is_available").order("created_at",{ascending:false}).limit(200),
      db.from("invoices").select("id,invoice_no,customer_id,total,paid,created_at,status").order("created_at",{ascending:false}).limit(200),
      db.from("orders").select("id,order_no,status,total,created_at").order("created_at",{ascending:false}).limit(200)
    ]);
    if (c.data) setCustomers(c.data as Customer[]);
    if (pr.data) setProducts(pr.data as Product[]);
    if (iv.data) setInvoices(iv.data as Invoice[]);
    if (od.data) setOrders(od.data as Order[]);
    setBusy(false);
  }

  async function signIn(e:React.FormEvent) {
    e.preventDefault(); if(!db) return;
    setBusy(true); setMessage("");
    const result = authMode==="login" ? await db.auth.signInWithPassword({email,password}) : await db.auth.signUp({email,password});
    setBusy(false);
    if(result.error) setMessage(result.error.message);
    else if(authMode==="signup") setMessage("Account created. Confirm your email if email confirmation is enabled. Ask your Super Admin to assign the correct role.");
  }
  async function signOut() { if(db) await db.auth.signOut(); setProfile(null); setBusiness(null); }
  async function saveRecord() {
    if(!db || !profile) return;
    setBusy(true); setMessage("");
    let table = ""; let payload:any = {};
    if(showForm==="customer") { table="customers"; payload={full_name:form.name,phone:form.phone||null,email:form.email||null,approved:profile.role==="super_admin"}; }
    if(showForm==="product") { table="products"; payload={name:form.name,sku:form.sku||null,price:Number(form.price||0),stock_qty:Number(form.stock||0),is_available:Number(form.stock||0)>0}; }
    if(showForm==="business") { table="businesses"; payload={name:form.name,phone:form.phone||null,address:form.address||null,gst_number:form.gst||null,upi_id:form.upi||null}; }
    const {error} = await db.from(table).insert(payload);
    setBusy(false); setShowForm("");
    setMessage(error ? error.message : "Saved successfully.");
    setForm({}); await loadData();
  }
  async function approveCustomer(id:string,approved:boolean) {
    if(!db) return; const {error}=await db.from("customers").update({approved}).eq("id",id);
    setMessage(error?error.message:"Customer approval updated."); await loadData();
  }
  async function updateStock(id:string,qty:number) {
    if(!db) return; const {error}=await db.from("products").update({stock_qty:qty,is_available:qty>0}).eq("id",id);
    setMessage(error?error.message:"Stock updated."); await loadData();
  }

  const totalSales = invoices.reduce((s,x)=>s+Number(x.total||0),0);
  const outstanding = invoices.reduce((s,x)=>s+Math.max(0,Number(x.total||0)-Number(x.paid||0)),0);
  const filteredCustomers = customers.filter(x=>(x.full_name+" "+(x.phone||"")).toLowerCase().includes(search.toLowerCase()));
  const filteredProducts = products.filter(x=>(x.name+" "+(x.sku||"")).toLowerCase().includes(search.toLowerCase()));

  if(!db) return <main className="min-h-screen grid place-items-center p-5"><div className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-soft"><Logo/><h1 className="mt-7 text-2xl font-bold">Connect BILLORA to Supabase</h1><p className="mt-2 text-slate-600">Add your Supabase Project URL and anon key as environment variables in your hosting provider, using the .env.example file as a guide. Never add the service_role key here.</p></div></main>;
  if(!session) return <main className="min-h-screen grid place-items-center p-5"><div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-soft"><Logo/><h1 className="mt-8 text-2xl font-bold">{authMode==="login"?"Welcome back":"Create your account"}</h1><p className="mt-2 text-sm text-slate-500">Sign in to your BILLORA workspace.</p><form className="mt-6 space-y-3" onSubmit={signIn}><input required type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)} className="field"/><input required minLength={8} type="password" placeholder="Password (minimum 8 characters)" value={password} onChange={e=>setPassword(e.target.value)} className="field"/><button disabled={busy} className="primary w-full">{busy?"Please wait…":authMode==="login"?"Sign in":"Create account"}</button></form>{message&&<p className="mt-4 text-sm text-amber-700">{message}</p>}<button className="mt-5 text-sm font-semibold text-brand" onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"Create an account":"Already have an account? Sign in"}</button><p className="mt-6 text-xs text-slate-400">New accounts are not automatically granted admin access.</p></div></main>;

  return <div className="min-h-screen">
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-white px-4 md:px-7"><div className="flex items-center gap-3"><button className="md:hidden" onClick={()=>setMobileNav(!mobileNav)}><Menu/></button><Logo small/></div><div className="flex items-center gap-3"><span className="hidden text-sm text-slate-500 sm:block">{profile?.full_name||session.user.email}</span><button className="rounded-xl border p-2 text-slate-600" onClick={signOut} title="Sign out"><LogOut size={18}/></button></div></header>
    <div className="mx-auto flex max-w-[1500px]">
      <aside className={`${mobileNav?"block":"hidden"} fixed inset-y-16 left-0 z-20 w-64 border-r bg-white p-4 md:sticky md:top-16 md:block md:h-[calc(100vh-4rem)]`}>
        <div className="mb-4 rounded-2xl bg-indigo-50 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">{profile?.role?.replace("_"," ")||"Workspace"}</p><p className="mt-1 font-bold">{business?.name||"BILLORA Workspace"}</p><p className="mt-1 text-xs text-slate-500">{profile?.role==="super_admin"?"Platform control":"Business management"}</p></div>
        <nav className="space-y-1">{nav.map(([label,Icon])=><button key={label} onClick={()=>{setSection(label);setMobileNav(false);setSearch("");}} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium ${section===label?"bg-indigo-600 text-white":"text-slate-600 hover:bg-slate-100"}`}><Icon size={18}/>{label}</button>)}</nav>
        <div className="mt-8 rounded-2xl border p-3 text-xs text-slate-500"><CircleHelp size={16} className="mb-2"/>Need help? Read README.md for setup, role assignment and database instructions.</div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-brand">BILLORA / WORKSPACE</p><h1 className="mt-1 text-2xl font-bold">{section}</h1><p className="mt-1 text-sm text-slate-500">Smart Business. Simple Billing.</p></div><div className="flex gap-2">{["Customers","Products","Business Profile"].includes(section)&&<button className="primary" onClick={()=>{setShowForm(section==="Customers"?"customer":section==="Products"?"product":"business");setForm({});}}><Plus size={17}/> Add {section==="Customers"?"Customer":section==="Products"?"Product":"Business"}</button>}</div></div>
        {message&&<div className="mb-5 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{message}<button onClick={()=>setMessage("")}><X size={16}/></button></div>}
        {busy&&<p className="mb-4 text-sm text-slate-500">Loading…</p>}
        {section==="Overview"&&<><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[[Users,"Customers",customers.length],[Package,"Products",products.length],[BadgeIndianRupee,"Invoice sales",totalSales],[Wallet,"Outstanding",outstanding]].map(([Icon,label,value]:any)=><div key={label} className="rounded-2xl bg-white p-5 shadow-soft"><div className="flex items-center justify-between text-sm text-slate-500"><span>{label}</span><Icon size={19}/></div><p className="mt-4 text-2xl font-bold">{label==="Invoice sales"||label==="Outstanding"?`₹${Number(value).toLocaleString("en-IN")}`:value}</p></div>)}</div><div className="mt-6 grid gap-5 xl:grid-cols-2"><Panel title="Recent invoices"><DataTable headers={["Invoice","Date","Total","Status"]} rows={invoices.slice(0,6).map(x=>[x.invoice_no,new Date(x.created_at).toLocaleDateString(),`₹${x.total}`,x.status])}/></Panel><Panel title="Recent orders"><DataTable headers={["Order","Date","Total","Status"]} rows={orders.slice(0,6).map(x=>[x.order_no,new Date(x.created_at).toLocaleDateString(),`₹${x.total}`,x.status])}/></Panel></div></>}
        {section==="Customers"&&<Panel title="Customer directory"><SearchBox value={search} onChange={setSearch}/><DataTable headers={["Customer","Phone","Email","Approval"]} rows={filteredCustomers.map(x=>[x.full_name,x.phone||"—",x.email||"—",profile?.role==="distributor"&&!x.approved?<button className="text-xs font-bold text-brand" onClick={()=>approveCustomer(x.id,true)}>Approve</button>:x.approved?"Approved":"Pending"])}/></Panel>}
        {section==="Products"&&<Panel title="Product catalogue"><SearchBox value={search} onChange={setSearch}/><DataTable headers={["Product","SKU","Price","Stock","Availability","Action"]} rows={filteredProducts.map(x=>[x.name,x.sku||"—",`₹${x.price}`,x.stock_qty,x.is_available?"Available":"Out of stock",<button className="text-xs font-semibold text-brand" onClick={()=>updateStock(x.id,Math.max(0,x.stock_qty-1))}>-1 stock</button>])}/></Panel>}
        {section==="Invoices"&&<Panel title="Invoices"><DataTable headers={["Invoice","Customer ID","Date","Total","Paid","Balance","Status"]} rows={invoices.map(x=>[x.invoice_no,x.customer_id.slice(0,8),new Date(x.created_at).toLocaleDateString(),`₹${x.total}`,`₹${x.paid}`,`₹${Math.max(0,x.total-x.paid)}`,x.status])}/><p className="mt-4 text-xs text-slate-500">Invoice creation and PDF layout are included in the database foundation and are the next UI workflow to extend. QR payments are handled manually using the business UPI ID.</p></Panel>}
        {section==="Orders"&&<Panel title="Customer orders"><DataTable headers={["Order","Date","Total","Status"]} rows={orders.map(x=>[x.order_no,new Date(x.created_at).toLocaleDateString(),`₹${x.total}`,x.status])}/></Panel>}
        {section==="Payments & Ledger"&&<Panel title="Outstanding summary"><p className="text-3xl font-bold">₹{outstanding.toLocaleString("en-IN")}</p><p className="mt-2 text-sm text-slate-500">Calculated from invoice total minus recorded payments. Record cash/UPI/bank payments in the payments table. QR code scanning is a manual customer payment flow; verify receipt before marking paid.</p><div className="mt-5"><DataTable headers={["Invoice","Invoice total","Received","Balance"]} rows={invoices.map(x=>[x.invoice_no,`₹${x.total}`,`₹${x.paid}`,`₹${Math.max(0,x.total-x.paid)}`])}/></div></Panel>}
        {section==="Business Profile"&&<Panel title="Business profile"><div className="grid gap-3 sm:grid-cols-2">{[["Business",business?.name],["Phone",business?.phone],["GST",business?.gst_number||"Not added"],["UPI ID",business?.upi_id||"Not added"],["Address",business?.address||"Not added"]].map(([k,v])=><div className="rounded-xl bg-slate-50 p-4" key={k}><p className="text-xs text-slate-500">{k}</p><p className="mt-1 font-semibold">{v||"—"}</p></div>)}</div><p className="mt-4 text-xs text-slate-500">Add or update business details using the Add Business Profile action. QR code image can be uploaded to Supabase Storage in a future UI extension; UPI ID is stored here.</p></Panel>}
        {section==="Activity"&&<Panel title="Activity log"><p className="text-sm text-slate-500">Audit log records are stored in Supabase when server/database operations are configured. See audit_logs table.</p></Panel>}
        {section==="Settings"&&<Panel title="Workspace settings"><p className="text-sm text-slate-600">Language options: English, Hindi and Kannada. Configure user roles, business profile, UPI ID and environment variables through Supabase and the project settings.</p><p className="mt-3 text-xs text-slate-500">Security: never share your Supabase service_role key. Only use the anon/public key in browser environment variables.</p></Panel>}
      </main>
    </div>
    {showForm&&<div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/40 p-4"><div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-xl font-bold">Add {showForm}</h2><button onClick={()=>setShowForm("")}><X/></button></div><div className="mt-5 grid gap-3">{(showForm==="customer"?[["name","Full name"],["phone","Phone"],["email","Email"]]:showForm==="product"?[["name","Product name"],["sku","SKU"],["price","Selling price"],["stock","Opening stock"]]:[["name","Business name"],["phone","Phone"],["address","Address"],["gst","GST number (optional)"],["upi","UPI ID"]]).map(([key,label])=><input key={key} placeholder={label} value={form[key]||""} onChange={e=>setForm({...form,[key]:e.target.value})} className="field"/>)}</div><button disabled={busy||!form.name} className="primary mt-5 w-full" onClick={saveRecord}>{busy?"Saving…":"Save"}</button></div></div>}
    <footer className="border-t bg-white px-6 py-5 text-center text-xs text-slate-400">BILLORA © {new Date().getFullYear()} · Smart Business. Simple Billing.</footer>
  </div>;
}
function Logo({small=false}:{small?:boolean}) { return <div className="flex items-center gap-2"><div className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-600 text-lg font-black text-white">B</div><div><div className={`${small?"text-lg":"text-2xl"} font-black tracking-tight`}>BILLORA</div>{!small&&<div className="text-xs tracking-wide text-slate-500">SMART BUSINESS. SIMPLE BILLING.</div>}</div></div>; }
function Panel({title,children}:{title:string;children:React.ReactNode}) { return <section className="rounded-2xl bg-white p-5 shadow-soft"><h2 className="mb-4 font-bold">{title}</h2>{children}</section>; }
function SearchBox({value,onChange}:{value:string;onChange:(v:string)=>void}) { return <div className="mb-4 flex items-center gap-2 rounded-xl border px-3"><Search size={17} className="text-slate-400"/><input className="w-full py-2.5 outline-none" placeholder="Search..." value={value} onChange={e=>onChange(e.target.value)}/></div>; }
function DataTable({headers,rows}:{headers:string[];rows:any[][]}) { return <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-slate-400">{headers.map(h=><th key={h} className="px-3 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={i} className="border-b last:border-0 hover:bg-slate-50">{r.map((v,j)=><td key={j} className="px-3 py-3">{v}</td>)}</tr>):<tr><td colSpan={headers.length} className="px-3 py-8 text-center text-slate-400">No records yet</td></tr>}</tbody></table></div>; }
