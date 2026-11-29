ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "emailVerified" boolean DEFAULT true NOT NULL;

CREATE TABLE IF NOT EXISTS "email_otp_challenges" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "userId" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "purpose" varchar(32) NOT NULL,
    "email" varchar(100) NOT NULL,
    "codeHash" text NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "expiresAt" timestamp NOT NULL,
    "consumedAt" timestamp,
    "createdAt" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "email_otp_user_purpose_created_idx"
ON "email_otp_challenges" ("userId", "purpose", "createdAt");
