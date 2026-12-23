"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Sparkles, LoaderCircle } from "lucide-react";
import { slugify } from "@/lib/domain/article-workflow";
import { sectionFor } from "@/lib/collections";

type Result = { error: string } | { slug: string };
export function BlogDraftForm({
  categories,
  canGenerate,
  provider,
  action,
}: {
  categories: { name_en: string; slug: string }[];
  canGenerate: boolean;
  provider: string | null;
  action: (data: FormData) => Promise<Result>;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const [slug, setSlug] = useState("");
  const [custom, setCustom] = useState(false);
  const [category, setCategory] = useState(
    categories.find((c) => c.slug === "spiritual-travel")?.slug ??
      categories[0]?.slug ??
      "",
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(
          form,
          (event.nativeEvent as SubmitEvent).submitter,
        );
        setResult(null);
        start(async () => {
          try {
            const response = await action(data);
            setResult(response);
            if ("slug" in response) {
              form.reset();
              setCustom(false);
              setSlug("");
              requestAnimationFrame(() => {
                const item = document.getElementById(
                  "article-" + response.slug,
                );
                if (item instanceof HTMLDetailsElement) {
                  item.open = true;
                  item.scrollIntoView({ block: "start" });
                }
              });
            }
          } catch {
            setResult({
              error:
                "Connection interrupted. Check the draft list before retrying.",
            });
          }
        });
      }}
    >
      <fieldset disabled={pending} className="grid min-w-0 gap-5">
        {canGenerate && (
          <div className="rounded-xl bg-forest p-5 text-ivory">
            <p className="flex items-center gap-2 font-semibold text-gold-soft">
              <Sparkles size={18} />
              {provider ?? "AI drafts: use the AI Blog Studio"}
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              {provider ? (
                "Generate English and Tamil copy, search titles, descriptions and related links. Claude receives your topic, category and notes. It does not open your sources."
              ) : (
                <>
                  AI research and drafting with Google Gemini is in the{" "}
                  <Link href="/admin/ai-studio" className="font-semibold text-gold-soft underline">
                    AI Blog Studio
                  </Link>
                  . This form is for writing a draft yourself.
                </>
              )}
            </p>
          </div>
        )}
        <label>
          Article topic
          <input
            className="adm-input mt-1"
            required
            maxLength={180}
            name="topic"
            placeholder="How to plan a Nava Tirupati pilgrimage"
            onChange={(e) => {
              if (!custom) setSlug(slugify(e.target.value).replace(/-+$/, ""));
            }}
          />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label>
            Category
            <select
              name="category"
              className="adm-input mt-1"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name_en}
                </option>
              ))}
            </select>
          </label>
          <label>
            URL slug
            <input
              className="adm-input mt-1"
              required
              name="slug"
              maxLength={100}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setCustom(true);
              }}
            />
            <small className="text-stone">
              /{sectionFor(category)}/{slug || "article-name"}
            </small>
          </label>
        </div>
        <label>
          Verified facts and travel recommendations
          <textarea
            className="adm-input mt-1"
            required
            name="facts"
            rows={6}
            maxLength={12000}
            placeholder="Paste facts you checked against official notices. Label your travel suggestions separately."
          />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label>
            Official sources
            <textarea
              className="adm-input mt-1"
              required
              name="sources"
              maxLength={8000}
              placeholder="One https:// address per line"
            />
          </label>
          <label>
            Cover image description (optional)
            <textarea
              className="adm-input mt-1"
              name="image"
              maxLength={600}
              placeholder="Describe what appears in the photo for alt text."
            />
          </label>
        </div>
        <label className="text-sm">
          <input
            className="mr-2 accent-forest"
            type="checkbox"
            name="checked"
            required
          />
          I verified the facts against the listed sources.
        </label>
        <div className="flex flex-wrap gap-3">
          {canGenerate && (
            <button
              type="submit"
              className="btn btn-gold"
              name="mode"
              value="ai"
              disabled={!provider}
            >
              {pending ? (
                <LoaderCircle className="animate-spin" size={17} />
              ) : (
                <Sparkles size={17} />
              )}
              Generate bilingual draft
            </button>
          )}
          <button
            type="submit"
            name="mode"
            value="manual"
            className="btn btn-ghost"
          >
            Write manually
          </button>
        </div>
      </fieldset>
      <div role="status" className="mt-3 text-sm">
        {pending
          ? "Preparing your draft. Keep this page open."
          : result &&
            ("error" in result ? (
              <p className="text-red-800">{result.error}</p>
            ) : (
              <a className="adm-link" href={"#article-" + result.slug}>
                Private draft saved. Review both languages below.
              </a>
            ))}
      </div>
    </form>
  );
}
