CREATE TABLE events (
	id INTEGER PRIMARY KEY,
	day TEXT NOT NULL,
	at TEXT NOT NULL,
	name TEXT NOT NULL,
	renderer TEXT,
	quality TEXT,
	reduced_motion INTEGER,
	country TEXT,
	item TEXT,
	label TEXT,
	detail TEXT,
	value REAL,
	count INTEGER
);

CREATE INDEX events_day_name ON events (day, name);

CREATE TABLE daily_totals (
	day TEXT NOT NULL,
	name TEXT NOT NULL,
	item TEXT,
	label TEXT,
	detail TEXT,
	renderer TEXT,
	quality TEXT,
	reduced_motion INTEGER,
	country TEXT,
	events INTEGER NOT NULL,
	value_sum REAL,
	count_sum INTEGER
);

CREATE INDEX daily_totals_day_name ON daily_totals (day, name);

CREATE TABLE meta (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);

-- Recent raw events and rolled-up older days in the same shape, so totals over any period need one query.
CREATE VIEW totals AS
SELECT day, name, item, MAX(label) AS label, detail, renderer, quality, reduced_motion, country,
	COUNT(*) AS events, SUM(value) AS value_sum, SUM(count) AS count_sum
FROM events
GROUP BY day, name, item, detail, renderer, quality, reduced_motion, country
UNION ALL
SELECT day, name, item, label, detail, renderer, quality, reduced_motion, country, events, value_sum, count_sum
FROM daily_totals;
