import { requireStaffPage } from "@/server/auth/session";
import { RoomForm } from "@/components/admin/RoomForm";
import { Card, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "New accommodation" };

export default async function NewRoom() {
  await requireStaffPage("rooms.manage");
  return (
    <>
      <PageHeader eyebrow="Accommodation" title="New accommodation">
        Saved as a draft. Add images and at least one unit in Room Inventory, then publish.
      </PageHeader>
      <Card><RoomForm /></Card>
    </>
  );
}
