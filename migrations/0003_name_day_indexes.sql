-- Every stats report selects one event name, which the (day, name) indexes cannot serve, so each report read both
-- tables whole.
CREATE INDEX events_name_day ON events (name, day);
CREATE INDEX daily_totals_name_day ON daily_totals (name, day);
