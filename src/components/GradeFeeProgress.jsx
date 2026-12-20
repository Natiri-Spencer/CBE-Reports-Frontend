const grades = ["7", "8", "9"];
const percent = new Intl.NumberFormat("en-KE", { style: "percent", maximumFractionDigits: 1 });

export default function GradeFeeProgress({ fees, available, period }) {
  const summaries = new Map(grades.map((grade) => [grade, newSummary()]));
  for (const fee of fees) {
    const label = fee.grade.trim();
    const normalized = label.toLowerCase().replace(/^grade\s*/, "");
    const grade = grades.includes(normalized) ? normalized : label;
    const summary = summaries.get(grade) ?? newSummary();
    summary.learners.add(fee.learner_id);
    if (fee.total_paid > 0) summary.paying.add(fee.learner_id);
    summary.required += Math.round(fee.total_required * 100);
    summary.paid += Math.round(fee.total_paid * 100);
    summary.balance += Math.round(fee.total_balance * 100);
    summaries.set(grade, summary);
  }

  const points = grades.map((grade, index) => {
    const summary = summaries.get(grade);
    return { grade, summary, x: 124 + index * 150, rate: summary.required > 0 ? summary.paid / summary.required : null };
  });
  const scale = Math.max(1, Math.ceil(Math.max(...points.map(({ rate }) => rate ?? 0))));
  const plotY = (rate) => 156 - (rate / scale) * 128;

  return <section id="grade-fee-progress" className="grade-fee-progress" aria-labelledby="grade-fee-progress-heading">
    <h2 id="grade-fee-progress-heading">Grade Summaries</h2>
    <p>{period}</p>
    {!available ? <p>Grade fee data is unavailable. Retry the dashboard to load fee records.</p> : <>
      <div className="school-fee-table"><table aria-label="Grade fee summaries">
        <thead><tr><th scope="col">Grade</th><th scope="col">Learners</th><th scope="col">Required</th><th scope="col">Paid</th><th scope="col">Balance</th></tr></thead>
        <tbody>{[...summaries].map(([grade, summary]) => <tr key={grade}>
          <th scope="row">{grade}</th><td>{summary.learners.size}</td><td>{money(summary.required)}</td><td>{money(summary.paid)}</td><td>{money(summary.balance)}</td>
        </tr>)}</tbody>
      </table></div>
      <figure className="grade-fee-chart">
        <figcaption><h3>Fee collection by grade</h3><p>Percentage of required fees collected. Learner counts include partial payments.</p></figcaption>
        {points.some(({ rate }) => rate !== null) ? <svg viewBox="0 0 500 190" role="img" aria-label={`Fee collection by grade, ${period}`}>
          <title>Percentage of required fees collected in Grades 7, 8, and 9</title>
          {[0, .25, .5, .75, 1].map((tick) => <g key={tick}>
            <line x1="62" x2="478" y1={plotY(tick * scale)} y2={plotY(tick * scale)} className="grade-fee-chart__grid" />
            <text x="54" y={plotY(tick * scale) + 4} textAnchor="end">{percent.format(tick * scale)}</text>
          </g>)}
          {points.slice(1).map((point, index) => {
            const previous = points[index];
            return previous.rate !== null && point.rate !== null && <line key={point.grade} x1={previous.x} y1={plotY(previous.rate)} x2={point.x} y2={plotY(point.rate)} className="grade-fee-chart__line" />;
          })}
          {points.map(({ grade, x, rate }) => <g key={grade}>
            <text x={x} y="179" textAnchor="middle">Grade {grade}</text>
            {rate !== null && <circle cx={x} cy={plotY(rate)} r="5" className="grade-fee-chart__point"><title>{`Grade ${grade}: ${percent.format(rate)} collected`}</title></circle>}
          </g>)}
        </svg> : <p>No required fees have been recorded for Grades 7–9 in this period.</p>}
        <dl className="school-fees-summary grade-fee-chart__values">
          {points.map(({ grade, rate, summary }) => <div key={grade}>
            <dt>Grade {grade}</dt><dd>{rate === null ? "No fees set" : `${percent.format(rate)} collected`}</dd>
            <small>{summary.paying.size} of {summary.learners.size} learners with fee records have paid</small>
          </div>)}
        </dl>
      </figure>
    </>}
  </section>;
}

function newSummary() {
  return { learners: new Set(), paying: new Set(), required: 0, paid: 0, balance: 0 };
}

function money(cents) {
  return `KES ${(cents / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
