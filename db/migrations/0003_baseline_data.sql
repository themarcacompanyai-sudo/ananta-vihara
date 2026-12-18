-- Baseline reference data. Safe for production.
-- Business facts below were imported from the client's existing website
-- (anantavihara.com, read 2026-12-18) and are marked with data_source. They
-- must be confirmed by the client before launch (see PROJECT_STATUS.md).
-- Temple records are imported as UNVERIFIED DRAFTS: they are not public until
-- an administrator adds sources and verifies them.

insert into roles (key, name, description, rank) values
  ('super_admin',   'Super Admin',    'Full access including staff, permissions and system settings', 100),
  ('administrator', 'Administrator',  'Full operational access except super-admin management', 90),
  ('manager',       'Manager',        'Reservations, rooms, guests, housekeeping, content oversight and reports', 70),
  ('receptionist',  'Receptionist',   'Front desk: reservations, check-in/out, guests, housekeeping', 40),
  ('accountant',    'Accountant',     'Payments, refunds, invoices and financial reports', 50),
  ('content_editor','Content Editor', 'Temples, festivals, journal articles, AI studio and media', 30);

insert into article_categories (slug, name_en, name_ta, sort_order) values
  ('temple-guides',      'Temple Guides',      'கோயில் வழிகாட்டிகள்', 1),
  ('festival-guides',    'Festival Guides',    'திருவிழா வழிகாட்டிகள்', 2),
  ('spiritual-travel',   'Spiritual Travel',   'ஆன்மீகப் பயணம்', 3),
  ('local-experiences',  'Local Experiences',  'உள்ளூர் அனுபவங்கள்', 4),
  ('pilgrimage-guides',  'Pilgrimage Guides',  'யாத்திரை வழிகாட்டிகள்', 5),
  ('travel-tips',        'Travel Tips',        'பயணக் குறிப்புகள்', 6),
  ('seasonal-guides',    'Seasonal Guides',    'பருவகால வழிகாட்டிகள்', 7);

insert into site_settings (key, value, description) values
  ('property', '{
     "name": "Ananta Vihara",
     "tagline_en": "An Elevated Stay. A Sacred Journey.",
     "address_line": "1/42, Mutharamanan Kovil Street, Near Vaithamanidhi Perumal Temple",
     "locality": "Thirukolur",
     "region": "Tamil Nadu",
     "postal_code": "628612",
     "country": "IN",
     "latitude": null,
     "longitude": null,
     "coordinates_verified": false,
     "google_maps_url": "https://maps.app.goo.gl/1JBqE4DKpka7tACd9",
     "google_place_id": "ChIJOzezxGCLAzsRL1zx1IAUAlg"
   }', 'Property identity and location. Coordinates must be set by an administrator.'),
  ('contact', '{
     "phones": ["+91 86086 25550", "+91 86086 15550"],
     "whatsapp": "+918608625550",
     "whatsapp_url": "https://wa.link/ar9lt7",
     "email": "anantaviharastay@gmail.com",
     "bookings_email": "bookings@anantavihara.com"
   }', 'Public contact details'),
  ('social', '{
     "facebook": "https://www.facebook.com/profile.php?id=61585188275669",
     "instagram": "https://www.instagram.com/ananta_vihara/"
   }', 'Social profiles'),
  ('booking', '{
     "check_in_time": "12:00",
     "check_out_time": "11:00",
     "hold_minutes": 15,
     "max_nights": 30,
     "max_advance_days": 365,
     "min_lead_hours": 0
   }', 'Booking rules (times in Asia/Kolkata)'),
  ('payment', '{
     "mode": "online_advance",
     "advance_percent": 30,
     "currency": "INR"
   }', 'mode: online_advance | online_full | pay_at_property. CLIENT TO CONFIRM — live site states both 30% advance and pay-at-property.'),
  ('tax', '{
     "enabled": false,
     "percent": 0,
     "label": "GST",
     "gstin": null
   }', 'Tax on room tariff. Disabled until the client confirms GST registration and rate.'),
  ('cancellation', '{
     "free_cancellation_hours": 24,
     "refund_percent_within_window": 0,
     "summary_en": "Free cancellation up to 24 hours before check-in time. Cancellations within 24 hours are at management discretion. No-shows may be treated as cancelled.",
     "summary_ta": ""
   }', 'Cancellation policy used by the booking engine and policy pages. refund_percent_within_window applies to cancellations inside the 24h window.'),
  ('features', '{
     "ai_concierge": true,
     "journey_planner": true,
     "whatsapp_notifications": false,
     "guest_accounts": true,
     "show_demo_content": false
   }', 'Feature switches'),
  ('house_rules', '{
     "items_en": [
       "Valid government-issued photo ID is required for all guests at check-in.",
       "Smoking and alcohol are not permitted inside the property.",
       "Please avoid loud music or disturbance, especially at night.",
       "Guests are responsible for any damage to the property during their stay."
     ],
     "items_ta": []
   }', 'House rules shown on room pages and at checkout'),
  ('invoice', '{
     "prefix": "AV",
     "legal_name": "Ananta Vihara",
     "footer_note": "Thank you for staying with us."
   }', 'Invoice configuration');

