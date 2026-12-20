import React, { useMemo, useRef, useState } from "react";
import { defaultFeeCategories } from "./FeeCategoryManager";
import "./FeeRecords.css";

const money = (value) => Number(value).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pageSize = 25;
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function gradeKey(grade) {
  return grade.trim().toLowerCase().replace(/^grade\s*(?=\d)/, "");
}

function gradeLabel(grade) {
  return /^\d+$/.test(grade) ? `Grade ${grade}` : grade;
}

export default function FeeRecords({ records, categories = defaultFeeCategories, paymentForms, emptyPaymentForm, savingPayments,
  paymentMessages, paymentErrors, paymentsByFee, onPaymentChange, onPay, onHistory, onStatement, onEdit }) {
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [requestedPage, setRequestedPage] = useState(0);
  const [expanded, setExpanded] = useState(null);
  const header = useRef(null);
  const sorted = useMemo(() => records.map((fee) => ({ fee, grade: gradeKey(fee.grade) })).sort((a, b) =>
    order.compare(a.grade, b.grade) || order.compare(a.fee.learner_name, b.fee.learner_name) ||
    b.fee.academic_year - a.fee.academic_year || b.fee.term - a.fee.term || a.fee.id - b.fee.id), [records]);
  const grades = useMemo(() => [...new Set(sorted.map(({ grade }) => grade))], [sorted]);
  const query = search.trim().toLowerCase();
  const selectedGrade = grades.includes(gradeFilter) ? gradeFilter : "";
  const filtered = useMemo(() => sorted.filter(({ fee, grade }) =>
    (!selectedGrade || grade === selectedGrade) &&
    `${fee.learner_name} ${gradeLabel(grade)} ${fee.learner_id ?? ""}`.toLowerCase().includes(query)), [sorted, selectedGrade, query]);
  const pageCount = Math.ceil(filtered.length / pageSize);
  const page = Math.min(requestedPage, Math.max(0, pageCount - 1));
  const start = page * pageSize;
  const visible = filtered.slice(start, start + pageSize);

  function changePage(nextPage) {
    setRequestedPage(nextPage);
    setExpanded(null);
    header.current?.scrollIntoView?.({ block: "start" });
  }

  function resetPage() {
    setRequestedPage(0);
    setExpanded(null);
  }
  const toggle = (fee, view) => {
    setExpanded((current) => current?.id === fee.id && current.view === view ? null : { id: fee.id, view });
    if (view === "history") onHistory(fee.id);
  };
  return <div className="fee-records" id="fee-records">
    <header ref={header} className="fee-records__header">
      <div><h3>Fee records <span>{records.length}</span></h3><p>Browse by grade or search for a learner. All amounts are in KES.</p></div>
      <div className="fee-records__filters">
        {grades.length > 1 && <label className="fee-records__search">Filter by grade<select value={selectedGrade} onChange={(event) => { setGradeFilter(event.target.value); resetPage(); }}>
          <option value="">All grades</option>
          {grades.map((grade) => <option key={grade} value={grade}>{gradeLabel(grade)}</option>)}
        </select></label>}
        <label className="fee-records__search">Find a learner<input type="search" placeholder="Search name or learner ID" value={search} onChange={(event) => { setSearch(event.target.value); resetPage(); }} /></label>
      </div>
    </header>
    {records.length === 0 ? <p className="fee-records__empty">No fee records for this period. Enter learner fees above to get started.</p> : <>
      <table aria-label="Learner fee records" className="fee-records__table">
        <thead><tr><th scope="col">Learner</th><th scope="col">Period</th><th scope="col">Charges</th><th scope="col">Paid</th><th scope="col">Balance</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
        <tbody>{visible.map(({ fee, grade }, index) => {
          const open = expanded?.id === fee.id;
          const form = { ...emptyPaymentForm(), ...(paymentForms[fee.id] || {}) };
          const paymentCategories = categories.filter(({ code, active }) => active ||
            (fee.custom_charges?.[code] ?? fee[`${code}_required`] ?? 0) > (fee.custom_paid?.[code] ?? fee[`${code}_fee`] ?? 0));
          const paymentCategory = paymentCategories.some(({ code }) => code === form.category) ? form.category : paymentCategories[0]?.code;
          const history = paymentsByFee[fee.id];
          const busy = !!savingPayments[fee.id];
          const status = fee.total_balance < 0 ? "Credit" : fee.total_balance === 0 ? "Paid in full" : "Outstanding";
          return <React.Fragment key={fee.id}>
            {(index === 0 || visible[index - 1].grade !== grade) && <tr className="fee-records__group"><th colSpan={7}>{gradeLabel(grade)}</th></tr>}
            <tr className={`fee-record${open ? " fee-record--open" : ""}`}>
              <td data-label="Learner"><strong>{fee.learner_name}</strong><small>{gradeLabel(grade)}{fee.learner_id && ` · ID ${fee.learner_id.slice(-8)}`}</small></td>
              <td data-label="Period">{fee.academic_year || "—"}<small>{fee.term === 0 ? "Legacy / unassigned" : `Term ${fee.term}`}</small></td>
              <td data-label="Charges" className="fee-records__number">{money(fee.total_required)}</td>
              <td data-label="Paid" className="fee-records__number fee-records__paid">{money(fee.total_paid)}</td>
              <td data-label="Balance" className="fee-records__number"><strong>{money(fee.total_balance)}</strong></td>
              <td data-label="Status"><span className={`fee-records__status fee-records__status--${status === "Outstanding" ? "due" : "settled"}`}>{status}</span></td>
              <td data-label="Actions"><div className="fee-records__actions">
                <button type="button" className="fee-records__primary" aria-expanded={open && expanded.view === "payment"} aria-controls={`fee-details-${fee.id}`} onClick={() => toggle(fee, "payment")}>Add payment</button>
                <button type="button" aria-expanded={open && expanded.view === "history"} aria-controls={`fee-details-${fee.id}`} onClick={() => toggle(fee, "history")}>Payment history</button>
                <button type="button" onClick={() => onStatement(fee)}>Statement PDF</button>
                <button type="button" onClick={() => onEdit(fee)}>Edit charges</button>
              </div></td>
            </tr>
            {open && <tr className="fee-record-details"><td colSpan={7}>
              <div id={`fee-details-${fee.id}`} className="fee-records__panel" role="region" aria-label={`${expanded.view === "payment" ? "Payment" : "Payment history"} for ${fee.learner_name}`}>
                <div className="fee-records__panel-heading"><h4>{expanded.view === "payment" ? "Record a payment" : "Payment history"} <span>· {fee.learner_name}</span></h4><button type="button" onClick={() => setExpanded(null)}>Close</button></div>
                {expanded.view === "payment" ? <form onSubmit={(event) => { event.preventDefault(); if (paymentCategory) onPay(fee, paymentCategory); }}>
                  <fieldset disabled={busy} aria-label={`Payment for ${fee.learner_name}`} className="fee-records__payment-fields">
                    <div className="fee-records__payment-grid">
                      <label>Payment category<select aria-label="Payment category" value={paymentCategory ?? ""} onChange={(event) => onPaymentChange(fee.id, "category", event.target.value)}>{paymentCategories.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}</select></label>
                      <label>Payment amount <span className="fee-records__muted">(KES)</span><input aria-label="Payment amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" required value={form.amount} onChange={(event) => onPaymentChange(fee.id, "amount", event.target.value)} /></label>
                      <label>Payment date<input type="date" required value={form.payment_date} onChange={(event) => onPaymentChange(fee.id, "payment_date", event.target.value)} /></label>
                    </div>
                    <details className="fee-records__optional"><summary>Add a receipt reference or note (optional)</summary><div className="fee-records__payment-grid">
                      <label>Payment reference<input placeholder="Receipt / reference" maxLength={100} value={form.reference} onChange={(event) => onPaymentChange(fee.id, "reference", event.target.value)} /></label>
                      <label>Payment note<input placeholder="Note (optional)" value={form.note} onChange={(event) => onPaymentChange(fee.id, "note", event.target.value)} /></label>
                    </div></details>
                    <button className="fee-records__primary" type="submit" disabled={busy || !paymentCategory || !Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0 || !form.payment_date}>{busy ? "Recording payment…" : "Record payment"}</button>
                  </fieldset>
                  {paymentErrors[fee.id] && <p className="fee-records__error" role="alert">{paymentErrors[fee.id]}</p>}
                  {paymentMessages[fee.id] && <p className="fee-records__success" role="status">{paymentMessages[fee.id]}</p>}
                </form> : history ? <>
                  {history.items.length ? <ul className="fee-records__history">{history.items.map((payment) => <li key={payment.id}>
                    <div><strong>{categories.find(({ code }) => code === payment.category)?.label ?? payment.category}</strong><small>{payment.payment_date || "Date unavailable"}{payment.is_opening_balance ? " · Opening balance" : ""}</small>{payment.reference && <small>Reference: {payment.reference}</small>}{payment.note && <small>{payment.note}</small>}</div><strong>KES {money(payment.amount)}</strong>
                  </li>)}</ul> : <p>No payments recorded yet.</p>}
                  {history.total > history.limit && <div className="fee-records__pagination"><button type="button" disabled={history.offset === 0} onClick={() => onHistory(fee.id, Math.max(0, history.offset - 50))}>Previous payments</button><span>{history.offset + 1}–{Math.min(history.offset + history.items.length, history.total)} of {history.total}</span><button type="button" disabled={history.offset + history.limit >= history.total} onClick={() => onHistory(fee.id, history.offset + 50)}>Next payments</button></div>}
                </> : <p role="status">Loading payment history…</p>}
              </div>
            </td></tr>}
          </React.Fragment>;
        })}</tbody>
      </table>
      {filtered.length === 0 && <p className="fee-records__empty">No learners match “{search}”. Try another name or grade.</p>}
      {filtered.length > 0 && <footer className="fee-records__pager" aria-label="Fee records pagination">
        <span aria-live="polite">Showing {start + 1}–{start + visible.length} of {filtered.length} records</span>
        {pageCount > 1 && <div>
          <button type="button" disabled={page === 0} onClick={() => changePage(page - 1)}>Previous fee records</button>
          <span>Page {page + 1} of {pageCount}</span>
          <button type="button" disabled={page + 1 >= pageCount} onClick={() => changePage(page + 1)}>Next fee records</button>
        </div>}
      </footer>}
    </>}
  </div>;
}
