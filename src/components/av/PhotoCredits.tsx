import { TEMPLE_PHOTOS } from "./temple-photos";

/** The photographers behind the small temple photographs, as their licences ask. */
export function PhotoCredits({ photos, label }: { photos: { slug: string; name: string }[]; label: string }) {
  const list = photos.filter((p) => TEMPLE_PHOTOS[p.slug]);
  if (!list.length) return null;
  return (
    <details className="pcredits">
      <summary>{label}</summary>
      <ul>
        {list.map(({ slug, name }) => {
          const c = TEMPLE_PHOTOS[slug];
          return (
            <li key={slug}>
              <a href={c.source} target="_blank" rel="noopener">
                {name}
              </a>
              {": "}
              {c.by},{" "}
              <a href={c.licenceUrl} target="_blank" rel="noopener license">
                {c.licence}
              </a>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
