import { collectionPage, collectionMeta } from "@/components/site/Collection";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ lang: string }> };
export const generateMetadata = (props: Props) =>
  collectionMeta(props, "pilgrimage-guides");
export default function Page(props: Props) {
  return collectionPage(props, "pilgrimage-guides");
}
