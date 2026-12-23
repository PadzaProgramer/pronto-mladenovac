CREATE INDEX IF NOT EXISTS commission_by_date ON commission_entries(booked_at,base_rsd,rate_percent);
CREATE INDEX IF NOT EXISTS owner_rejections_by_date ON events(at) WHERE dest='owner' AND state='odbijena';
