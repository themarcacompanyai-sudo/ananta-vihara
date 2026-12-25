import { requireStaffPage } from "@/server/auth/session";
import { PAYMENT_FILTERS, paymentsBoard, type PaymentFilterName } from "@/server/console/operations";
import { PaymentsPanel } from "@/components/avx/PaymentsPanel";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage("payments.view");
  const { f } = await searchParams;
  const filter = (PAYMENT_FILTERS as readonly unknown[]).includes(f) ? (f as PaymentFilterName) : "All";
  const may = (p: Parameters<typeof staff.permissions.has>[0]) => staff.permissions.has(p);
  return <PaymentsPanel {...await paymentsBoard(filter)} filter={filter} filters={PAYMENT_FILTERS} can={{ link: may("bookings.manage"), refund: may("refunds.manage"), settings: may("settings.manage") }} />;
}
