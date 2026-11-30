CREATE TABLE doc_customers (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('company','entrepreneur','person')),
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  venue_name TEXT NOT NULL,
  search_key TEXT NOT NULL,
  details TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1,
  write_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE doc_customer_sites (
  customer_id TEXT NOT NULL REFERENCES doc_customers(id),
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  PRIMARY KEY (customer_id, site_id)
);
--> statement-breakpoint
CREATE TABLE doc_executor (
  id INTEGER PRIMARY KEY CHECK (id=1),
  details TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE doc_deals (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES doc_customers(id),
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  currency TEXT NOT NULL,
  discount_minor INTEGER NOT NULL CHECK (discount_minor>=0),
  total_minor INTEGER NOT NULL CHECK (total_minor>=0),
  contract_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  signed_date TEXT,
  signed_total_minor INTEGER,
  signed_currency TEXT,
  details TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  write_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX doc_deal_customer_date ON doc_deals (customer_id, contract_date);
--> statement-breakpoint
CREATE TABLE doc_services (
  deal_id TEXT NOT NULL REFERENCES doc_deals(id),
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli>0),
  price_minor INTEGER NOT NULL CHECK (price_minor>=0),
  total_minor INTEGER NOT NULL CHECK (total_minor>=0),
  PRIMARY KEY (deal_id, position)
);
--> statement-breakpoint
CREATE TABLE doc_templates (
  type TEXT PRIMARY KEY NOT NULL,
  active_version TEXT NOT NULL REFERENCES doc_template_versions(id)
);
--> statement-breakpoint
CREATE TABLE doc_template_versions (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  original_name TEXT NOT NULL,
  variables TEXT NOT NULL,
  created_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  file_key TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE INDEX doc_templates_by_type ON doc_template_versions (type, created_at);
--> statement-breakpoint
CREATE TABLE doc_formats (
  type TEXT PRIMARY KEY NOT NULL,
  pattern TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE doc_sequences (
  type TEXT NOT NULL,
  year TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  PRIMARY KEY (type, year)
);
--> statement-breakpoint
CREATE TABLE doc_records (
  id TEXT PRIMARY KEY NOT NULL,
  deal_id TEXT NOT NULL REFERENCES doc_deals(id),
  type TEXT NOT NULL,
  number TEXT COLLATE NOCASE NOT NULL UNIQUE,
  contract_id TEXT REFERENCES doc_records(id),
  total_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  due_date TEXT NOT NULL,
  contract_date TEXT NOT NULL,
  document_date TEXT NOT NULL,
  template_id TEXT NOT NULL REFERENCES doc_template_versions(id),
  snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX doc_one_contract_and_invoice ON doc_records (deal_id, type) WHERE type IN ('contract','invoice');
--> statement-breakpoint
CREATE INDEX doc_records_deal ON doc_records (deal_id, created_at);
--> statement-breakpoint
CREATE TABLE doc_versions (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL REFERENCES doc_records(id),
  file_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  actor TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX doc_versions_document ON doc_versions (document_id, created_at);
--> statement-breakpoint
CREATE TABLE doc_version_pdfs (
  version_id TEXT PRIMARY KEY NOT NULL REFERENCES doc_versions(id),
  file_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE doc_payments (
  id TEXT PRIMARY KEY NOT NULL,
  deal_id TEXT NOT NULL REFERENCES doc_deals(id),
  currency TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor>0),
  paid_on TEXT NOT NULL,
  details TEXT NOT NULL,
  receipt_sent INTEGER NOT NULL DEFAULT 0 CHECK (receipt_sent IN (0,1)),
  receipt_file TEXT UNIQUE,
  receipt_name TEXT,
  receipt_type TEXT,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX doc_payments_deal_day ON doc_payments (deal_id, paid_on);
--> statement-breakpoint
CREATE TABLE doc_signed_files (
  id TEXT PRIMARY KEY NOT NULL,
  version_id TEXT NOT NULL REFERENCES doc_versions(id),
  file_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  actor TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX doc_signed_by_version ON doc_signed_files (version_id, created_at);
--> statement-breakpoint
CREATE TABLE doc_actions (
  id TEXT PRIMARY KEY NOT NULL,
  deal_id TEXT REFERENCES doc_deals(id),
  entity_id TEXT,
  kind TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  created_at TEXT NOT NULL,
  actor TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX doc_actions_deal ON doc_actions (deal_id, created_at);
