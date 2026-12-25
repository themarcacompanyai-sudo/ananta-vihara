"use client";

import { useState } from "react";
import type { CheckedRow } from "@/server/services/booking-import";
import { MAX_SHEET_ROWS, SHEET_COLUMNS, parseCsv, sheetRows, templateCsv, type SheetRow } from "@/lib/domain/booking-sheet";
import { shrinkImage } from "@/lib/shrink-image";
import { readXlsx, readZip } from "@/lib/zip";
import { Ic } from "../Icon";
import { Modal, toast, useConsole } from "../kit";
import { inr, plural } from "../format";

const key = (n: string) => n.toLowerCase().trim();
const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

type Match = { file: File; how: string } | { missing: string } | null;

/** Pairs a row with an ID file: attached by hand, then the id_file column, then mobile or booking ref in the file name. */
function matchId(row: SheetRow, attached: File | undefined, files: Map<string, File>): Match {
  if (attached) return { file: attached, how: "attached" };
  if (row.id_file) {
    const hit = files.get(key(row.id_file));
    return hit ? { file: hit, how: "file name" } : { missing: row.id_file };
  }
  const phone = (row.mobile ?? "").replace(/\D/g, "").slice(-10);
  const ref = key(row.booking_ref ?? "");
  for (const [name, file] of files) {
    if (phone.length === 10 && name.includes(phone)) return { file, how: "mobile number" };
    if (ref.length >= 3 && name.includes(ref)) return { file, how: "booking ref" };
  }
  return null;
}

