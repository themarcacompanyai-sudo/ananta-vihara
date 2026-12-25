"use client";

import { useState } from "react";
import type { TaskCard, TaskStatus } from "@/server/console/operations";
import { Ic } from "./Icon";
import { Field, FormFoot, Modal, useConsole } from "./kit";
import { PageHead } from "./view";

const COLS: [TaskStatus, string, string][] = [["open", "Dirty", "--red-s"], ["in_progress", "In progress", "--saffron-s"], ["done", "Clean", "--green-s"], ["inspected", "Inspected", "--mist"]];

export function HousekeepingPanel({ tasks, units, team }: { tasks: TaskCard[]; units: { id: string; name: string }[]; team: { id: string; name: string }[] }) {
  const { run, busy } = useConsole();
  const [adding, setAdding] = useState(false);
  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Housekeeping" text="Check-outs create cleaning tasks automatically. Assign staff and move cards as work progresses."
        actions={<button className="btn btn--saffron btn--sm" type="button" onClick={() => setAdding(true)}><Ic n="plus" />Add task</button>}
      />
      <div className="board">
        {COLS.map(([key, name, tint]) => {
          const list = tasks.filter((t) => t.status === key);
          return (
            <section className="col" key={key} style={{ ["--c" as string]: `rgb(var(${tint}))` }} aria-label={name}>
              <h4>{name}<span className="pill pill--plain">{list.length}</span></h4>
              {list.map((t) => (
                <div className="task" key={t.id}>
                  <b>{t.room}</b>
                  <span style={{ fontSize: ".8438rem" }}>{t.task}</span>
                  <select aria-label={`Assign ${t.room}`} value={t.who ?? ""} disabled={busy !== null} onChange={(e) => void run("housekeeping.assign", { id: t.id, who: e.target.value || null }, "Assigned")}>
                    <option value="">Unassigned</option>
                    {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <div className="task__acts">{COLS.filter(([k]) => k !== key).map(([k, n]) => <button key={k} className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void run("housekeeping.move", { id: t.id, status: k }, `${t.room} → ${n}`)}>→ {n}</button>)}</div>
                </div>
              ))}
              {!list.length && <p style={{ color: "rgb(var(--muted))", fontSize: ".8438rem", margin: ".25rem" }}>Nothing here</p>}
            </section>
          );
        })}
      </div>
      <Modal open={adding} onClose={() => setAdding(false)} eyebrow="Housekeeping" title="Add task">
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await run("housekeeping.add", { unitId: f.get("unit"), title: f.get("task"), who: f.get("who") || null }, "Task added")) setAdding(false);
        }}>
          <Field label="Room"><select name="unit" required>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          <Field label="Task"><input name="task" required minLength={3} maxLength={160} data-autofocus placeholder="e.g. Deep clean kitchenette" /></Field>
          <Field label="Assign to"><select name="who"><option value="">Unassigned</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <FormFoot onCancel={() => setAdding(false)} submit="Add" busy={busy === "housekeeping.add"} />
        </form>
      </Modal>
    </div>
  );
}
