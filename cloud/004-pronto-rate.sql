ALTER TABLE commission_entries ADD COLUMN rate_percent INTEGER NOT NULL DEFAULT 10 CHECK(rate_percent=10);
CREATE VIEW pronto_commission AS
 SELECT order_id,base_rsd,rate_percent,base_rsd*rate_percent AS fee_para,minutes,booked_at
 FROM commission_entries;
