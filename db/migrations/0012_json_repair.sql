-- Rows written through the hosted database had their JSON encoded twice: the column held one string with the JSON
-- inside it. This unwraps them. The content does not change, and rows stored correctly are not touched.
update planner_plans set request = (request #>> '{}')::jsonb where jsonb_typeof(request) = 'string' and request #>> '{}' ~ '^\s*[\[{]';
update planner_plans set answers = (answers #>> '{}')::jsonb where jsonb_typeof(answers) = 'string' and answers #>> '{}' ~ '^\s*[\[{]';
update planner_plans set result = (result #>> '{}')::jsonb where jsonb_typeof(result) = 'string' and result #>> '{}' ~ '^\s*[\[{]';
update planner_plans set journey = (journey #>> '{}')::jsonb where jsonb_typeof(journey) = 'string' and journey #>> '{}' ~ '^\s*[\[{]';
update bookings set price_breakdown = (price_breakdown #>> '{}')::jsonb where jsonb_typeof(price_breakdown) = 'string' and price_breakdown #>> '{}' ~ '^\s*[\[{]';
update audit_logs set before = (before #>> '{}')::jsonb where jsonb_typeof(before) = 'string' and before #>> '{}' ~ '^\s*[\[{]';
update audit_logs set after = (after #>> '{}')::jsonb where jsonb_typeof(after) = 'string' and after #>> '{}' ~ '^\s*[\[{]';
