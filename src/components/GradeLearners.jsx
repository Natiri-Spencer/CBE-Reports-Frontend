import React, { useEffect, useRef, useState } from "react";
import { createLearner, getLearners } from "../api";

export default function GradeLearners({ token, grade }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(null);
  const [page, setPage] = useState({ items: [], total: 0, limit: 10, offset: 0 });
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError("");
    getLearners(token, { grade, search, offset, limit: 10 }).then((result) => {
      if (active) { setPage(result); setLoading(false); }
    }).catch((err) => { if (active) { setLoadError(err.message || "Could not load learners."); setLoading(false); } });
    return () => { active = false; };
  }, [token, grade, search, offset, reload]);
  const add = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    if (!name.trim()) { setError("Enter the learner’s full name."); return; }
    pending.current = true; setSaving(true); setError(""); setAdded(null);
    try {
      const learner = await createLearner({ name: name.trim(), class_name: grade }, token);
      setAdded(learner); setName(""); setReload((value) => value + 1);
    } catch (err) { setError(err.message || "Could not add the learner. Your entry has been kept."); }
    finally { pending.current = false; setSaving(false); }
  };
  return <div className="grade-learners">
    <aside className="grade-learners__add" aria-label={`Add a Grade ${grade} learner`}>
      <span className="grade-learners__badge">GRADE {grade}</span><h2>Add a learner</h2><p>Enter a name to add a learner to this grade.</p>
      <form onSubmit={add} aria-label="Add learner">
        <fieldset disabled={saving}>
          <label>Learner full name<input required maxLength={255} autoComplete="off" placeholder="e.g. Alex Kamau" value={name} onChange={(event) => { setName(event.target.value); setError(""); }} /></label>
          <label>Grade<input readOnly value={`Grade ${grade}`} /></label>
          <button type="submit" disabled={!name.trim()}>{saving ? "Adding learner…" : "Add learner"}</button>
        </fieldset>
      </form>
      {error && <p role="alert" className="grade-learners__error">{error}</p>}
      {added && <div className="grade-learners__success"><p role="status">{added.name} added to Grade {grade}.</p></div>}
    </aside>
    <div className="grade-learners__directory">
      <header><div><h2>Grade {grade} learners</h2><p>{loading ? "Loading learners…" : `${page.total} ${search ? "matching " : ""}${page.total === 1 ? "learner" : "learners"}${search ? "" : " in this grade"}`}</p></div>
        <label>Search grade learners<input type="search" placeholder="Search learner name" value={search} onChange={(event) => { setSearch(event.target.value); setOffset(0); }} /></label>
      </header>
      {loading && <p role="status">Loading Grade {grade} learners…</p>}
      {loadError ? <div role="alert"><p>{loadError}</p><button type="button" onClick={() => setReload((value) => value + 1)}>Retry learners</button></div> : !loading && <>
        {page.items.length ? <ul className="grade-learners__list">{page.items.map((learner) => <li key={learner.id}><div><strong>{learner.name}</strong><small>Grade {grade} · ID {learner.id.slice(-8)}</small></div></li>)}</ul> : <p className="grade-learners__empty">{search ? "No learners match your search." : `No learners in Grade ${grade} yet. Add the first learner using the form.`}</p>}
        {page.total > page.limit && <div className="grade-learners__pagination"><button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 10))}>Previous learners</button><span>{offset + 1}–{Math.min(offset + page.items.length, page.total)} of {page.total}</span><button type="button" disabled={offset + page.limit >= page.total} onClick={() => setOffset(offset + 10)}>Next learners</button></div>}
      </>}
    </div>
  </div>;
}
