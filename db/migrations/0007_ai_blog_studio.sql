-- AI Blog Studio (Google Gemini) and the editorial article page.
--
-- Articles gain:
-- - faqs: reader questions and answers shown on the article page (and as
--   FAQPage structured data once published);
-- - the brief the article was written from (primary keyword, article type,
--   target destination), so editors and quality checks can see it;
-- - image_suggestions: what photographs the article needs, with ALT text, for
--   an editor to source (never generated);
-- - ai_meta: the AI run that produced the draft: model, outline, research
--   notes, grounding sources and the quality-check report.
-- AI drafts still enter as status 'generated' and follow the existing
-- review -> approve -> publish (or schedule) workflow; nothing is published
-- automatically.

alter table articles add column if not exists faqs jsonb not null default '[]'::jsonb;
alter table articles add column if not exists primary_keyword text not null default '';
alter table articles add column if not exists article_type text not null default '';
alter table articles add column if not exists target_destination text not null default '';
alter table articles add column if not exists image_suggestions jsonb not null default '[]'::jsonb;
alter table articles add column if not exists ai_meta jsonb not null default '{}'::jsonb;

alter table articles drop constraint if exists articles_faqs_is_array;
alter table articles add constraint articles_faqs_is_array check (jsonb_typeof(faqs) = 'array');
alter table articles drop constraint if exists articles_image_suggestions_is_array;
alter table articles add constraint articles_image_suggestions_is_array check (jsonb_typeof(image_suggestions) = 'array');

-- Journal search over published articles (title, excerpt, keywords).
create index if not exists articles_search_idx on articles
  using gin (to_tsvector('simple', coalesce(title_en, '') || ' ' || coalesce(excerpt_en, '') || ' ' || coalesce(primary_keyword, '')))
  where status = 'published';

-- "Popular guides" counts recent article views.
create index if not exists analytics_events_article_idx on analytics_events (article_id, created_at desc) where event_type = 'article_view';
