import { useEffect, useState } from "react";
import { getAcademicCalendar, getMarks } from "../api";
import "./GradeStudents.css";
import "./Academics.css";

const subjects = [
  ["mathematics", "Mathematics"], ["english", "English"], ["kiswahili", "Kiswahili"],
  ["creative_arts", "Creative Arts"], ["integrated_science", "Integrated Science"],
  ["pretechnical", "Pretechnical"], ["agriculture", "Agriculture"],
  ["social_studies", "Social Studies"], ["cre", "CRE"],
];
const pageSize = 50;

export default function Academics({ token }) {
  const [period, setPeriod] = useState(null);
  const [calendarError, setCalendarError] = useState("");
  const [calendarRetry, setCalendarRetry] = useState(0);
  const [grade, setGrade] = useState("7");
  const [subject, setSubject] = useState("");
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    setCalendarError("");
    getAcademicCalendar(token).then((calendar) => {
      if (active) setPeriod({ year: String(calendar.academic_year), term: calendar.current_term });
    }).catch((error) => { if (active) setCalendarError(error.message || "Could not load the academic period."); });
    return () => { active = false; };
  }, [token, calendarRetry]);

  const validYear = period && /^\d{4}$/.test(period.year) && Number(period.year) >= 2000 && Number(period.year) <= 2200;
  const context = JSON.stringify([token, period?.year, period?.term, grade, offset, reload]);
  useEffect(() => {
    if (!validYear) return;
    let active = true;
    setResult({ context, loading: true });
    getMarks(token, Number(period.year), period.term, undefined, offset, pageSize, grade)
      .then((page) => { if (active) setResult({ context, page }); })
      .catch((error) => { if (active) setResult({ context, error: error.message || "Could not load subject marks." }); });
    return () => { active = false; };
  }, [token, period?.year, period?.term, grade, offset, reload, validYear, context]);

  const current = result?.context === context ? result : null;
  const loading = validYear && (!current || current.loading);
  const page = current?.page;
  const visibleSubjects = subjects.filter(([field]) => !subject || field === subject);
  const changePeriod = (field, value) => { setPeriod((currentPeriod) => ({ ...currentPeriod, [field]: value })); setOffset(0); };

  return <main className="page-shell grade-students academics-page">
    <header className="grade-students__header"><div>
      <p className="grade-students__eyebrow">ACADEMICS</p><h1>Learner performance</h1>
      <p>View subject marks saved by teachers. Choose a grade, academic year and term.</p>
    </div></header>
    <div className="grade-students__tabs" role="group" aria-label="Academic grades">
      {["7", "8", "9"].map((item) => <button type="button" key={item} aria-pressed={grade === item} onClick={() => { setGrade(item); setOffset(0); }}>Grade {item}</button>)}
    </div>
    {!period && !calendarError && <p role="status">Loading academic period…</p>}
    {calendarError && <div role="alert" className="grade-students__error"><p>{calendarError}</p><button type="button" onClick={() => setCalendarRetry((value) => value + 1)}>Retry academic period</button></div>}
    {period && <>
      <section className="grade-students__period" aria-label="Academic filters">
        <label>Academic year<input type="number" min="2000" max="2200" step="1" value={period.year} onChange={(event) => changePeriod("year", event.target.value)} /></label>
        <label>Term<select value={period.term} onChange={(event) => changePeriod("term", Number(event.target.value))}>{[1, 2, 3].map((term) => <option key={term} value={term}>Term {term}</option>)}</select></label>
        <label>Subject<select value={subject} onChange={(event) => setSubject(event.target.value)}><option value="">All subjects</option>{subjects.map(([field, label]) => <option key={field} value={field}>{label}</option>)}</select></label>
      </section>
      {!validYear && <p role="alert">Enter an academic year between 2000 and 2200.</p>}
      {loading && <p role="status">Loading Grade {grade} subject marks…</p>}
      {current?.error && <div role="alert" className="grade-students__error"><p>{current.error}</p><button type="button" onClick={() => setReload((value) => value + 1)}>Retry subject marks</button></div>}
      {validYear && page && <section aria-labelledby="subject-performance-title" className="academics-results">
        <header><div><h2 id="subject-performance-title">Grade {grade} subject performance</h2><p>{period.year} · Term {period.term} · {page.total} saved {page.total === 1 ? "record" : "records"}</p></div>
          <button type="button" onClick={() => setReload((value) => value + 1)}>Refresh marks</button>
        </header>
        <p>Scores are out of 100. A dash means no mark is available.</p>
        {page.items.length === 0 ? <p>No saved subject marks for Grade {grade} in this period.</p> : <>
          <div className="academics-results__table" tabIndex={0} role="region" aria-label="Scrollable subject marks">
            <table aria-label="Learner subject marks"><thead><tr><th scope="col">Learner</th>{visibleSubjects.map(([field, label]) => <th scope="col" key={field}>{label}</th>)}</tr></thead>
              <tbody>{page.items.map((record) => <tr key={record.id}><th scope="row">{record.name}<small>Grade {grade} · ID {record.learner_id.slice(-8)}</small></th>{visibleSubjects.map(([field]) => <td key={field}>{record[field] ?? "—"}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="academics-results__pagination">
            <span>{offset + 1}–{Math.min(offset + page.items.length, page.total)} of {page.total}</span>
            <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>Previous learners</button>
            <button type="button" disabled={offset + pageSize >= page.total} onClick={() => setOffset(offset + pageSize)}>Next learners</button>
          </div>
        </>}
      </section>}
    </>}
  </main>;
}
