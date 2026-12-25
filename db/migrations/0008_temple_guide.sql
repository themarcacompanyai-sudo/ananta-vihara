-- Temple guide from the client's approved design ("Ananta Vihara - preview").
--
-- Temples gain:
-- - graha_en / graha_ta: the Navagraha each circuit temple is associated with;
-- - circuit_order: the temple's place in its circuit, as the guide lists it.
--
-- The 18 Nava Tirupati and Nava Kailayam temples get the timings, Navagraha
-- and order the client supplied in the design, and are published so every
-- temple has a public guide page. timings_verified stays false: pages show the
-- client's own note that timings change on festival days and should be
-- confirmed before setting out. Editors can correct or unpublish any temple in
-- Admin -> Temples.
--
-- Five Google reviews the client quoted in the design are added as published.

alter table temples
  add column if not exists graha_en text not null default '',
  add column if not exists graha_ta text not null default '',
  add column if not exists circuit_order smallint;

with guide (slug, ord, graha_en, graha_ta, am_open, am_close, pm_open, pm_close) as (
  values
    ('srivaikuntam-kallapiran',                 1, 'Surya (Sun)',      'சூரியன்',   '07:00', '12:00', '17:00', '20:00'),
    ('natham-vijayasana-perumal',               2, 'Chandra (Moon)',   'சந்திரன்',  '08:00', '13:00', '13:30', '18:00'),
    ('thirupuliyangudi-kaisina-vendhan',        3, 'Budhan (Mercury)', 'புதன்',     '06:30', '12:00', '16:00', '20:00'),
    ('rettai-tirupathi-north',                  4, 'Ketu',             'கேது',      '08:30', '11:30', '18:00', '20:30'),
    ('rettai-tirupathi-south',                  5, 'Rahu',             'ராகு',      '06:30', '12:00', '16:00', '20:00'),
    ('thenthiruperai-makara-nedunkuzhaikathar', 6, 'Shukra (Venus)',   'சுக்கிரன்', '07:30', '12:00', '17:00', '20:00'),
    ('perungulam-mayakoothar',                  7, 'Shani (Saturn)',   'சனி',       '07:30', '12:00', '17:00', '20:00'),
    ('thirukolur-vaithamanidhi-perumal',        8, 'Sevvai (Mars)',    'செவ்வாய்',  '06:00', '12:00', '17:00', '20:30'),
    ('alwarthirunagari-adinathar',              9, 'Guru (Jupiter)',   'குரு',      '05:30', '12:00', '16:00', '20:30'),
    ('papanasam-papanasanathar',                1, 'Surya (Sun)',      'சூரியன்',   '06:00', '13:00', '16:30', '20:30'),
    ('cheranmahadevi-kailasanathar',            2, 'Chandra (Moon)',   'சந்திரன்',  '07:00', '10:00', '17:00', '19:00'),
    ('kodaganallur-kailasanathar',              3, 'Sevvai (Mars)',    'செவ்வாய்',  '06:00', '12:00', '17:00', '19:00'),
    ('kunnathur-kailasanathar',                 4, 'Rahu',             'ராகு',      '06:00', '11:00', '17:00', '20:00'),
    ('murappanadu-kailasanathar',               5, 'Guru (Jupiter)',   'குரு',      '07:00', '12:00', '16:00', '19:00'),
    ('srivaikuntam-kailasanathar',              6, 'Shani (Saturn)',   'சனி',       '06:00', '10:30', '17:30', '20:00'),
    ('thenthiruperai-kailasanathar',            7, 'Budhan (Mercury)', 'புதன்',     '06:30', '11:00', '17:00', '20:00'),
    ('rajapathy-kailasanathar',                 8, 'Ketu',             'கேது',      '06:00', '11:00', '16:00', '20:00'),
    ('saendha-poomangalam-kailasanathar',       9, 'Shukra (Venus)',   'சுக்கிரன்', '07:00', '11:00', '17:00', '20:00')
)
update temples t set
  circuit_order = g.ord,
  graha_en = g.graha_en,
  graha_ta = g.graha_ta,
  timings = jsonb_build_array(
    jsonb_build_object('label_en', 'Morning', 'label_ta', 'காலை', 'opens', g.am_open, 'closes', g.am_close),
    jsonb_build_object('label_en', 'Evening', 'label_ta', 'மாலை', 'opens', g.pm_open, 'closes', g.pm_close)
  ),
  timings_verified = false,
  status = case when t.status = 'draft' then 'published' else t.status end,
  verification_status = case when t.status = 'draft' then 'verified' else t.verification_status end,
  verified_at = coalesce(t.verified_at, now())
from guide g
where t.slug = g.slug and t.is_demo = false;

