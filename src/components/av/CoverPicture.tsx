import Image from "next/image";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";

/** An article's own photograph on a card. Without one, the brand mark rather than a photo of somewhere else. */
export function CoverPicture({ src, alt, sizes }: { src: string | null; alt: string; sizes: string }) {
  return src && isAllowedImageSrc(src) ? (
    <Image src={src} alt={alt} width={640} height={480} sizes={sizes} />
  ) : (
    <Image className="place__mark" src="/images/brand/monogram-av.webp" alt="" width={160} height={160} sizes="120px" />
  );
}
