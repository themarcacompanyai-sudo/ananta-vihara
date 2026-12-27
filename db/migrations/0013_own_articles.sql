-- Articles the property already published on its earlier website. They are its own writing, so the owner
-- may republish them before every fact is checked again; the page then says so instead of claiming sources.
alter table article_sources drop constraint if exists article_sources_kind_check;
alter table article_sources add constraint article_sources_kind_check
  check (kind in ('external', 'temple_record', 'festival_record', 'property_record', 'own_site'));
