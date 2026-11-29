ALTER TABLE "searches"
ADD COLUMN IF NOT EXISTS "isDeleted" boolean DEFAULT false NOT NULL;