import React, { useEffect, useRef, useState } from "react";
import { getAcademicCalendar, saveAcademicCalendar } from "../api";
import "./AcademicCalendarEditor.css";

const formatDate = (value) => value ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00`)) : "Not set";
const toDraft = (data) => data.terms.map((term) => ({ term: term.term, start_date: term.start_date || "", end_date: term.end_date || "",
  instruction_weeks: term.instruction_weeks, holiday_after_weeks: term.holiday_after_weeks, holiday_after: term.holiday_after }));

export default function AcademicCalendarEditor({ token, year, onCalendarChange, onEditingChange }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState([]);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setData(null); setError(""); setMessage(""); setEditing(false); onEditingChange(false);
    getAcademicCalendar(token, year).then((result) => {
      if (active) { setData(result); onCalendarChange(result); setLoading(false); }
    }).catch((err) => { if (active) { setError(err.message || "Could not load this calendar."); setLoading(false); } });
    return () => { active = false; };
  }, [token, year, reload, onCalendarChange, onEditingChange]);

  const change = (index, field, value) => setDraft((current) => current.map((term, i) => i === index ? { ...term, [field]: value } : term));
  const cancel = () => { setEditing(false); onEditingChange(false); setError(""); };
  const save = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    setError(""); setMessage("");
    const terms = draft.map((term) => ({ ...term, instruction_weeks: Number(term.instruction_weeks), holiday_after_weeks: Number(term.holiday_after_weeks), holiday_after: term.holiday_after.trim() }));
    for (const [i, term] of terms.entries()) {
      if (!term.start_date || !term.end_date || !term.start_date.startsWith(`${year}-`) || !term.end_date.startsWith(`${year}-`)) { setError(`Term ${term.term}: enter opening and closing dates within ${year}.`); return; }
      if (term.end_date < term.start_date) { setError(`Term ${term.term}: closing date must follow the opening date.`); return; }
      if (i && term.start_date <= terms[i - 1].end_date) { setError("Term dates must be in order and must not overlap."); return; }
      if (!Number.isInteger(term.instruction_weeks) || term.instruction_weeks < 1 || term.instruction_weeks > 20) { setError(`Term ${term.term}: enter school weeks as a whole number from 1 to 20.`); return; }
      if (!Number.isInteger(term.holiday_after_weeks) || term.holiday_after_weeks < 0 || term.holiday_after_weeks > 16 || !term.holiday_after) { setError(`Term ${term.term}: enter holiday weeks (0–16) and a holiday label.`); return; }
    }
    pending.current = true; setSaving(true);
    try {
      const saved = await saveAcademicCalendar(year, { revision: data.revision, terms }, token);
      setData(saved); onCalendarChange(saved); setEditing(false); onEditingChange(false);
      setMessage(`Academic calendar for ${year} saved.`);
    } catch (err) { setError(err.message || "Could not save the calendar. Your entries have been kept."); }
    finally { pending.current = false; setSaving(false); }
  };

  return <div className="academic-calendar">
    <header className="academic-calendar__header"><div><h3>{year} academic calendar</h3><p>{data?.is_saved ? "School dates and holidays for this year." : "Default template · Add dates and save a calendar for this year."}</p></div>
      {!editing && data && <button type="button" onClick={() => { setDraft(toDraft(data)); setEditing(true); onEditingChange(true); setMessage(""); }}>{data.is_saved ? "Edit calendar" : "Add calendar"}</button>}
    </header>
    {loading && <p role="status">Loading academic calendar…</p>}
    {error && <p role="alert" className="academic-calendar__error">{error}</p>}
    {!loading && !data && <button type="button" onClick={() => setReload((value) => value + 1)}>Retry calendar</button>}
    {message && <p role="status" className="academic-calendar__success">{message}</p>}
    {data && !editing && <div className="academic-calendar__table-wrap"><table aria-label={`${year} academic calendar`}>
      <thead><tr><th>Term</th><th>Opening</th><th>Closing</th><th>School weeks</th><th>Holiday after term</th></tr></thead>
      <tbody>{data.terms.map((term) => <tr key={term.term}><th scope="row">Term {term.term}</th><td>{formatDate(term.start_date)}</td><td>{formatDate(term.end_date)}</td><td>{term.instruction_weeks}</td><td>{term.holiday_after_weeks} weeks <small>{term.holiday_after}</small></td></tr>)}</tbody>
    </table></div>}
    {editing && <form onSubmit={save} aria-label={`Edit ${year} calendar`}>
      <p className="academic-calendar__hint">Set the three terms for {year}. School weeks and holiday weeks are editable planning totals, independent of dates. Dates must stay within this year and terms must not overlap. Cancel editing before switching years.</p>
      <fieldset disabled={saving} className="academic-calendar__fields">
        <div className="academic-calendar__terms">{draft.map((term, index) => <fieldset key={term.term} className="academic-calendar__term"><legend>Term {term.term}</legend>
          <label>Opening date<input type="date" required min={`${year}-01-01`} max={`${year}-12-31`} value={term.start_date} onChange={(event) => change(index, "start_date", event.target.value)} /></label>
          <label>Closing date<input type="date" required min={term.start_date || `${year}-01-01`} max={`${year}-12-31`} value={term.end_date} onChange={(event) => change(index, "end_date", event.target.value)} /></label>
          <label>School weeks<input type="number" required min="1" max="20" step="1" value={term.instruction_weeks} onChange={(event) => change(index, "instruction_weeks", event.target.value)} /></label>
          <label>Holiday weeks<input type="number" required min="0" max="16" step="1" value={term.holiday_after_weeks} onChange={(event) => change(index, "holiday_after_weeks", event.target.value)} /></label>
          <label>Holiday label<input required maxLength={100} value={term.holiday_after} onChange={(event) => change(index, "holiday_after", event.target.value)} /></label>
        </fieldset>)}</div>
        <footer><button type="button" className="academic-calendar__cancel" onClick={cancel}>Cancel</button><button type="submit">{saving ? "Saving calendar…" : "Save calendar"}</button></footer>
      </fieldset>
      {error && <button type="button" disabled={saving} className="academic-calendar__cancel" onClick={() => setReload((value) => value + 1)}>Discard edits and reload calendar</button>}
    </form>}
  </div>;
}
