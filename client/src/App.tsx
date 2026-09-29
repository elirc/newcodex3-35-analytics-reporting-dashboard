const rows = [
  { label: "Jan", value: 124 },
  { label: "Feb", value: 138 },
  { label: "Mar", value: 161 }
];

export default function App() {
  return (
    <main>
      <header>
        <h1>Reporting Dashboard</h1>
        <p>Saved filters, chart queries, exports, and scheduled email reports.</p>
      </header>
      <section className="cards">
        <article><span>Revenue</span><strong>$423.7k</strong></article>
        <article><span>Exports queued</span><strong>3</strong></article>
        <article><span>Scheduled reports</span><strong>7</strong></article>
      </section>
      <section className="chart">
        {rows.map((row) => <div key={row.label}><span>{row.label}</span><strong style={{ width: `${row.value / 2}%` }} /></div>)}
      </section>
    </main>
  );
}
