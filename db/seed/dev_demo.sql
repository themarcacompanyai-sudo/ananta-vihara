-- DEVELOPMENT DEMO DATA — NEVER RUN IN STAGING OR PRODUCTION.
-- scripts/db.ts refuses to apply this file when NODE_ENV=production or when
-- DATABASE_URL points at a non-local host.
-- Every record here is flagged is_demo = true and is rendered with a visible
-- "Demo data" badge. Coordinates are rough approximations for UI development
-- only (coordinates_verified stays false). Festival dates are invented
-- placeholders and are NOT real festival dates.

update site_settings
set value = value || '{"latitude": 8.6060, "longitude": 77.9660}'::jsonb
where key = 'property';

update site_settings
set value = value || '{"show_demo_content": true}'::jsonb
where key = 'features';

-- Demo-publish the baseline temples so public pages can be developed.
update temples t set
  is_demo = true,
  verification_status = 'verified',
  status = 'published',
  verified_at = now(),
  latitude = d.lat,
  longitude = d.lng,
  intro_en = 'DEMO TEXT — replace with verified content. ' || t.name_en || ' is one of the temples listed near Ananta Vihara on the property website.',
  significance_en = 'DEMO TEXT — significance to be written from verified sources.',
  cover_image_url = null,
  cover_image_alt = ''
from (values
  ('thirukolur-vaithamanidhi-perumal', 8.6058, 77.9668),
  ('srivaikuntam-kallapiran', 8.6301, 77.9127),
  ('natham-vijayasana-perumal', 8.6210, 77.9270),
  ('thirupuliyangudi-kaisina-vendhan', 8.6355, 77.9320),
  ('rettai-tirupathi-north', 8.6190, 77.9460),
  ('rettai-tirupathi-south', 8.6180, 77.9475),
  ('thenthiruperai-makara-nedunkuzhaikathar', 8.5960, 78.0120),
  ('perungulam-mayakoothar', 8.6420, 77.9960),
  ('alwarthirunagari-adinathar', 8.6077, 77.9387),
  ('tiruchendur-subramaniya-swamy', 8.4955, 78.1252)
) as d(slug, lat, lng)
where t.slug = d.slug;

update pilgrimage_routes set status = 'published' where slug = 'nava-tirupati';

-- Demo festivals (placeholder dates relative to the day the seed runs).
insert into festivals (slug, temple_id, name_en, name_ta, category, starts_on, ends_on, summary_en, description_en, status, verification_status, verified_at, is_demo, cover_image_url, cover_image_alt)
select 'demo-garuda-sevai', id, 'Demo: Garuda Sevai (placeholder)', '', 'garuda_sevai',
       current_date + 20, current_date + 20,
       'DEMO RECORD — placeholder date, not a real festival date.',
       'DEMO RECORD. Used only to develop the festival calendar UI. Replace with an administrator-verified festival and its official source.',
       'published', 'verified', now(), true, null, ''
from temples where slug = 'thirukolur-vaithamanidhi-perumal';

insert into festivals (slug, temple_id, name_en, name_ta, category, starts_on, ends_on, summary_en, description_en, status, verification_status, verified_at, is_demo, cover_image_url, cover_image_alt)
select 'demo-brahmotsavam', id, 'Demo: Brahmotsavam (placeholder)', '', 'brahmotsavam',
       current_date + 45, current_date + 54,
       'DEMO RECORD — placeholder dates, not real festival dates.',
       'DEMO RECORD. Used only to develop multi-day festival layouts.',
       'published', 'verified', now(), true, null, ''
from temples where slug = 'srivaikuntam-kallapiran';

-- Demo article.
insert into articles (slug, category_id, status, title_en, excerpt_en, body_en, seo_title_en, meta_description_en,
                      keywords, cover_image_url, cover_alt_en, reading_minutes, approved_at, published_at, is_demo)
select 'demo-planning-a-nava-tirupati-visit', c.id, 'published',
       'Demo: Planning a Nava Tirupati Visit',
       'DEMO ARTICLE — layout placeholder for the travel journal.',
       E'## Demo article\n\nThis is placeholder content used to develop the journal layout. It is not a published guide.\n\n## Before you go\n\n- Confirm temple timings with each temple.\n- Carry a valid photo ID.\n',
       'Demo: Planning a Nava Tirupati Visit', 'Demo article used for layout development.',
       '{demo}', '/images/property/courtyard-1.jpeg', 'Placeholder image (demo)', 2, now(), now(), true
from article_categories c where c.slug = 'pilgrimage-guides';

-- Development staff accounts (dev auth adapter only; no passwords exist).
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'superadmin@dev.local'),
  ('00000000-0000-4000-8000-000000000002', 'manager@dev.local'),
  ('00000000-0000-4000-8000-000000000003', 'reception@dev.local'),
  ('00000000-0000-4000-8000-000000000004', 'accounts@dev.local'),
  ('00000000-0000-4000-8000-000000000005', 'editor@dev.local');

insert into profiles (id, email, full_name, is_staff) values
  ('00000000-0000-4000-8000-000000000001', 'superadmin@dev.local', 'Demo Super Admin', true),
  ('00000000-0000-4000-8000-000000000002', 'manager@dev.local', 'Demo Manager', true),
  ('00000000-0000-4000-8000-000000000003', 'reception@dev.local', 'Demo Receptionist', true),
  ('00000000-0000-4000-8000-000000000004', 'accounts@dev.local', 'Demo Accountant', true),
  ('00000000-0000-4000-8000-000000000005', 'editor@dev.local', 'Demo Content Editor', true);

insert into user_roles (user_id, role_key) values
  ('00000000-0000-4000-8000-000000000001', 'super_admin'),
  ('00000000-0000-4000-8000-000000000002', 'manager'),
  ('00000000-0000-4000-8000-000000000003', 'receptionist'),
  ('00000000-0000-4000-8000-000000000004', 'accountant'),
  ('00000000-0000-4000-8000-000000000005', 'content_editor');
