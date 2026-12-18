import { articleMetadata, articlePage } from "@/components/site/ArticlePage";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ lang: string; slug: string }> };
export const generateMetadata = (props: Props) =>
  articleMetadata(props, "travel-guides");
export default function Page(props: Props) {
  return articlePage(props, "travel-guides");
}
