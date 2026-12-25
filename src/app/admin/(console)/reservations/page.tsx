import { requireStaffPage } from "@/server/auth/session";
import { BOOKING_FILTERS, BOOKING_SORTS, bookingsBoard, type BookingFilterName, type BookingSort } from "@/server/console/bookings";
import { BookingsPanel } from "@/components/avx/BookingsPanel";

export const metadata = { title: "Bookings" };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("bookings.view");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const search = one("q").trim().slice(0, 100);
  // A search from the top bar looks through every booking.
  const filter = (BOOKING_FILTERS as readonly string[]).includes(one("f")) ? (one("f") as BookingFilterName) : search ? "All" : "Upcoming";
  const sort = Object.hasOwn(BOOKING_SORTS, one("s")) ? (one("s") as BookingSort) : "cin";
  const dir = one("d") === "asc" ? 1 : one("d") === "desc" ? -1 : ["Past", "All", "Cancelled"].includes(filter) ? -1 : 1;
  return <BookingsPanel {...await bookingsBoard({ filter, sort, dir, search })} filter={filter} sort={sort} dir={dir} search={search} />;
}
