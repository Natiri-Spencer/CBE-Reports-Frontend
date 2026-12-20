import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getAcademicCalendar, getFees, recordFeePayment, getFeePayments, downloadFeeStatement, getFeeCategories } from "../api";
import FeeRecords from "./FeeRecords";
import "./GradeStudents.css";

const money = (value) => Number(value).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const emptyPayment = () => {
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { category: "pta", amount: "", payment_date: today, reference: "", note: "" };
};

export default function GradeStudents({ token, grade }) {
  const navigate = useNavigate();
  const [period, setPeriod] = useState(null);
  const [records, setRecords] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [forms, setForms] = useState({});
  const [saving, setSaving] = useState({});
  const [messages, setMessages] = useState({});
  const [paymentErrors, setPaymentErrors] = useState({});
  const [histories, setHistories] = useState({});
  const pending = useRef(new Set());
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    getFeeCategories(token).then((result) => { if (active) setCategories(result); })
      .catch(() => { if (active) setCategories([]); });
    return () => { active = false; };
  }, [token, reload]);

  useEffect(() => {
    if (period) return;
    let active = true;
    setLoading(true);
    getAcademicCalendar(token).then((calendar) => { if (active) setPeriod({ year: calendar.academic_year, term: calendar.current_term }); })
      .catch((err) => { if (active) { setError(err.message); setLoading(false); } });
    return () => { active = false; };
  }, [token, reload, period]);

  useEffect(() => {
    const request = ++generation.current;
    if (!period) return;
    setLoading(true); setRecords([]); setError("");
    getFees(token, period.year, period.term, grade).then((fees) => {
      if (request === generation.current) { setRecords(fees); setLoading(false); }
    }).catch((err) => { if (request === generation.current) { setError(err.message || "Could not load grade fees."); setLoading(false); } });
    return () => { generation.current++; };
  }, [token, grade, period, reload]);

  const history = async (id, offset = 0) => {
    try { const result = await getFeePayments(id, token, offset); setHistories((current) => ({ ...current, [id]: result })); }
    catch (err) { setError(err.message || "Could not load payment history."); }
  };
  const pay = async (fee, category) => {
    if (pending.current.has(fee.id)) return;
    const form = { ...emptyPayment(), ...forms[fee.id] };
    if (category) form.category = category;
    if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0 || !form.payment_date) return;
    const request = generation.current;
    pending.current.add(fee.id); setSaving((current) => ({ ...current, [fee.id]: true }));
    setPaymentErrors((current) => ({ ...current, [fee.id]: "" }));
    setMessages((current) => ({ ...current, [fee.id]: "" }));
    try {
      await recordFeePayment(fee.id, { ...form, amount: Number(form.amount) }, token);
      setForms((current) => ({ ...current, [fee.id]: emptyPayment() }));
      setMessages((current) => ({ ...current, [fee.id]: "Payment recorded." }));
      const results = await Promise.allSettled([getFees(token, period.year, period.term, grade), getFeePayments(fee.id, token)]);
      if (request === generation.current) {
        if (results[0].status === "fulfilled") setRecords(results[0].value);
        if (results[1].status === "fulfilled") setHistories((current) => ({ ...current, [fee.id]: results[1].value }));
        if (results.some((result) => result.status === "rejected")) setError("Payment recorded, but the records could not refresh. Retry loading the page.");
      }
    } catch (err) { setPaymentErrors((current) => ({ ...current, [fee.id]: err.message || "Could not record payment." })); }
    finally { pending.current.delete(fee.id); setSaving((current) => ({ ...current, [fee.id]: false })); }
  };

  const totals = records.reduce((total, fee) => ({ charges: total.charges + fee.total_required, paid: total.paid + fee.total_paid, balance: total.balance + fee.total_balance }), { charges: 0, paid: 0, balance: 0 });
  return <main className="page-shell finance-dashboard grade-students">
    <header className="grade-students__header"><div><p className="grade-students__eyebrow">FINANCE</p><h1>Grade {grade} fees</h1><p>Fee records, payments and statements for Grade {grade}.</p></div><Link to="/admin/finance#finance">Manage school fees ↗</Link></header>
    <nav className="grade-students__tabs" aria-label="Finance grades">{["7", "8", "9"].map((item) => <Link key={item} to={`/admin/finance/grade-${item}`} aria-current={item === grade ? "page" : undefined}>Grade {item}</Link>)}</nav>
    {period && <div className="grade-students__period"><label>Academic year<input type="number" min="2000" max="2200" value={period.year} disabled={Object.values(saving).some(Boolean)} onChange={(event) => setPeriod((current) => ({ ...current, year: Number(event.target.value) }))} /></label><label>Term<select value={period.term} disabled={Object.values(saving).some(Boolean)} onChange={(event) => setPeriod((current) => ({ ...current, term: Number(event.target.value) }))}>{[1, 2, 3].map((term) => <option key={term} value={term}>Term {term}</option>)}</select></label></div>}
    {loading && <p role="status">Loading Grade {grade} finance records…</p>}
    {error && <div role="alert" className="grade-students__error"><p>{error}</p><button type="button" onClick={() => { setError(""); setReload((value) => value + 1); }}>Retry grade records</button></div>}
    {!loading && !error && <>
      <div className="grade-students__summary">{[["Fee records", records.length], ["Total charges", `KES ${money(totals.charges)}`], ["Total paid", `KES ${money(totals.paid)}`], ["Balance", `KES ${money(totals.balance)}`]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <FeeRecords key={`${grade}-${period?.year}-${period?.term}`} records={records} categories={categories} paymentForms={forms} emptyPaymentForm={emptyPayment} savingPayments={saving} paymentMessages={messages} paymentErrors={paymentErrors} paymentsByFee={histories}
        onPaymentChange={(id, field, value) => setForms((current) => ({ ...current, [id]: { ...emptyPayment(), ...current[id], [field]: value } }))}
        onPay={pay} onHistory={history} onStatement={(fee) => downloadFeeStatement(fee.id, fee.learner_name, token).catch((err) => setError(err.message))}
        onEdit={(fee) => navigate("/admin/finance#finance", { state: { feeId: fee.id } })} />
    </>}
  </main>;
}