export function ImportBookings({ onClose }: { onClose: () => void }) {
  const { run, router } = useConsole();
  const [files, setFiles] = useState<Map<string, File>>(new Map());
  const [attached, setAttached] = useState<Record<number, File>>({});
  const [sheet, setSheet] = useState<{ name: string; rows: SheetRow[]; checked: CheckedRow[] } | null>(null);
  const [working, setWorking] = useState("");

  function template() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + templateCsv()], { type: "text/csv" }));
    a.download = "ananta-bookings-import-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Template downloaded");
  }

  async function addIds(list: FileList | null) {
    const next = new Map(files);
    let n = 0;
    for (const f of Array.from(list ?? [])) {
      if (!/\.zip$/i.test(f.name)) {
        next.set(key(f.name), f);
        n++;
        continue;
      }
      try {
        for (const e of readZip(await f.arrayBuffer())) {
          const name = e.name.split("/").pop() ?? "";
          const type = MIME[name.split(".").pop()?.toLowerCase() ?? ""];
          if (!type || name.startsWith(".")) continue;
          next.set(key(name), new File([await e.bytes()], name, { type }));
          n++;
        }
      } catch {
        toast("Could not open the ZIP. Select the ID files directly instead.", "error");
      }
    }
    setFiles(next);
    if (n) toast(`${plural(n, "ID file")} added`);
  }

  async function choose(f: File | undefined) {
    if (!f) return;
    if (/\.xls$/i.test(f.name)) return toast("This is an old Excel format. Save it as .xlsx or CSV and try again.", "error");
    setWorking("Checking the rows…");
    let cells: string[][] = [];
    try {
      cells = /\.xlsx$/i.test(f.name) ? await readXlsx(await f.arrayBuffer()) : parseCsv(await f.text());
    } catch {
      toast("Could not read the Excel file. Save it as CSV and try again.", "error");
    }
    const rows = cells.length ? sheetRows(cells) : [];
    if (cells.length && !rows.length) toast("The file has no booking rows", "error");
    else if (rows.length > MAX_SHEET_ROWS) toast(`Import at most ${MAX_SHEET_ROWS} rows at a time`, "error");
    else if (rows.length) {
      const r = await run<{ rows: CheckedRow[] }>("import.check", { file: f.name, rows }, undefined, { refresh: false });
      if (r) {
        setAttached({});
        setSheet({ name: f.name, rows, checked: r.rows });
      }
    }
    setWorking("");
  }

  async function save() {
    if (!sheet) return;
    setWorking("Importing…");
    const r = await run<{ saved: { index: number; id: string }[]; repeat: number }>("import.run", { file: sheet.name, rows: sheet.rows }, undefined, { refresh: false });
    if (!r) return setWorking("");
    let ids = 0, failed = 0;
    for (const s of r.saved) {
      const m = matchId(sheet.rows[s.index], attached[s.index], files);
      if (!m || !("file" in m)) continue;
      setWorking(`Saving ID proofs… ${ids + 1}`);
      const form = new FormData();
      form.set("file", await shrinkImage(m.file));
      form.set("type", sheet.rows[s.index].id_type || "Other");
      form.set("source", "import");
      const res = await fetch(`/api/v1/admin/bookings/${s.id}/id-proof`, { method: "POST", body: form }).catch(() => null);
      if (res?.ok) ids++;
      else failed++;
    }
    toast(`Imported ${plural(r.saved.length, "booking")} · ${ids} with ID proof · ${r.repeat} matched to existing guests`);
    if (failed) toast(`${plural(failed, "ID file")} could not be saved. Attach them from the booking.`, "error");
    router.refresh();
    onClose();
  }

  const idInput = (
    <input type="file" className="sr" accept="image/jpeg,image/png,image/webp,.pdf,.zip" multiple onChange={(e) => { void addIds(e.target.files); e.target.value = ""; }} />
  );
  const ready = sheet?.checked.filter((r) => !r.errors.length).length ?? 0;
  const bad = (sheet?.checked.length ?? 0) - ready;
  return (
    <Modal open onClose={onClose} eyebrow="Bring in past bookings" title="Import bookings" wide>
      {!sheet ? (
        <>
          <ol className="steps-list">
            <li><b>Download the template</b> and fill one row per booking. Columns with * are required.</li>
            <li><b>Upload it</b> (CSV or Excel). Every row is checked before anything is saved.</li>
            <li><b>Optional: add the ID proofs.</b> Select all ID photos/PDFs at once, or one ZIP. Each file is matched by the <code>id_file</code> column, or by mobile number / booking ref in the file name.</li>
            <li><b>Import</b>. Repeat guests are matched by mobile number automatically.</li>
          </ol>
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", margin: "1rem 0" }}>
            <button className="btn btn--ghost" type="button" onClick={template}><Ic n="log" />Download template</button>
            <label className="btn btn--saffron"><Ic n="upload" />{working || "Upload filled file"}<input type="file" className="sr" accept=".csv,.xlsx,.xls" disabled={Boolean(working)} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
            <label className="btn btn--ghost"><Ic n="shield" />Add ID proof files{idInput}</label>
          </div>
          <p className="hint">{files.size ? `${plural(files.size, "ID file")} ready to match.` : "No ID files added yet."}</p>
          <p className="info"><Ic n="info" /><span>Columns: {SHEET_COLUMNS.join(", ")}. Dates as YYYY-MM-DD or DD-MM-YYYY.</span></p>
        </>
      ) : (
        <>
          <div className="imp-sum">
            <span className="pill pill--blue pill--plain">{sheet.name}</span>
            <b>{plural(sheet.checked.length, "row")}</b>
            <span className="pill pill--green">{ready} ready</span>
            {bad > 0 && <span className="pill pill--red">{bad} with problems</span>}
            <label className="btn btn--ghost btn--sm" style={{ marginLeft: "auto" }}><Ic n="shield" />Add ID files{idInput}</label>
          </div>
          <div className="tbl-wrap" style={{ maxHeight: "40vh", overflow: "auto" }}>
            <table>
              <thead><tr><th>Row</th><th>Guest</th><th>Room</th><th>Stay</th><th className="num">Total</th><th className="num">Paid</th><th>ID proof</th><th>Check</th></tr></thead>
              <tbody>
                {sheet.checked.map((r, i) => {
                  const o = sheet.rows[i];
                  const m = matchId(o, attached[i], files);
                  return (
                    <tr key={r.row} className={r.errors.length ? "row-bad" : ""}>
                      <td>{r.row}</td>
                      <td><b>{o.guest_name || "—"}</b><small>{o.mobile}{r.repeat ? " · repeat guest" : ""}</small></td>
                      <td>{o.room}</td>
                      <td>{o.check_in} → {o.check_out}</td>
                      <td className="num">{r.total === null ? "—" : inr(r.total)}</td>
                      <td className="num">{r.paid === null ? "—" : inr(r.paid)}</td>
                      <td>
                        {m && "file" in m ? <span className="pill pill--green pill--plain" title={`Matched by ${m.how}`}>✓ {m.file.name}</span> : m ? <span className="bad">Not found: {m.missing}</span> : <span style={{ color: "rgb(var(--muted))" }}>—</span>}{" "}
                        <label className="linkbtn">{m && "file" in m ? "Replace" : "Attach"}<input type="file" className="sr" accept="image/jpeg,image/png,image/webp,.pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) setAttached((a) => ({ ...a, [i]: f })); }} /></label>
                      </td>
                      <td>{r.errors.length ? <span className="bad">{r.errors.join("; ")}</span> : <span className="pill pill--green pill--plain">Ready</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: ".5rem", justifyContent: "flex-end", flexWrap: "wrap", marginTop: "1rem" }}>
            <button className="btn btn--ghost" type="button" disabled={Boolean(working)} onClick={() => setSheet(null)}>Choose another file</button>
            <button className="btn btn--saffron" type="button" disabled={!ready || Boolean(working)} onClick={() => void save()}><Ic n="check" />{working || `Import ${plural(ready, "booking")}${bad ? `, skip ${bad}` : ""}`}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
