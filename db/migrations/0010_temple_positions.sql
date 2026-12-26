-- Real positions and road distances for the eighteen circuit temples.
--
-- Positions are from OpenStreetMap (© OpenStreetMap contributors, ODbL). Kunnathur is not on
-- OpenStreetMap; its position comes from the GPS tags of two photographs and is approximate.
-- Kilometres are the driving distance from beside the Thirukolur temple, measured on OpenStreetMap
-- roads in December 2026. Minutes allow for slower village roads and stay approximate.
-- Figures that staff have already changed are left alone.

create temporary table temple_positions (slug text primary key, lat float8, lng float8, km numeric(6,1), mins int) on commit drop;
insert into temple_positions values
  ('srivaikuntam-kallapiran', 8.63116, 77.9096, 8.3, 15),
  ('natham-vijayasana-perumal', 8.63702, 77.92416, 8.9, 15),
  ('thirupuliyangudi-kaisina-vendhan', 8.63974, 77.93276, 8, 15),
  ('rettai-tirupathi-north', 8.61202, 77.97222, 7.9, 15),
  ('rettai-tirupathi-south', 8.60929, 77.97282, 8.2, 15),
  ('thenthiruperai-makara-nedunkuzhaikathar', 8.6032, 77.98599, 4.4, 10),
  ('perungulam-mayakoothar', 8.6417, 77.99397, 13.1, 25),
  ('thirukolur-vaithamanidhi-perumal', 8.59676, 77.95772, 0.2, 2),
  ('alwarthirunagari-adinathar', 8.60706, 77.93816, 3.9, 10),
  ('papanasam-papanasanathar', 8.71349, 77.3687, 78.8, 120),
  ('cheranmahadevi-kailasanathar', 8.69987, 77.57568, 56.1, 85),
  ('kodaganallur-kailasanathar', 8.69821, 77.58953, 50.5, 80),
  ('kunnathur-kailasanathar', 8.69098, 77.67631, 42.8, 65),
  ('murappanadu-kailasanathar', 8.72243, 77.83085, 26.3, 45),
  ('srivaikuntam-kailasanathar', 8.63596, 77.91397, 9.1, 20),
  ('thenthiruperai-kailasanathar', 8.60455, 77.99051, 4.9, 10),
  ('rajapathy-kailasanathar', 8.61217, 78.02875, 11.2, 20),
  ('saendha-poomangalam-kailasanathar', 8.63248, 78.08249, 19.4, 30);

update temples t
   set latitude = coalesce(t.latitude, p.lat),
       longitude = coalesce(t.longitude, p.lng),
       stated_distance_km = case when t.stated_distance_source like 'anantavihara.com%' or t.stated_distance_km is null then p.km else t.stated_distance_km end,
       stated_distance_source = case when t.slug <> 'thirukolur-vaithamanidhi-perumal' and (t.stated_distance_source like 'anantavihara.com%' or t.stated_distance_km is null) then 'Measured by road on OpenStreetMap, December 2026' else t.stated_distance_source end
  from temple_positions p
 where p.slug = t.slug;

update planner_kb k
   set distance_km = p.km, drive_minutes = p.mins, source = 'Measured by road on OpenStreetMap (' || trim(to_char(p.km, 'FM999990.9'), '.') || ' km)'
  from temple_positions p join temples t on t.slug = p.slug
 where k.temple_id = t.id and k.source like 'Estimated from the stated distance%';

-- The trip planner opens with the road map, unless a style was already picked.
update site_settings set value = jsonb_set(value, '{style}', '"road"') where key = 'planner_setup' and value->>'style' = 'timeline';
