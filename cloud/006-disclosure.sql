ALTER TABLE protection ADD COLUMN synthetic INTEGER CHECK(synthetic IN (0,1));
CREATE TABLE IF NOT EXISTS contact_disclosures(
 order_id INTEGER PRIMARY KEY REFERENCES commission_entries(order_id),
 message_id INTEGER NOT NULL,
 telegram_edit_ms INTEGER,
 confirmed_ms INTEGER NOT NULL
);
