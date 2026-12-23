ALTER TABLE orders ADD COLUMN prep_minutes INTEGER CHECK(prep_minutes IN (30,45,60,90));
