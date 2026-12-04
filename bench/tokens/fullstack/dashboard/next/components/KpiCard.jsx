export default function KpiCard({ label, value, hint }) {
  return (
    <article className="kpi">
      <small>{label}</small>
      <strong>{value}</strong>
      {hint && <span>{hint}</span>}
    </article>
  )
}
