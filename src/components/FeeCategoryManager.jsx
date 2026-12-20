import { useRef, useState } from "react";
import { addFeeCategory, setFeeCategoryStatus } from "../api";

export const defaultFeeCategories = ["PTA", "Remedials", "Welfare", "Lunch", "School"].map((label) => ({
  code: label.toLowerCase(), label, active: true,
}));

export default function FeeCategoryManager({ token, categories, onChange, disabled }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function update(action, clearLabel = false) {
    if (pending.current || disabled) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      onChange(await action());
      if (clearLabel) setLabel("");
    } catch (err) {
      setError(err.message || "Could not update the fee categories.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <details className="fee-category-manager">
    <summary>Manage fee categories</summary>
    <p>Remove a category to hide it from new fee entry. Existing charges and payments stay on their statements. You can restore a category later.</p>
    <form onSubmit={(event) => { event.preventDefault(); if (label.trim()) update(() => addFeeCategory(label.trim(), token), true); }}>
      <label>New category name<input value={label} onChange={(event) => setLabel(event.target.value)} required maxLength={40} placeholder="e.g. Transport" /></label>
      <button type="submit" disabled={busy || disabled || !label.trim()}>Add category</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <ul>{categories.map(({ code, label: name, active }) => <li key={code}>
      <span>{name}{!active && <small> · Removed</small>}</span>
      <button type="button" disabled={busy || disabled} aria-label={`${active ? "Remove" : "Restore"} ${name}`} onClick={() => update(() => setFeeCategoryStatus(code, !active, token))}>{active ? "Remove" : "Restore"}</button>
    </li>)}</ul>
  </details>;
}
