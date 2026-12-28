-- Messages sent through the contact page, and its settings such as whether each new message is emailed to Dave.
CREATE TABLE contact_messages (
	id INTEGER PRIMARY KEY,
	at TEXT NOT NULL,
	country TEXT,
	reply_to TEXT,
	message TEXT NOT NULL,
	read INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE contact_settings (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);
