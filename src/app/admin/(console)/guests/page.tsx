import { requireStaffPage } from "@/server/auth/session";
import { guestLines } from "@/server/console/operations";
import { GuestsPanel } from "@/components/avx/GuestsPanel";

export const metadata = { title: "Guests" };

export default async function GuestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage("guests.view");
  const { q } = await searchParams;
  const search = (typeof q === "string" ? q : "").trim().slice(0, 100);
  return <GuestsPanel key={search} {...await guestLines(search)} search={search} canEdit={staff.permissions.has("guests.manage")} />;
}