-- Rooms ------------------------------------------------------------------
insert into rooms (slug, name_en, name_ta, summary_en, description_en, bed_configuration_en,
                   max_adults, max_children, max_occupancy, base_occupancy, base_price_paise,
                   amenities, status, sort_order, data_source)
values
 ('villa', 'The Villa', 'வில்லா',
  'A private villa for families and small pilgrim groups, two minutes on foot from the Vaithamanidhi Perumal Temple.',
  'The Villa is the whole private stay: air-conditioning throughout, two attached bathrooms with hot water, a sitting area and a small kitchenette with a kettle and utensils. A covered courtyard and a large backyard give families room to rest between temple visits, with covered parking inside the gate.',
  '1 king-size bed + 2 single beds',
  6, 2, 6, 4, 550000,
  '["air_conditioning","attached_bathroom","hot_water","kitchenette","sitting_area","luggage_storage","wifi","parking","housekeeping","child_amenities_on_request","cctv_common_areas","drinking_water"]',
  'published', 1, 'anantavihara.com/room/villa (2026-12-18): from ₹5,500/night, 4–6 guests'),
 ('single-ac-room', 'Single AC Room', 'ஒற்றை ஏசி அறை',
  'A quiet air-conditioned room for two, with an attached bathroom and 24/7 hot water.',
  'A calm, air-conditioned room for two adults with a king-size bed, desk and seating, an attached bathroom with round-the-clock hot water, high-speed Wi-Fi and fresh toiletries. The temple is a two-minute walk away.',
  '1 king-size bed',
  2, 0, 2, 2, 350000,
  '["air_conditioning","attached_bathroom","hot_water","wifi","desk","luggage_storage","toiletries","parking","housekeeping","cctv_common_areas","drinking_water"]',
  'published', 2, 'anantavihara.com/room/single-ac-room (2026-12-18): from ₹3,500/night, 2 adults');

insert into room_images (room_id, url, alt_en, sort_order, is_cover)
select r.id, i.url, i.alt, i.ord, i.cover from rooms r
join (values
  ('villa', '/images/property/villa-bedroom-1.jpeg', 'King-size bed with built-in wardrobes in the Villa', 1, true),
  ('villa', '/images/property/courtyard-1.jpeg', 'Covered courtyard with palms and planters', 2, false),
  ('villa', '/images/property/villa-bedroom-2.jpeg', 'Air-conditioned bedroom in the Villa', 3, false),
  ('villa', '/images/property/kitchenette-1.jpeg', 'Kitchenette with stove, kettle and utensils', 4, false),
  ('villa', '/images/property/villa-bedroom-3.jpg', 'Bedroom with built-in wardrobe in the Villa', 5, false),
  ('single-ac-room', '/images/property/single-ac-room-1.jpeg', 'Single AC Room with king-size bed', 1, true),
  ('single-ac-room', '/images/property/single-ac-room-2.jpeg', 'Single AC Room with dresser and window', 2, false)
) as i(slug, url, alt, ord, cover) on i.slug = r.slug;

