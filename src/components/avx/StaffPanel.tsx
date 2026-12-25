"use client";

import { useState } from "react";
import { MODULES, ROLE_LABEL, type Role } from "@/lib/domain/rbac";
import { Ic } from "./Icon";
import { Field, FormFoot, Modal, Toggle, useConsole } from "./kit";
import { Avatar, CardHead, PageHead, Pill } from "./view";

export interface StaffLine {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roles: Role[];
  editable: boolean;
}

export function StaffPanel({ people, matrix, assignable, canEditMatrix }: { people: StaffLine[]; matrix: Record<string, Record<string, boolean>>; assignable: Role[]; canEditMatrix: boolean }) {
  const { run, busy } = useConsole();
  const [inviting, setInviting] = useState(false);
  const roles = Object.keys(matrix) as Role[];
  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Admin"
        title="Staff &"
        em="roles"
        text='Give each person only what they need. Use "View as role" at the top to check what they see.'
        actions={
          <button className="btn btn--saffron btn--sm" type="button" onClick={() => setInviting(true)}>
            <Ic n="plus" />
            Invite staff
          </button>
        }
      />
      <section className="card" style={{ marginBottom: "1rem" }}>
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Login</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {people.map((s, i) => (
                <tr key={s.id}>
                  <td>
                    <span className="cell-guest">
                      <Avatar name={s.name} i={i} />
                      <b>{s.name}</b>
                    </span>
                  </td>
                  <td>
                    {s.editable ? (
                      <select className="mini-select" aria-label={`Role for ${s.name}`} value={s.roles[0] ?? ""} disabled={busy !== null} onChange={(e) => run("staff.role", { id: s.id, role: e.target.value }, "Role updated")}>
                        {[...new Set([...(s.roles[0] ? [s.roles[0]] : []), ...assignable])].map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Pill s={s.roles.map((r) => ROLE_LABEL[r]).join(", ")} tone={s.roles.includes("super_admin") ? "saffron" : ""} plain />
                    )}
                  </td>
                  <td>{s.email}</td>
                  <td>
                    <Toggle checked={s.active} disabled={!s.editable || busy !== null} onChange={(active) => run("staff.active", { id: s.id, active }, active ? "Login switched on" : "Login switched off")}>
                      {s.active ? "Active" : "Disabled"}
                    </Toggle>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <CardHead title="Permission matrix" text="Super admin always has full access. Changes apply on the person's next click." />
        <div className="tbl-wrap">
          <table className="matrix">
            <thead>
              <tr>
                <th>Module</th>
                {roles.map((r) => (
                  <th key={r}>{ROLE_LABEL[r]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODULES.map((m) => (
                <tr key={m.key}>
                  <td>
                    <b>{m.label}</b>
                  </td>
                  {roles.map((r) => (
                    <td key={r}>
                      <Toggle
                        checked={matrix[r][m.key]}
                        disabled={r === "super_admin" || !canEditMatrix || busy !== null}
                        style={{ justifyContent: "center" }}
                        sr={`${ROLE_LABEL[r]}: ${m.label}`}
                        onChange={(allowed) => run("staff.permission", { role: r, module: m.key, allowed }, "Permission updated")}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={inviting} onClose={() => setInviting(false)} eyebrow="Staff" title="Invite staff">
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const done = await run<{ invited: boolean }>("staff.invite", { full_name: f.get("name"), email: f.get("email"), role: f.get("role") }, (d) => (d.invited ? "Invitation emailed" : "Staff account ready"));
            if (done) setInviting(false);
          }}
        >
          <Field label="Name">
            <input name="name" required minLength={2} autoComplete="off" data-autofocus />
          </Field>
          <Field label="Email" hint="They get an email to set their own password.">
            <input name="email" type="email" required autoComplete="off" />
          </Field>
          <Field label="Role">
            <select name="role">
              {assignable
                .filter((r) => r !== "super_admin")
                .map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
            </select>
          </Field>
          <FormFoot onCancel={() => setInviting(false)} submit="Send invite" busy={busy === "staff.invite"} />
        </form>
      </Modal>
    </div>
  );
}
