ALTER TABLE inventory_items
  ADD COLUMN IF NOT EXISTS years_in_service NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS acquisition_date DATE,
  ADD COLUMN IF NOT EXISTS acquisition_type TEXT,
  ADD COLUMN IF NOT EXISTS giver TEXT,
  ADD COLUMN IF NOT EXISTS purchase_cost NUMERIC(14,2);

CREATE TABLE IF NOT EXISTS excel_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_file TEXT NOT NULL,
  department_id UUID REFERENCES departments(id),
  status TEXT NOT NULL DEFAULT 'PREVIEW',
  source_row_count INTEGER NOT NULL DEFAULT 0,
  imported_row_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS excel_import_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES excel_import_batches(id) ON DELETE CASCADE,
  source_row INTEGER NOT NULL,
  raw_data JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  inventory_item_id UUID REFERENCES inventory_items(id),
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