-- Physical units. ASSUMPTION: one unit per room type (client to confirm).
insert into physical_room_units (room_id, code, label)
select id, 'VILLA-1', 'Villa' from rooms where slug = 'villa';
insert into physical_room_units (room_id, code, label)
select id, 'SAC-1', 'Single AC Room 1' from rooms where slug = 'single-ac-room';

-- Temples: unverified drafts. Distances are as stated on the property's own
-- website, approximate, and NOT routed driving distances.
insert into temples (slug, name_en, name_ta, deity_en, category, circuits, town, district,
                     stated_distance_km, stated_distance_source, status, verification_status)
values
 ('thirukolur-vaithamanidhi-perumal', 'Sri Vaithamanidhi Perumal Temple', 'ஸ்ரீ வைத்தமாநிதி பெருமாள் கோயில்', 'Vaithamanidhi Perumal', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Thirukolur', 'Thoothukudi', 0.2, 'anantavihara.com — "2-min walk"', 'draft', 'unverified'),
 ('srivaikuntam-kallapiran', 'Srivaikuntam (Kallapiran) Temple', 'ஸ்ரீவைகுண்டம் கள்ளப்பிரான் கோயில்', 'Vaikuntanathar (Kallapiran)', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Srivaikuntam', 'Thoothukudi', 5, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('natham-vijayasana-perumal', 'Natham (Varagunamangai) Vijayasana Perumal Temple', 'நத்தம் விஜயாசனப் பெருமாள் கோயில்', 'Vijayasana Perumal', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Natham', 'Thoothukudi', 8, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('thirupuliyangudi-kaisina-vendhan', 'Thirupuliyangudi Kaisina Vendhan Temple', 'திருப்புளிங்குடி காய்சினவேந்தப் பெருமாள் கோயில்', 'Kaisina Vendhan', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Thirupuliyangudi', 'Thoothukudi', 18, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('rettai-tirupathi-north', 'Rettai Tirupathi (North) — Aravindalochanar Temple', 'இரட்டைத் திருப்பதி (வடக்கு)', 'Aravindalochanar', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Thirutholaivillimangalam', 'Thoothukudi', 15, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('rettai-tirupathi-south', 'Rettai Tirupathi (South) — Devapiran Temple', 'இரட்டைத் திருப்பதி (தெற்கு)', 'Devapiran', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Thirutholaivillimangalam', 'Thoothukudi', 15, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('thenthiruperai-makara-nedunkuzhaikathar', 'Thenthiruperai Makara Nedunkuzhaikathar Temple', 'தென்திருப்பேரை மகர நெடுங்குழைக்காதர் கோயில்', 'Makara Nedunkuzhaikathar', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Thenthiruperai', 'Thoothukudi', 12, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('perungulam-mayakoothar', 'Perungulam (Thirukkulanthai) Mayakoothar Temple', 'பெருங்குளம் மாயக்கூத்தர் கோயில்', 'Mayakoothar', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Perungulam', 'Thoothukudi', 10, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('alwarthirunagari-adinathar', 'Alwarthirunagari Adinathar Temple', 'ஆழ்வார்திருநகரி ஆதிநாதர் கோயில்', 'Adinathar', 'nava_tirupati', '{nava_tirupati,divya_desam}', 'Alwarthirunagari', 'Thoothukudi', 4, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('papanasam-papanasanathar', 'Papanasam Papanasanathar Temple', 'பாபநாசம் பாபநாசநாதர் கோயில்', 'Papanasanathar', 'nava_kailayam', '{nava_kailayam}', 'Papanasam', 'Tirunelveli', 70, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('cheranmahadevi-kailasanathar', 'Cheranmahadevi Kailasanathar Temple', 'சேரன்மகாதேவி கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Cheranmahadevi', 'Tirunelveli', 45, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('kodaganallur-kailasanathar', 'Kodaganallur Kailasanathar Temple', 'கோடகநல்லூர் கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Kodaganallur', 'Tirunelveli', 50, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('kunnathur-kailasanathar', 'Kunnathur Kailasanathar Temple', 'குன்னத்தூர் கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Kunnathur', 'Tirunelveli', 35, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('murappanadu-kailasanathar', 'Murappanadu Kailasanathar Temple', 'முறப்பநாடு கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Murappanadu', 'Thoothukudi', 20, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('srivaikuntam-kailasanathar', 'Srivaikuntam Kailasanathar Temple', 'ஸ்ரீவைகுண்டம் கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Srivaikuntam', 'Thoothukudi', 5, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('thenthiruperai-kailasanathar', 'Thenthiruperai Kailasanathar Temple', 'தென்திருப்பேரை கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Thenthiruperai', 'Thoothukudi', 12, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('rajapathy-kailasanathar', 'Rajapathy Kailasanathar Temple', 'ராஜபதி கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Rajapathy', 'Thoothukudi', 20, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('saendha-poomangalam-kailasanathar', 'Saendha Poomangalam Kailasanathar Temple', 'சேர்ந்தபூமங்கலம் கைலாசநாதர் கோயில்', 'Kailasanathar', 'nava_kailayam', '{nava_kailayam}', 'Saendha Poomangalam', 'Thoothukudi', 28, 'anantavihara.com (approx.)', 'draft', 'unverified'),
 ('tiruchendur-subramaniya-swamy', 'Tiruchendur Subramaniya Swamy Temple', 'திருச்செந்தூர் சுப்பிரமணிய சுவாமி கோயில்', 'Lord Murugan', 'murugan', '{arupadai_veedu}', 'Tiruchendur', 'Thoothukudi', null, null, 'draft', 'unverified');

insert into temple_sources (temple_id, url, title, publisher, is_official, notes)
select id, 'https://anantavihara.com/temple-timings/', 'Temple Timings — Ananta Vihara', 'Ananta Vihara', false,
       'Property website. Lists two different timing sets for this temple (About page: 7:30–12:00, 16:00–20:00; Temple Timings page: 6:00–12:00, 17:00–20:30). Verify with the temple before publishing timings.'
from temples where slug = 'thirukolur-vaithamanidhi-perumal';

-- Default pilgrimage circuit (draft until its temples are verified).
insert into pilgrimage_routes (slug, name_en, name_ta, circuit, description_en, status)
values ('nava-tirupati', 'Nava Tirupati', 'நவ திருப்பதி', 'nava_tirupati',
        'The nine Vishnu temples of the Nava Tirupati circuit along the Tamirabarani river, which includes the Vaithamanidhi Perumal Temple at Thirukolur.', 'draft');

insert into pilgrimage_stops (route_id, temple_id, position)
select r.id, t.id, s.pos
from pilgrimage_routes r
join (values
  ('srivaikuntam-kallapiran', 1), ('natham-vijayasana-perumal', 2), ('thirupuliyangudi-kaisina-vendhan', 3),
  ('perungulam-mayakoothar', 4), ('rettai-tirupathi-north', 5), ('rettai-tirupathi-south', 6),
  ('thenthiruperai-makara-nedunkuzhaikathar', 7), ('thirukolur-vaithamanidhi-perumal', 8), ('alwarthirunagari-adinathar', 9)
) as s(slug, pos) on true
join temples t on t.slug = s.slug
where r.slug = 'nava-tirupati';
