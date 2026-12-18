import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireStaff, requireStaffPage } from "@/server/auth/session";
import { db, q } from "@/server/db";
import { Card } from "./ui";

const kinds = z.enum(["temples", "festivals"]);
type Kind = z.infer<typeof kinds>;
const bilingual = (keys: string[]) =>
  keys.flatMap((k) => [k + "_en", k + "_ta"]);
const columns = {
  temples: [
    "town",
    "district",
    "latitude",
    "longitude",
    ...bilingual([
      "deity",
      "intro",
      "history",
      "architecture",
      "pooja",
      "travel_info",
    ]),
  ],
  festivals: [
    "starts_on",
    "ends_on",
    "temple_id",
    ...bilingual(["summary", "description", "celebration", "travel_guidance"]),
  ],
};
const fields = (kind: Kind) => [
  "slug",
  "category",
  ...bilingual(["name", "significance"]),
  ...columns[kind],
];
const options = {
  temples: [
    "other",
    "nava_tirupati",
    "nava_kailayam",
    "divya_desam",
    "murugan",
  ],
  festivals: [
    "temple_festival",
    "brahmotsavam",
    "garuda_sevai",
    "ekadasi",
    "car_festival",
    "float_festival",
    "seasonal",
    "other",
  ],
};
async function save(data: FormData) {
  "use server";
  const kind = kinds.parse(data.get("kind"));
  const staff = await requireStaff(
    kind === "temples" ? "temples.manage" : "festivals.manage",
  );
  await requireStaff("content.verify");
  if (!data.has("verified")) throw Error("Verify the record first");
  const url = z.url({ protocol: /^https$/ }).parse(data.get("source"));
  const keys = fields(kind);
  const values: unknown[] = keys.map(
    (k) => String(data.get(k) ?? "").trim() || null,
  );
  const id = data.get("id");
  if (kind === "temples") {
    const hours = ["morning", "evening"].flatMap((label, i) => {
      const opens = data.get(label + "Open"),
        closes = data.get(label + "Close");
      if (!opens && !closes) return [];
      if (!opens || !closes || opens >= closes)
        throw Error("Check visiting hours");
      return [
        {
          label_en: i ? "Evening" : "Morning",
          label_ta: i ? "மாலை" : "காலை",
          opens,
          closes,
        },
      ];
    });
    if (!hours.length && data.get("pooja_en"))
      throw Error("Verify opening times before publishing pooja details");
    keys.push(
      "coordinates_verified",
      "timings",
      "timings_verified",
      "timings_verified_at",
    );
    values.push(
      Boolean(data.get("latitude") && data.get("longitude")),
      JSON.stringify(hours),
      !!hours.length,
      hours.length ? new Date() : null,
    );
    for (const k of ["pooja_en", "pooja_ta"]) values[keys.indexOf(k)] ??= "";
  } else {
    keys.push("official_announcement_url");
    values.push(url);
  }
  keys.push("verified_by", "verified_at", "status", "verification_status");
  values.push(staff.id, new Date(), "published", "verified");
  await (
    await db()
  ).transaction(async (tx) => {
    const placeholders = keys.map((_, i) => "$" + (i + 1));
    const sql = id
      ? `update ${kind} set ${keys.map((k, i) => k + "=" + placeholders[i])} where id=$${keys.length + 1} and updated_at::text=$${keys.length + 2} and slug=$1 and not is_demo`
      : `insert into ${kind}(${keys}) values (${placeholders})`;
    const [row] = await tx.query<{ id: string }>(
      sql + " returning id",
      id ? [...values, id, data.get("version")] : values,
    );
    if (!row) throw Error("Reload the latest record");
    const singular = kind === "temples" ? "temple" : "festival";
    await tx.query(
      `insert into ${singular}_sources(${singular}_id,url,title,publisher,is_official,verified_on,verified_by) values($1,$2,$3,$3,true,current_date,$4)`,
      [row.id, url, new URL(url).hostname, staff.id],
    );
  });
  revalidatePath("/admin/" + kind);
}
type RecordRow = Record<string, string> & {
  timings?: { opens: string; closes: string }[];
};
export async function Records({ kind }: { kind: Kind }) {
  const staff = await requireStaffPage(
    kind === "temples" ? "temples.manage" : "festivals.manage",
  );
  const rows = await q<RecordRow>(
    `select *,updated_at::text version from ${kind} where not is_demo order by name_en`,
  );
  const temples = await q<{ id: string; name_en: string }>(
    "select id,name_en from temples where status='published' and not is_demo order by name_en",
  );
  const style = "block w-full rounded border border-mist p-2";
  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl capitalize">{kind}</h1>
      <p>
        Use the same festival record each year. Confirm the new dates against
        the current official announcement before publishing.
      </p>
      {[{} as RecordRow, ...rows].map((r) => (
        <Card key={r.id ? `${r.id}:${r.version}` : "new"}>
          <details>
            <summary>
              {r.id ? r.name_en + " · " + r.status : "New record"}
            </summary>
            <form action={save} className="mt-5 grid gap-4 md:grid-cols-2">
              <input type="hidden" name="id" value={r.id ?? ""} />
              <input type="hidden" name="version" value={r.version ?? ""} />
              <input type="hidden" name="kind" value={kind} />
              {fields(kind).map((k) => (
                <label key={k}>
                  {k.replaceAll("_", " ")}
                  {k === "category" ? (
                    <select className={style} name={k} defaultValue={r[k]}>
                      {options[kind].map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : k === "temple_id" ? (
                    <select
                      name={k}
                      defaultValue={r[k] ?? ""}
                      className={style}
                    >
                      <option value="">Regional festival</option>
                      {temples.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name_en}
                        </option>
                      ))}
                    </select>
                  ) : k.endsWith("_en") || k.endsWith("_ta") ? (
                    <textarea
                      name={k}
                      defaultValue={r[k]}
                      required={!k.startsWith("pooja")}
                      className={style}
                    />
                  ) : (
                    <input
                      name={k}
                      required
                      readOnly={!!r.id && k === "slug"}
                      type={
                        k.endsWith("_on")
                          ? "date"
                          : ["latitude", "longitude"].includes(k)
                            ? "number"
                            : "text"
                      }
                      step="any"
                      pattern={
                        k === "slug" ? "[a-z0-9]+(-[a-z0-9]+)*" : undefined
                      }
                      className={style}
                      defaultValue={r[k] ?? ""}
                    />
                  )}
                </label>
              ))}
              {kind === "temples" &&
                ["morning", "evening"].map((l, i) => (
                  <label key={l}>
                    {l} hours
                    <input
                      type="time"
                      className={style}
                      name={l + "Open"}
                      defaultValue={r.timings?.[i]?.opens}
                    />
                    <input
                      type="time"
                      className={style}
                      name={l + "Close"}
                      defaultValue={r.timings?.[i]?.closes}
                    />
                  </label>
                ))}
              <label>
                Official source URL
                <input
                  className={style}
                  name="source"
                  type="url"
                  pattern="https://.*"
                  required
                />
              </label>
              {staff.permissions.has("content.verify") && (
                <>
                  <label>
                    <input type="checkbox" name="verified" required /> I checked
                    both languages, all details and applicable dates, hours and
                    coordinates against official sources.
                  </label>
                  <button className="btn btn-forest">
                    Approve and publish
                  </button>
                </>
              )}
            </form>
          </details>
        </Card>
      ))}
    </div>
  );
}
