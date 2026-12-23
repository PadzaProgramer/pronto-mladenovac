CREATE TABLE IF NOT EXISTS bot(id INTEGER PRIMARY KEY CHECK(id=1),secret TEXT,username TEXT,owner TEXT,restaurant TEXT,code TEXT,expiry INTEGER,pending TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,token TEXT UNIQUE,digest TEXT,total INTEGER,summary TEXT,state TEXT DEFAULT 'nova',created INTEGER);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,oid INTEGER,state TEXT,dest TEXT,at INTEGER,attempt INTEGER DEFAULT 0,due INTEGER DEFAULT 0,sent INTEGER DEFAULT 0,UNIQUE(oid,state,dest));
CREATE TRIGGER IF NOT EXISTS created AFTER INSERT ON orders BEGIN
 INSERT INTO events(oid,state,dest,at) VALUES(new.id,new.state,'restaurant',new.created),(new.id,new.state,'owner',new.created);
END;
CREATE TRIGGER IF NOT EXISTS changed AFTER UPDATE OF state ON orders WHEN old.state<>new.state BEGIN
 INSERT INTO events(oid,state,dest,at) VALUES(new.id,new.state,'owner',unixepoch()*1000);
END;
