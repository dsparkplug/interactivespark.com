-- Today's visitors, one row each under a hash of their address and browser with a salt that changes every UTC day.
-- The first roll-up after the day ends replaces it with a count per country and deletes its salt. WITHOUT ROWID keeps
-- the rows in hash order, so their arrival order cannot be matched to the events' row ids.
CREATE TABLE visitors (
	day TEXT NOT NULL,
	hash TEXT NOT NULL,
	country TEXT,
	PRIMARY KEY (day, hash)
) WITHOUT ROWID;

CREATE TABLE daily_visitors (
	day TEXT NOT NULL,
	country TEXT,
	visitors INTEGER NOT NULL
);

CREATE VIEW visitor_totals AS
SELECT day, country, COUNT(*) AS visitors FROM visitors GROUP BY day, country
UNION ALL
SELECT day, country, visitors FROM daily_visitors;
