"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase";

type Business = { id: string; name: string };
type Customer = { id: string; full_name: string };
type Product = { id: string; name: string; price: number; stock_qty: number };
type Invoice = { id: string; invoice_no: string; total: number; paid: number; status: string; created_at: string; customer_id: string };
type Line = { product_id: string; name: string; quantity: number; unit_price: number };

export default function BillingPage() {
  const db = useMemo(() => supabaseBrowser(), []);
  const [role, setRole] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [lines, setLines] = useState<Line[]>([]);
  const [payInvoice, setPayInvoice] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("UPI");
  const [reference, setReference] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: { user }, error: authError } = await db.auth.getUser();
      if (!active) return;
      if (!user || authError) { setMsg("Please sign in first."); setLoading(false); return; }
      const { data: p, error: profileError } = await db.from("profiles").select("role,business_id").eq("id", user.id).single();
      if (!active) return;
      if (profileError || !p) { setMsg(profileError?.message || "Profile missing."); setLoading(false); return; }
      setRole(p.role);
      if (p.role === "super_admin") {
        const { data, error } = await db.from("businesses").select("id,name").order("name");
        if (!active) return;
        if (error) setMsg("Unable to load businesses: " + error.message);
        else setBusinesses((data || []) as Business[]);
        setBusinessId("");
      } else if (p.role === "distributor") {
        setBusinessId(p.business_id || "");
        if (!p.business_id) setMsg("No business is assigned to your distributor account.");
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [db]);

  useEffect(() => {
    let active = true;
    setCustomerId(""); setProductId(""); setLines([]); setPayInvoice("");
    setCustomers([]); setProducts([]); setInvoices([]);
    if (!businessId) return;
    (async () => {
      const [c, pr, iv] = await Promise.all([
        db.from("customers").select("id,full_name").eq("business_id", businessId).order("full_name"),
        db.from("products").select("id,name,price,stock_qty").eq("business_id", businessId).eq("is_available", true).gt("stock_qty", 0).order("name"),
        db.from("invoices").select("id,invoice_no,total,paid,status,created_at,customer_id").eq("business_id", businessId).order("created_at", { ascending: false }).limit(100)
      ]);
      if (!active) return;
      setCustomers((c.data || []) as Customer[]);
      setProducts((pr.data || []) as Product[]);
      setInvoices((iv.data || []) as Invoice[]);
      const errors = [c.error, pr.error, iv.error].filter(Boolean).map(e => e!.message);
      if (errors.length) setMsg(errors.join(" | "));
    })();
    return () => { active = false; };
  }, [db, businessId]);

  async function reload() {
    if (!businessId) return;
    const [c, pr, iv] = await Promise.all([
      db.from("customers").select("id,full_name").eq("business_id", businessId).order("full_name"),
      db.from("products").select("id,name,price,stock_qty").eq("business_id", businessId).eq("is_available", true).gt("stock_qty", 0).order("name"),
      db.from("invoices").select("id,invoice_no,total,paid,status,created_at,customer_id").eq("business_id", businessId).order("created_at", { ascending: false }).limit(100)
    ]);
    if (c.error || pr.error || iv.error) { setMsg([c.error, pr.error, iv.error].filter(Boolean).map(e => e!.message).join(" | ")); return; }
    setCustomers((c.data || []) as Customer[]); setProducts((pr.data || []) as Product[]); setInvoices((iv.data || []) as Invoice[]);
  }

  function addLine() {
    const p = products.find(x => x.id === productId);
    const n = Number(qty);
    const already = lines.filter(x => x.product_id === productId).reduce((s, x) => s + x.quantity, 0);
    if (!p || !Number.isInteger(n) || n <= 0 || n + already > p.stock_qty) {
      setMsg("Select a product and a whole-number quantity within remaining stock."); return;
    }
    setLines(old => [...old, { product_id: p.id, name: p.name, quantity: n, unit_price: Number(p.price) }]);
    setProductId(""); setQty("1"); setMsg("");
  }

  async function createInvoice() {
    if (busy || !businessId || !customerId || !lines.length) return;
    setBusy(true); setMsg("");
    try {
      const subtotal = lines.reduce((s, x) => s + x.quantity * x.unit_price, 0);
      const invoiceNo = `BIL-${Date.now()}`;
      const { data: inv, error } = await db.from("invoices").insert({ invoice_no: invoiceNo, business_id: businessId, customer_id: customerId, subtotal, total: subtotal, paid: 0, status: "issued" }).select("id").single();
      if (error) throw error;
      const { error: ie } = await db.from("invoice_items").insert(lines.map(x => ({ invoice_id: inv.id, product_id: x.product_id, product_name: x.name, quantity: x.quantity, unit_price: x.unit_price, line_total: x.quantity * x.unit_price })));
      if (ie) throw ie;
      const grouped = new Map<string, number>();
      for (const line of lines) grouped.set(line.product_id, (grouped.get(line.product_id) || 0) + line.quantity);
      for (const [id, quantity] of grouped) {
        const p = products.find(x => x.id === id)!;
        const newStock = Number(p.stock_qty) - quantity;
        if (newStock < 0) throw new Error("Insufficient stock. Invoice may already exist; inspect database before retrying.");
        const { error: se } = await db.from("products").update({ stock_qty: newStock, is_available: newStock > 0 }).eq("id", id).eq("business_id", businessId);
        if (se) throw se;
      }
      setLines([]); setCustomerId("");
      setMsg(`Invoice ${invoiceNo} created. Verify invoice and stock before using Print / PDF.`);
      await reload();
    } catch (e: any) {
      setMsg("Invoice creation failed: " + (e?.message || "Unknown error") + ". IMPORTANT: check Recent invoices before retrying, because some writes may have succeeded.");
    } finally { setBusy(false); }
  }

  async function recordPayment() {
    if (!payInvoice || !Number.isFinite(Number(amount)) || Number(amount) <= 0) { setMsg("Select invoice and enter a valid amount."); return; }
    setBusy(true); setMsg("");
    const { error } = await db.rpc("record_invoice_payment", { p_invoice_id: payInvoice, p_amount: Number(amount), p_payment_mode: mode, p_reference_no: reference || null, p_notes: null });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setPayInvoice(""); setAmount(""); setReference(""); setMsg("Verified payment recorded."); await reload();
  }
  const balance = (x: Invoice) => Math.max(0, Number(x.total) - Number(x.paid));
  const total = lines.reduce((s, x) => s + x.quantity * x.unit_price, 0);
  const canInvoice = !loading && !busy && !!businessId && !!customerId && lines.length > 0;

  return <main className="min-h-screen bg-slate-50 p-4 md:p-8"><div className="mx-auto max-w-6xl">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold tracking-widest text-indigo-600">BILLORA / VERSION 2</p><h1 className="text-3xl font-black">Billing Studio</h1><p className="text-sm text-slate-500">Test invoices, print PDF, and record verified manual payments.</p></div><Link className="rounded-xl border bg-white px-4 py-2 text-sm font-semibold" href="/">← Dashboard</Link></div>
    {role === "super_admin" && <div className="mb-5 rounded-2xl bg-white p-5 shadow-sm"><label className="mb-2 block text-sm font-bold" htmlFor="business">Select Business</label><select id="business" className="field" value={businessId} disabled={busy} onChange={e => { setBusinessId(e.target.value); setMsg(""); }}><option value="">-- Select Business --</option>{businesses.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
    {msg && <div role="status" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{msg}</div>}
    {loading ? <p>Loading account…</p> : role !== "distributor" && role !== "super_admin" ? <div className="rounded-2xl bg-white p-6">Billing is available to distributor and Super Admin accounts. Your role: {role || "unknown"}.</div> : <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="mb-4 text-lg font-bold">Create invoice</h2><label className="mb-1 block text-sm font-medium">Customer</label><select className="field mb-4" value={customerId} disabled={!businessId || busy} onChange={e => setCustomerId(e.target.value)}><option value="">Select customer</option>{customers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select>
      <div className="grid grid-cols-[1fr_80px_auto] gap-2"><select className="field" value={productId} disabled={!businessId || busy} onChange={e => setProductId(e.target.value)}><option value="">Select product</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} · ₹{p.price} · stock {p.stock_qty}</option>)}</select><input className="field" type="number" min="1" step="1" value={qty} onChange={e => setQty(e.target.value)}/><button type="button" className="rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white" disabled={!businessId || busy} onClick={addLine}>Add</button></div>
      <div className="my-4 space-y-2">{lines.map((l, i) => <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span>{l.name} × {l.quantity}</span><div className="flex items-center gap-3"><b>₹{(l.quantity * l.unit_price).toFixed(2)}</b><button type="button" className="text-red-600" onClick={() => setLines(old => old.filter((_, j) => j !== i))}>Remove</button></div></div>)}</div><div className="mb-4 flex justify-between border-t pt-3"><b>Total</b><b>₹{total.toFixed(2)}</b></div>
      <button type="button" disabled={!canInvoice} className="w-full rounded-xl bg-indigo-600 p-3 font-bold text-white disabled:opacity-40" onClick={createInvoice}>{busy ? "Working…" : "Create invoice"}</button><p className="mt-3 text-xs text-slate-500">Testing only. Invoice and stock updates are not yet one atomic database transaction. Do not retry after a partial failure without checking records.</p></section>
      <section className="rounded-2xl bg-white p-5 shadow-sm"><h2 className="mb-4 text-lg font-bold">Record manual payment</h2><label className="mb-1 block text-sm font-medium">Invoice</label><select className="field mb-3" value={payInvoice} disabled={!businessId || busy} onChange={e => setPayInvoice(e.target.value)}><option value="">Select unpaid invoice</option>{invoices.filter(i => balance(i) > 0 && i.status !== "cancelled").map(i => <option key={i.id} value={i.id}>{i.invoice_no} · balance ₹{balance(i).toFixed(2)}</option>)}</select><input className="field mb-3" type="number" min="0.01" step="0.01" placeholder="Received amount ₹" value={amount} onChange={e => setAmount(e.target.value)}/><select className="field mb-3" value={mode} onChange={e => setMode(e.target.value)}><option>UPI</option><option>Cash</option><option>Bank Transfer</option><option>Cheque</option></select><input className="field mb-4" placeholder="UPI reference / transaction ID (optional)" value={reference} onChange={e => setReference(e.target.value)}/><button type="button" disabled={busy || !businessId || !payInvoice || !Number.isFinite(Number(amount)) || Number(amount) <= 0} className="w-full rounded-xl bg-emerald-600 p-3 font-bold text-white disabled:opacity-40" onClick={recordPayment}>Record verified payment</button><p className="mt-3 text-xs text-slate-500">Only record payments verified in your bank/UPI app. Do not test with real money.</p></section>
    </div>}
    <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm"><h2 className="mb-3 text-lg font-bold">Recent invoices</h2><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b text-slate-500">{["Invoice", "Date", "Total", "Paid", "Balance", "Action"].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{invoices.map(i => <tr className="border-b" key={i.id}><td className="p-3 font-semibold">{i.invoice_no}</td><td className="p-3">{new Date(i.created_at).toLocaleDateString("en-IN")}</td><td className="p-3">₹{Number(i.total).toFixed(2)}</td><td className="p-3">₹{Number(i.paid).toFixed(2)}</td><td className="p-3">₹{balance(i).toFixed(2)}</td><td className="p-3"><button type="button" className="mr-3 font-semibold text-indigo-600" onClick={() => window.print()}>Print / PDF</button>{balance(i) > 0 && <button type="button" className="font-semibold text-emerald-700" onClick={() => { setPayInvoice(i.id); setAmount(String(balance(i))); }}>Receive</button>}</td></tr>)}</tbody></table>{!invoices.length && <p className="py-8 text-center text-slate-400">No invoices yet.</p>}</div></section><p className="mt-5 text-center text-xs text-slate-400">BILLORA · Invoice data is stored in your Supabase project.</p>
  </div></main>;
}