insert into temple_sources (temple_id, url, title, publisher, is_official, notes)
select t.id, 'https://anantavihara.com/temple-timings/', 'Temple timings — Ananta Vihara', 'Ananta Vihara', false,
       'Timings, Navagraha and circuit order supplied by the property in its approved site design. Timings change on festival days; confirm with the temple.'
from temples t
where t.circuit_order is not null
  and not exists (select 1 from temple_sources s where s.temple_id = t.id and s.url = 'https://anantavihara.com/temple-timings/' and s.notes like 'Timings, Navagraha%');

insert into reviews (guest_name, rating, body, source, source_url, verified, status, published_at)
select v.guest_name, 5, v.body, 'google', 'https://maps.google.com/?cid=6341653768852036655', true, 'published', now()
from (values
  ('Ankita K S', 'We had a wonderful stay and couldn’t have asked for a better experience. Deva was an exceptional host, very helpful, responsive and supportive throughout. The house was clean, comfortable and equipped with all the necessary amenities and parking, making us feel right at home.'),
  ('Dr Saravanakumar', 'What surprised us the most was seeing the kids completely forget about their phones and gadgets. They were running around, playing outside, and enjoying the backyard the whole time. The place has such a nice environment for families.'),
  ('Murukan K', 'The backyard at Ananta Vihara was the biggest highlight for us. Kids usually get bored inside rooms, but here they played freely for hours. The outdoor shower setup was something very different and they enjoyed it so much.'),
  ('Bijoux Byhemasinha', 'The parking facility here is really convenient. Both covered parking and open parking spaces are available, which made it easy for our entire group to park without any problem. The property is spacious and well planned.'),
  ('Sankar Rock', 'Had a wonderful 2-day stay here! The experience was great from start to finish. The owner is very responsive, and the house has a huge backyard with convenient car parking. Everything was perfect—highly recommend.')
) as v(guest_name, body)
where not exists (select 1 from reviews r where r.guest_name = v.guest_name and r.source = 'google');

-- The client's newer room photographs from the design, first in each room's
-- gallery; the earlier photographs stay after them.
with photos (slug, url, alt_en, alt_ta, ord) as (
  values
    ('villa', '/images/property/villa-room-a.webp', 'Bedroom in the Villa with a king-size bed', 'வில்லாவின் கிங் படுக்கை அறை', 1),
    ('villa', '/images/property/villa-room-b.webp', 'Villa bedroom with built-in wardrobes', 'அலமாரிகளுடன் வில்லா படுக்கையறை', 2),
    ('villa', '/images/property/villa-room-c.webp', 'Second bedroom in the Villa', 'வில்லாவின் இரண்டாவது படுக்கையறை', 3),
    ('villa', '/images/property/kitchenette-3.webp', 'The Villa kitchenette', 'வில்லாவின் சிறு சமையலறை', 4),
    ('villa', '/images/property/kitchenette-4.webp', 'Kitchenette with stove and utensils', 'அடுப்பும் பாத்திரங்களும் கொண்ட சிறு சமையலறை', 5),
    ('villa', '/images/property/room-d.webp', 'Inside the Villa', 'வில்லாவின் உள்ளே', 6),
    ('villa', '/images/property/terrace-1.webp', 'Open terrace with trees and seating', 'மரங்களும் இருக்கைகளும் கொண்ட திறந்த மாடி', 7),
    ('villa', '/images/property/backyard-1.webp', 'The backyard and outdoor seating', 'பின்புறத் தோட்டமும் வெளி இருக்கைகளும்', 8),
    ('villa', '/images/property/room-e.webp', 'Villa interior', 'வில்லா உட்புறம்', 9),
    ('single-ac-room', '/images/property/single-room-a.webp', 'Single AC Room with a king-size bed', 'கிங் படுக்கையுடன் ஒற்றை ஏசி அறை', 1),
    ('single-ac-room', '/images/property/single-room-b.webp', 'Single AC Room with wardrobe and mirror', 'அலமாரியும் கண்ணாடியும் கொண்ட ஒற்றை ஏசி அறை', 2),
    ('single-ac-room', '/images/property/terrace-2.webp', 'The open courtyard outside the rooms', 'அறைகளுக்கு வெளியே உள்ள திறந்த முற்றம்', 3),
    ('single-ac-room', '/images/property/room-d.webp', 'Inside the guest rooms', 'விருந்தினர் அறைகளின் உள்ளே', 4)
), added as (
  insert into room_images (room_id, url, alt_en, alt_ta, sort_order, is_cover)
  select r.id, p.url, p.alt_en, p.alt_ta, p.ord - 100, p.ord = 1
  from photos p join rooms r on r.slug = p.slug
  where not exists (select 1 from room_images i where i.room_id = r.id and i.url = p.url)
  returning room_id
)
update room_images i set is_cover = false
where i.room_id in (select room_id from added) and i.url not like '/images/property/%.webp';
