import { Fragment, type ReactNode } from "react";

/**
 * Minimal, safe Markdown → React renderer for editorial content (headings,
 * paragraphs, lists, blockquotes, bold, italic, links). Never emits raw HTML.
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${key}-${i++}`;
    if (tok.startsWith("**")) out.push(<strong key={k}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("[")) {
      const [, label, href] = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/)!;
      const external = href.startsWith("http");
      out.push(<a key={k} href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}>{label}</a>);
    } else out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Heading text without Markdown emphasis or link syntax. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .trim();
}

/** URL-safe id for a heading; keeps Tamil letters and their vowel signs. */
function slugify(text: string): string {
  return (
    plain(text)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "section"
  );
}

export interface MarkdownHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

/** The h2/h3 headings of a document, with the ids the renderer gives them (for a table of contents). */
export function markdownHeadings(source: string): MarkdownHeading[] {
  const seen = new Map<string, number>();
  const out: MarkdownHeading[] = [];
  for (const raw of source.replace(/\r\n/g, "\n").split("\n")) {
    const h = raw.trimEnd().match(/^(#{2,4})\s+(.*)$/);
    if (!h) continue;
    out.push({ id: uniqueId(slugify(h[2]), seen), text: plain(h[2]), level: h[1].length === 2 ? 2 : 3 });
  }
  return out;
}

function uniqueId(base: string, seen: Map<string, number>): string {
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  return n === 0 ? base : `${base}-${n + 1}`;
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  const ids = new Map<string, number>();
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length) blocks.push(<p key={`p${blocks.length}`}>{inline(para.join(" "), `p${blocks.length}`)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it, `l${blocks.length}-${i}`)}</li>);
    blocks.push(list.ordered ? <ol key={`o${blocks.length}`}>{items}</ol> : <ul key={`u${blocks.length}`}>{items}</ul>);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{2,4})\s+(.*)$/);
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    const ol = line.match(/^\s*\d+\.\s+(.*)$/);
    const bq = line.match(/^>\s?(.*)$/);
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (h) {
      flushPara();
      flushList();
      const level = h[1].length;
      const content = inline(h[2], `h${blocks.length}`);
      const id = uniqueId(slugify(h[2]), ids);
      blocks.push(level === 2 ? <h2 key={`h${blocks.length}`} id={id}>{content}</h2> : <h3 key={`h${blocks.length}`} id={id}>{content}</h3>);
    } else if (ul || ol) {
      flushPara();
      const ordered = Boolean(ol);
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push((ul ?? ol)![1]);
    } else if (bq) {
      flushPara();
      flushList();
      blocks.push(<blockquote key={`b${blocks.length}`}>{inline(bq[1], `b${blocks.length}`)}</blockquote>);
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return <Fragment>{blocks}</Fragment>;
}
