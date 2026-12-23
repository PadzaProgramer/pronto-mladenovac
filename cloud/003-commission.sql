CREATE TABLE IF NOT EXISTS commission_entries(
 order_id INTEGER PRIMARY KEY REFERENCES orders(id),
 base_rsd INTEGER NOT NULL CHECK(base_rsd>0),
 minutes INTEGER NOT NULL CHECK(minutes IN (30,45,60,90)),
 booked_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS book_on_prep AFTER UPDATE OF state ON orders
WHEN old.state='nova' AND new.state='realizovana' AND new.prep_minutes IS NOT NULL
BEGIN
 INSERT INTO commission_entries(order_id,base_rsd,minutes,booked_at)
 VALUES(new.id,new.total,new.prep_minutes,unixepoch()*1000);
END;
