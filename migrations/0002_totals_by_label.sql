-- Totals keep each label apart rather than taking the largest, so a label forged in a few requests cannot replace
-- the one sent with most of an item's events.
DROP VIEW totals;

CREATE VIEW totals AS
SELECT day, name, item, label, detail, renderer, quality, reduced_motion, country,
	COUNT(*) AS events, SUM(value) AS value_sum, SUM(count) AS count_sum
FROM events
GROUP BY day, name, item, label, detail, renderer, quality, reduced_motion, country
UNION ALL
SELECT day, name, item, label, detail, renderer, quality, reduced_motion, country, events, value_sum, count_sum
FROM daily_totals;
