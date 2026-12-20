import React, { useEffect, useRef, useState } from "react";
import LearnerPicker from "./LearnerPicker";
import FeeRecords from "./FeeRecords";
import FeeCategoryManager, { defaultFeeCategories } from "./FeeCategoryManager";
import GradeFeeProgress from "./GradeFeeProgress";
import AcademicCalendarEditor from "./AcademicCalendarEditor";
import "./FeeEntry.css";
import {
  getReports,
  downloadReport,
  getFees,
  getFeeCategories,
  getAcademicCalendar,
  saveFee,
  applyGradeTermFee,
  downloadFeeStatement,
  recordFeePayment,
  getFeePayments,
} from "../api";

const AdminDashboard = ({ token, role, initialFeeId, initialLearner, initialAcademicYear, initialTerm }) => {
  const [dashboard, setDashboard] = useState(null);
  const [feeRecords, setFeeRecords] = useState([]);
  const [categories, setCategories] = useState(defaultFeeCategories);
  const [categoriesAvailable, setCategoriesAvailable] = useState(false);
  const [reportRevision, setReportRevision] = useState(0);
  const [feesAvailable, setFeesAvailable] = useState(false);
  const [academicYear, setAcademicYear] = useState(new Date().getFullYear());
  const [term, setTerm] = useState(getCurrentTerm());
  const [calendar, setCalendar] = useState(null);
  const [calendarEditing, setCalendarEditing] = useState(false);
  const [showAllPeriods, setShowAllPeriods] = useState(false);
  const [feeForm, setFeeForm] = useState(emptyFeeForm(new Date().getFullYear(), getCurrentTerm()));
  const [paymentForms, setPaymentForms] = useState({});
  const [paymentsByFee, setPaymentsByFee] = useState({});
  const [paymentMessages, setPaymentMessages] = useState({});
  const [paymentErrors, setPaymentErrors] = useState({});
  const [reload, setReload] = useState(0);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feeMessage, setFeeMessage] = useState("");
  const [feeError, setFeeError] = useState("");
  const [savingFee, setSavingFee] = useState(false);
  const feePending = useRef(false);
  const [learnerTotalsOpen, setLearnerTotalsOpen] = useState(false);
  const paymentsPending = useRef(new Set());
  const [savingPayments, setSavingPayments] = useState({});
  const [selectedLearner, setSelectedLearner] = useState(null);
  const [reportOffset, setReportOffset] = useState(0);
  const initialFeeApplied = useRef(false);

  const editFeeRecord = (fee) => {
    setSelectedLearner({ id: fee.learner_id, name: fee.learner_name, class_name: fee.grade });
    setFeeForm({ learner_id: fee.learner_id, grade: fee.grade, academic_year: fee.academic_year, term: fee.term,
      ...feeChargeFields(fee) });
    setAcademicYear(fee.academic_year); setTerm(fee.term); setFeeError(""); setFeeMessage("");
    document.getElementById("finance")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (!initialFeeId || loading || initialFeeApplied.current) return;
    const fee = feeRecords.find((item) => item.id === initialFeeId);
    if (fee) { initialFeeApplied.current = true; editFeeRecord(fee); }
  }, [initialFeeId, loading, feeRecords]);

  useEffect(() => {
    if (!initialLearner || loading || initialFeeId || initialFeeApplied.current) return;
    initialFeeApplied.current = true;
    const year = initialAcademicYear || academicYear;
    const selectedTerm = initialTerm || term;
    const existing = feeRecords.find((fee) => fee.learner_id === initialLearner.id && fee.grade === initialLearner.class_name && fee.academic_year === year && fee.term === selectedTerm);
    if (existing) editFeeRecord(existing);
    else {
      setSelectedLearner(initialLearner);
      setAcademicYear(year); setTerm(selectedTerm);
      setFeeForm({ ...emptyFeeForm(year, selectedTerm), learner_id: initialLearner.id, grade: initialLearner.class_name });
    }
  }, [initialLearner, initialAcademicYear, initialTerm, initialFeeId, loading, feeRecords, academicYear, term]);

  useEffect(() => {
    const loadAdminData = async () => {
      setLoading(true);
      const [calendarResult, feesResult, categoryResult] = await Promise.allSettled([
        getAcademicCalendar(token),
        getFees(token),
        getFeeCategories(token),
      ]);
      if (calendarResult.status === "fulfilled") {
        setCalendar(calendarResult.value);
        if (reload === 0) setAcademicYear(calendarResult.value.academic_year);
        if (reload === 0) setTerm(calendarResult.value.current_term);
        setFeeForm((current) => ({
          ...current,
          academic_year: calendarResult.value.academic_year,
          term: calendarResult.value.current_term,
        }));
      } else setError(calendarResult.reason.message || "Failed to load academic calendar.");
      setFeesAvailable(feesResult.status === "fulfilled");
      if (feesResult.status === "fulfilled") setFeeRecords(feesResult.value);
      else setError((current) => current || feesResult.reason.message || "Failed to load fee records.");
      setCategoriesAvailable(categoryResult.status === "fulfilled");
      if (categoryResult.status === "fulfilled") setCategories(categoryResult.value);
      else setError((current) => current || "Could not load fee categories. Retry the dashboard before editing charges.");
      setLoading(false);
    };
    loadAdminData();
  }, [token, reload]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setReportsLoading(true);
    getReports(token, academicYear, term, reportOffset)
      .then((data) => { if (!cancelled) { setDashboard(data); setReportsLoading(false); } })
      .catch((err) => { if (!cancelled) { setDashboard(null); setReportsLoading(false); setError(err.message || "Failed to load dashboard."); } });
    return () => { cancelled = true; };
  }, [token, academicYear, term, reportOffset, reload, reportRevision]);

  const handleFeeChange = (event) => {
    const { name, value } = event.target;
    setFeeForm((current) => ({ ...current, [name]: value }));
  };

  const selectFeeLearner = (learner) => {
    setSelectedLearner(learner);
    setFeeMessage("");
    setFeeError("");
    const existing = feeRecords.find((fee) => fee.learner_id === learner?.id &&
      fee.grade === learner?.class_name && fee.academic_year === academicYear && fee.term === term);
    setFeeForm({
      ...emptyFeeForm(academicYear, term),
      ...feeChargeFields(existing),
      learner_id: learner?.id || "", grade: learner?.class_name || "",
    });
  };

  const updateCategory = (category) => {
    setCategories((current) => current.some(({ code }) => code === category.code)
      ? current.map((item) => item.code === category.code ? category : item) : [...current, category]);
    if (category.active) return;
    setFeeForm((current) => {
      const saved = feeRecords.find((fee) => fee.learner_id === current.learner_id && fee.grade === current.grade &&
        fee.academic_year === academicYear && fee.term === term);
      const field = feeCategories.find(([label]) => label.toLowerCase() === category.code)?.[1];
      if (field) return { ...current, [field]: saved?.[field] ?? 0 };
      const custom = { ...current.custom_charges };
      if (saved?.custom_charges?.[category.code] !== undefined) custom[category.code] = saved.custom_charges[category.code];
      else delete custom[category.code];
      return { ...current, custom_charges: custom };
    });
  };

  const handleTermChange = (event) => {
    const nextTerm = Number(event.target.value);
    const nextYear = nextTerm === 0 ? 0 : (academicYear || calendar?.academic_year || new Date().getFullYear());
    setTerm(nextTerm);
    setReportOffset(0);
    if (nextTerm === 0) setAcademicYear(0);
    else if (academicYear === 0) setAcademicYear(calendar?.academic_year || new Date().getFullYear());
    changeFeePeriod(nextYear, nextTerm);
  };

  const handleYearChange = (event) => {
    const nextYear = Number(event.target.value);
    setAcademicYear(nextYear);
    setReportOffset(0);
    changeFeePeriod(nextYear, term);
  };

  const changeFeePeriod = (nextYear, nextTerm) => {
    setFeeMessage("");
    setFeeForm((current) => {
      const existing = feeRecords.find((fee) => fee.learner_id === current.learner_id &&
        fee.grade === current.grade && fee.academic_year === nextYear && fee.term === nextTerm);
      return { ...current, academic_year: nextYear, term: nextTerm,
        ...feeChargeFields(existing) };
    });
  };

  const handleFeeSubmit = async (event) => {
    event.preventDefault();
    if (feePending.current) return;
    setError("");
    setFeeMessage("");
    setFeeError("");
    const payload = Object.fromEntries(
      Object.entries(feeForm).filter(([key]) => key !== "custom_charges").map(([key, value]) => [
        key,
        ["learner_id", "grade"].includes(key) ? value.trim() : Number(value || 0),
      ])
    );
    const custom = Object.fromEntries(Object.entries(feeForm.custom_charges ?? {}).map(([code, value]) => [code, Number(value || 0)]));
    if (Object.keys(custom).length) payload.custom_charges = custom;
    payload.academic_year = academicYear;
    payload.term = term;
    if (!payload.learner_id || !payload.grade) {
      setFeeError("Select a learner and enter the class.");
      return;
    }
    if ([...feeCategories.map(([, field]) => payload[field]), ...Object.values(custom)].some((amount) => !Number.isFinite(amount) || amount < 0)) {
      setFeeError("Enter a valid amount of zero or more for each fee category.");
      return;
    }
    feePending.current = true;
    setSavingFee(true);
    try {
      const saved = await saveFee(payload, token);
      setFeeRecords((current) => {
        const index = current.findIndex(
          (fee) => fee.learner_id === saved.learner_id && fee.grade === saved.grade &&
            fee.academic_year === saved.academic_year && fee.term === saved.term
        );
        if (index < 0) return [...current, saved].sort((a, b) => b.academic_year - a.academic_year || a.term - b.term || a.grade.localeCompare(b.grade) || a.learner_name.localeCompare(b.learner_name));
        return current.map((fee, i) => (i === index ? saved : fee));
      });
      setFeeMessage(`Saved fees for ${saved.learner_name}, ${saved.academic_year} Term ${saved.term}.`);
      setFeeForm(emptyFeeForm(academicYear, term));
      setSelectedLearner(null);
      try {
        const refreshedDashboard = await getReports(token, academicYear, term, reportOffset);
        setDashboard(refreshedDashboard);
      } catch (refreshError) {
        setError(`Fee record saved, but summary refresh failed: ${refreshError.message}`);
      }
    } catch (err) {
      setFeeError(err.message || "Could not save fee record.");
    } finally {
      feePending.current = false;
      setSavingFee(false);
    }
  };

  const saveGradeTotal = async (grade, cents) => {
    if (feePending.current || paymentsPending.current.size) throw new Error("Wait for the current fee update to finish.");
    feePending.current = true;
    setSavingFee(true);
    try {
      const saved = await applyGradeTermFee({ grade, academic_year: academicYear, term, total_cents: cents }, token);
      setFeeRecords((current) => {
        const records = new Map(current.map((record) => [record.id, record]));
        for (const record of saved) records.set(record.id, record);
        return [...records.values()];
      });
      setFeeForm((current) => {
        const match = saved.find((record) => record.learner_id === current.learner_id && record.grade === current.grade &&
          record.academic_year === current.academic_year && record.term === current.term);
        return match ? { ...current, school_required: match.school_required } : current;
      });
      setReportRevision((revision) => revision + 1);
      return saved.length;
    } finally {
      feePending.current = false;
      setSavingFee(false);
    }
  };

  const handlePaymentChange = (feeId, field, value) => {
    setPaymentForms((current) => ({
      ...current,
      [feeId]: { ...emptyPaymentForm(), ...(current[feeId] || {}), [field]: value },
    }));
  };

  const submitPayment = async (fee, category) => {
    if (paymentsPending.current.has(fee.id)) return;
    if (feePending.current) {
      setPaymentErrors((current) => ({ ...current, [fee.id]: "Wait for the fee update to finish, then try again." }));
      return;
    }
    const form = { ...emptyPaymentForm(), ...(paymentForms[fee.id] || {}) };
    if (category) form.category = category;
    setError("");
    if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0 || !form.payment_date) {
      setPaymentErrors((current) => ({ ...current, [fee.id]: "Enter a valid payment amount and date." }));
      return;
    }
    setPaymentErrors((current) => ({ ...current, [fee.id]: "" }));
    paymentsPending.current.add(fee.id);
    setSavingPayments((current) => ({ ...current, [fee.id]: true }));
    setPaymentMessages((current) => ({ ...current, [fee.id]: "" }));
    try {
      await recordFeePayment(fee.id, { ...form, amount: Number(form.amount) }, token);
      setPaymentForms((current) => ({ ...current, [fee.id]: emptyPaymentForm() }));
      setPaymentMessages((current) => ({ ...current, [fee.id]: "Payment recorded." }));
      const results = await Promise.allSettled([
        getFees(token), getReports(token, academicYear, term, reportOffset), getFeePayments(fee.id, token),
      ]);
      if (results[0].status === "fulfilled") setFeeRecords(results[0].value);
      if (results[1].status === "fulfilled") setDashboard(results[1].value);
      if (results[2].status === "fulfilled") setPaymentsByFee((current) => ({ ...current, [fee.id]: results[2].value }));
      const refreshFailure = results.find((result) => result.status === "rejected");
      if (refreshFailure) setError(`Payment recorded, but the display could not refresh: ${refreshFailure.reason.message}`);
    } catch (err) {
      setPaymentErrors((current) => ({ ...current, [fee.id]: err.message || "Could not record payment." }));
    } finally {
      paymentsPending.current.delete(fee.id);
      setSavingPayments((current) => ({ ...current, [fee.id]: false }));
    }
  };

  const loadPayments = async (feeId, offset = 0) => {
    if (paymentsByFee[feeId]?.offset === offset) return;
    try {
      const payments = await getFeePayments(feeId, token, offset);
      setPaymentsByFee((current) => ({ ...current, [feeId]: payments }));
    } catch (err) {
      setError(err.message || "Could not load payment history.");
    }
  };

  const periodFees = feeRecords.filter((fee) => fee.academic_year === academicYear && fee.term === term);
  const visibleFeeRecords = showAllPeriods ? feeRecords : periodFees;
  const payingLearners = new Set();
  let paidCents = 0;
  let balanceCents = 0;
  for (const fee of periodFees) {
    if (fee.total_paid > 0) payingLearners.add(fee.learner_id);
    paidCents += Math.round(fee.total_paid * 100);
    balanceCents += Math.round(fee.total_balance * 100);
  }
  const feeTotal = [...feeCategories.map(([, field]) => feeForm[field]), ...Object.values(feeForm.custom_charges ?? {})]
    .reduce((total, amount) => total + Math.round((Number(amount) || 0) * 100), 0) / 100;
  const chargeInputs = categories.map((category) => {
    const field = feeCategories.find(([label]) => label.toLowerCase() === category.code)?.[1];
    return { ...category, field, amount: field ? feeForm[field] : feeForm.custom_charges?.[category.code] };
  }).filter(({ active, amount }) => active || Number(amount) > 0);
  const editingFee = feeRecords.some((fee) => fee.learner_id === feeForm.learner_id &&
    fee.grade === feeForm.grade && fee.academic_year === academicYear && fee.term === term);

  if (loading) return <p role="status">Loading dashboard...</p>;

  return (
    <main className="page-shell finance-dashboard">
      <h1>Finance and Reports</h1>
      <div className="grade-students__tabs" aria-label="Browse grade fees">
        {["7", "8", "9"].map((grade) => <a key={grade} href={`/admin/finance/grade-${grade}`}>Grade {grade} fees</a>)}
      </div>
      {reportsLoading && <p role="status">Loading reports…</p>}
      {dashboard?.total === 0 && <p>No report records for this period.</p>}
      {!reportsLoading && !dashboard && <p>No report data is available yet.</p>}

      <section id="reporting-period" style={{ scrollMarginTop: "84px" }}>
        <h2>Academic calendar and reporting period</h2>
        <label>Academic year <input type="number" min="2000" max="2200" value={academicYear} disabled={term === 0 || calendarEditing} onChange={handleYearChange} /></label>{" "}
        <label>Term <select value={term} disabled={calendarEditing} onChange={handleTermChange}>
          {[1, 2, 3].map((number) => { const info = calendar?.terms.find((item) => item.term === number); return <option key={number} value={number}>Term {number}{info ? ` — ${info.months} (${info.instruction_weeks} weeks)` : ""}</option>; })}
          <option value={0}>Legacy / unassigned</option>
        </select></label>{" "}
        <label><input type="checkbox" checked={showAllPeriods} onChange={(event) => setShowAllPeriods(event.target.checked)} /> Show all saved terms</label>
        {academicYear >= 2000 && academicYear <= 2200 && <AcademicCalendarEditor token={token} year={academicYear} onCalendarChange={setCalendar} onEditingChange={setCalendarEditing} />}
      </section>

      <section id="reports">
        <h2>School Fees Summary</h2>
        <p>{term === 0 ? "Legacy / unassigned" : `${academicYear} · Term ${term}`}</p>
        {feesAvailable ? <dl className="school-fees-summary">
          <div><dt>Total number of learners paid</dt><dd>{payingLearners.size}</dd><small>Includes partial payments.</small></div>
          <div><dt>Total fees needed per learner</dt><dd><a href="#learner-fee-totals" onClick={() => setLearnerTotalsOpen(true)}>View learner totals</a></dd></div>
          <div><dt>Total fees paid</dt><dd>{formatFeeCents(paidCents)}</dd></div>
          <div><dt>Total balance</dt><dd>{formatFeeCents(balanceCents)}</dd></div>
        </dl> : <p>Fee totals are unavailable. Retry the dashboard to load fee records.</p>}
        {role === "admin" && term > 0 && academicYear >= 2000 && academicYear <= 2200 && <div className="school-grade-fees" key={`${academicYear}-${term}`}>
          <h3>Set fees by grade</h3>
          <p>Enter one total per learner for {academicYear}, Term {term}. Applying it updates existing grade records and creates records for enrolled learners without fees for this term. The School charge adjusts to reach the total.</p>
          <div className="school-fees-summary">
            {["7", "8", "9"].map((grade) => {
              const totals = new Set(periodFees.filter((fee) => fee.grade.trim().toLowerCase().replace(/^grade\s*/, "") === grade)
                .map((fee) => Math.round(fee.total_required * 100)));
              return <GradeFeeInput key={grade} grade={grade} totals={totals} disabled={savingFee || Object.values(savingPayments).some(Boolean)} onSave={saveGradeTotal} />;
            })}
          </div>
        </div>}
        {feesAvailable && <details open={learnerTotalsOpen} onToggle={(event) => setLearnerTotalsOpen(event.currentTarget.open)} id="learner-fee-totals" className="school-fee-totals">
          <summary>Learner fee breakdown</summary>
          {learnerTotalsOpen && (periodFees.length === 0 ? <p>No learner fees have been set for this period.</p> : <div className="school-fee-table"><table aria-label="Learner term fees">
            <thead><tr><th scope="col">Learner</th><th scope="col">Grade</th><th scope="col">Fees needed for this term (KES)</th><th scope="col">Paid</th><th scope="col">Balance</th></tr></thead>
            <tbody>{periodFees.map((fee) => <tr key={fee.id}>
              <th scope="row">{fee.learner_name} <small>· ID {fee.learner_id.slice(-8)}</small></th><td>{fee.grade}</td>
              <td>{formatFeeCents(Math.round(fee.total_required * 100))}</td>
              <td>{formatFeeCents(Math.round(fee.total_paid * 100))}</td><td>{formatFeeCents(Math.round(fee.total_balance * 100))}</td>
            </tr>)}</tbody>
          </table></div>)}
        </details>}
        {role === "admin" && <a className="school-fees-action" href="#finance">Set learner fees for this term</a>}
      </section>

      <GradeFeeProgress fees={periodFees} available={feesAvailable} period={term === 0 ? "Legacy / unassigned" : `${academicYear} · Term ${term}`} />

      {/* Export Buttons - only for admins */}
      {role === "admin" && (
        <div style={{ marginTop: "20px" }}>
          <h3>Export fee summaries</h3>
          <button onClick={() => downloadReport("csv", token, academicYear, term).catch((err) => setError(err.message))}>Download CSV</button>
          <button onClick={() => downloadReport("pdf", token, academicYear, term).catch((err) => setError(err.message))} style={{ marginLeft: "10px" }}>
            Download PDF
          </button>
        </div>
      )}

      {/* Learners by Grade */}
      <section id="learner-records">
        <h2>Learners</h2>
        <p>{dashboard?.total ?? 0} fee records for the selected period.</p>
        <button type="button" disabled={reportOffset === 0} onClick={() => setReportOffset(Math.max(0, reportOffset - 50))}>Previous reports</button>{" "}
        <button type="button" disabled={reportOffset + 50 >= (dashboard?.total ?? 0)} onClick={() => setReportOffset(reportOffset + 50)}>Next reports</button>
        {Object.entries(dashboard?.grades || {}).map(([grade, learners]) => (
          <div key={grade} style={{ marginBottom: "30px" }}>
            <h3>{grade}</h3>
            <div className="school-fee-table"><table aria-label={`Grade ${grade} learner fees`}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Total Required</th>
                  <th scope="col">Total Paid</th>
                  <th scope="col">Balance</th>
                  <th scope="col">Fee Statement</th>
                </tr>
              </thead>
              <tbody>
                {learners.map(l => (
                  <tr key={l.fees.id}>
                    <td>{l.learner_name}</td>
                    <td>{formatFeeCents(Math.round(l.fees.total_required * 100))}</td>
                    <td>{formatFeeCents(Math.round(l.fees.total_paid * 100))}</td>
                    <td>{formatFeeCents(Math.round(l.fees.total_balance * 100))}</td>
                    <td><button type="button" onClick={() => downloadFeeStatement(l.fees.id, l.learner_name, token).catch((err) => setError(err.message))}>Statement PDF</button></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        ))}
      </section>

      <section id="finance" style={{ marginTop: "32px", scrollMarginTop: "84px" }}>
        <div className="fee-entry">
          <header className="fee-entry__header">
            <div><p className="fee-entry__eyebrow">SCHOOL FINANCE</p>
              <h2>Enter learner fees</h2>
              <p>Select a learner, enter their charges, then save.</p>
            </div>
            <a className="fee-entry__period" href="#reporting-period" title="Change academic year or term">{term === 0 ? "Legacy / unassigned" : `${academicYear} · Term ${term}`} <span>Change period ↗</span></a>
          </header>
          {role === "admin" && categoriesAvailable && <FeeCategoryManager token={token} categories={categories} disabled={savingFee}
            onChange={updateCategory} />}
          <form onSubmit={handleFeeSubmit} aria-label="Learner fees">
            <fieldset className="fee-entry__fields" disabled={savingFee || !categoriesAvailable}>
              <div className="fee-entry__layout">
                <div className="fee-entry__learner">
                  <h3><span className="fee-entry__step">1</span> Choose a learner</h3>
                  <LearnerPicker token={token} value={selectedLearner} onChange={selectFeeLearner} allowCreate={false} />
                  <p className="fee-entry__hint">Register new learners on the <a href="/admin/students">Students page</a>, then select them here.</p>
                  <label className="fee-entry__grade">Grade <input name="grade" value={feeForm.grade} onChange={handleFeeChange} required placeholder="Filled from learner record" maxLength={50} /></label>
                  <p className="fee-entry__hint">{editingFee ? "Saved charges loaded. You can update them below; recorded payments stay unchanged." : "The learner’s grade fills automatically. Adjust it only if needed for this term."}</p>
                </div>
                <div className="fee-entry__charges">
                  <h3><span className="fee-entry__step">2</span> Enter fee amounts</h3>
                  <p className="fee-entry__hint">Amounts in KES. Leave 0 for categories that do not apply.</p>
                  <div className="fee-entry__amounts">
                    {chargeInputs.map(({ code, label, field, active, amount }) => (
                      <fieldset className="fee-entry__amount" key={code}>
                        <legend>{label}{!active ? " (removed)" : ""}</legend>
                        <label><span className="fee-entry__sr-only">Required</span><span className="fee-entry__currency" aria-hidden="true">KES</span>
                          <input aria-label="Required" type="number" inputMode="decimal" min="0" step="0.01" name={field} value={amount ?? 0}
                            onChange={field ? handleFeeChange : (event) => {
                              const value = event.target.value;
                              setFeeForm((current) => ({ ...current, custom_charges: { ...current.custom_charges, [code]: value } }));
                            }} onFocus={(event) => event.target.select()} />
                        </label>
                      </fieldset>
                    ))}
                  </div>
                  <div className="fee-entry__total"><span>Total charges<small>{term === 0 ? "Unassigned period" : `${academicYear} · Term ${term}`}</small></span><output aria-label="Total charges">KES {feeTotal.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</output></div>
                </div>
              </div>
              <footer className="fee-entry__footer">
                <p>Charges set what is owed.<br /><span>Record money received under Fee records below.</span></p>
                <div className="fee-entry__actions">
                  <button className="fee-entry__clear" type="button" onClick={() => { setFeeForm(emptyFeeForm(academicYear, term)); setSelectedLearner(null); setFeeMessage(""); setFeeError(""); }}>Clear</button>
                  <button className="fee-entry__save" type="submit" disabled={!feeForm.learner_id || !feeForm.grade.trim()}>{savingFee ? "Saving fee record…" : "Save fee record"}</button>
                </div>
              </footer>
            </fieldset>
          </form>
          {feeError && <p className="fee-entry__error" role="alert">{feeError}</p>}
          {feeMessage && <p className="fee-entry__success" role="status">{feeMessage}</p>}
        </div>
        <FeeRecords records={visibleFeeRecords} categories={categories} paymentForms={paymentForms} emptyPaymentForm={emptyPaymentForm}
          savingPayments={savingPayments} paymentMessages={paymentMessages} paymentErrors={paymentErrors}
          paymentsByFee={paymentsByFee} onPaymentChange={handlePaymentChange} onPay={submitPayment} onHistory={loadPayments}
          onStatement={(fee) => downloadFeeStatement(fee.id, fee.learner_name, token).catch((err) => setError(err.message))}
          onEdit={editFeeRecord} />
      </section>

      {error && <><p role="alert" style={{ color: "red" }}>{error}</p><button type="button" onClick={() => { setError(""); setReload(n => n + 1); }}>Retry dashboard</button></>}
    </main>
  );
};

function GradeFeeInput({ grade, totals, disabled, onSave }) {
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (disabled) return;
    setMessage("");
    setError("");
    const cents = Math.round(Number(amount) * 100);
    if (!amount.trim() || !Number.isSafeInteger(cents) || cents < 0 || cents > 999_999_999_999) {
      setError("Enter a valid fee amount of zero or more.");
      return;
    }
    try {
      const count = await onSave(grade, cents);
      setDraft(null);
      setMessage(count ? `Applied to ${count} ${count === 1 ? "learner" : "learners"}.` : "No learners to update for this grade and term.");
    } catch (err) {
      setError(err.message || "Could not save the term fee.");
    }
  }
  const amount = draft ?? (totals.size === 1 ? ([...totals][0] / 100).toFixed(2) : "");
  return <form className="school-fee-inline school-grade-fee" onSubmit={submit}>
    <h4>Grade {grade}</h4>
    <label>Term fee per learner (KES)<input aria-label={`Grade ${grade} term fee per learner`} type="number" inputMode="decimal" min="0" max="9999999999.99" step="0.01" required
      value={amount} disabled={disabled} onChange={(event) => { setDraft(event.target.value); setMessage(""); setError(""); }} /></label>
    {totals.size > 1 && <small>Existing fees vary.</small>}
    <button type="submit" disabled={disabled || !amount}>Apply to Grade {grade}</button>
    {message && <small role="status">{message}</small>}
    {error && <small role="alert">{error}</small>}
  </form>;
}

function formatFeeCents(cents) {
  return `KES ${(cents / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const feeCategories = [
  ["PTA", "pta_required"],
  ["Remedials", "remedials_required"],
  ["Welfare", "welfare_required"],
  ["Lunch", "lunch_required"],
  ["School", "school_required"],
];

function feeChargeFields(fee) {
  return { ...Object.fromEntries(feeCategories.map(([, field]) => [field, fee?.[field] ?? 0])), custom_charges: fee?.custom_charges ?? {} };
}

function getCurrentTerm() {
  const month = new Date().getMonth() + 1;
  if (month <= 4) return 1;
  if (month <= 8) return 2;
  return 3;
}

function localToday() {
  const today = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

function emptyPaymentForm() {
  return { category: "pta", amount: "", payment_date: localToday(), reference: "", note: "" };
}

function emptyFeeForm(academicYear, term) {
  return {
    learner_id: "", grade: "",
    academic_year: academicYear,
    term,
    pta_required: 0,
    remedials_required: 0,
    welfare_required: 0,
    lunch_required: 0,
    school_required: 0,
  };
}

export default AdminDashboard;
