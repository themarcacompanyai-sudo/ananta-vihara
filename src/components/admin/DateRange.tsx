/** GET form for a date range; keeps other query parameters out of the way. */
export function DateRange({ from, to, extra }: { from: string; to: string; extra?: React.ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-3">
      <label>
        <span className="adm-label">From</span>
        <input type="date" name="from" defaultValue={from} className="adm-input" />
      </label>
      <label>
        <span className="adm-label">To</span>
        <input type="date" name="to" defaultValue={to} className="adm-input" />
      </label>
      {extra}
      <button className="adm-btn adm-btn-secondary">Apply</button>
    </form>
  );
}
