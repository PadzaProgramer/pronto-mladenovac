CREATE TABLE IF NOT EXISTS protection(
 oid INTEGER PRIMARY KEY REFERENCES orders(id),
 sealed TEXT,
 answer TEXT CHECK(answer IN ('fulfilled','contact','none')),
 answered INTEGER
);
CREATE INDEX IF NOT EXISTS created_orders ON orders(created);
CREATE TRIGGER IF NOT EXISTS clear_private AFTER UPDATE OF state ON orders
WHEN new.state IN ('odbijena','otkazana') BEGIN
 UPDATE protection SET sealed=NULL WHERE oid=new.id;
 INSERT OR IGNORE INTO events(oid,state,dest,at) SELECT new.id,'otkazana','restaurant',unixepoch()*1000 WHERE new.state='otkazana';
END;
CREATE TRIGGER IF NOT EXISTS feedback_owner AFTER UPDATE OF answer ON protection
WHEN new.answer='fulfilled' AND old.answer IS NULL BEGIN
 INSERT OR IGNORE INTO events(oid,state,dest,at) VALUES(new.oid,'review','owner',new.answered);
END;
