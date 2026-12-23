-- Align the live AppSetting.kind column with Prisma's enum without discarding
-- operator data. The original create-table migration used TEXT for this column
-- and created the enum type separately; db push therefore proposed to drop and
-- recreate the column. Convert the existing values in place instead.
DO $$
BEGIN
   IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AppSettingKind') THEN
      CREATE TYPE "AppSettingKind" AS ENUM ('Setting', 'Secret');
   END IF;
END
$$;

DO $$
BEGIN
   IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'AppSetting'
        AND column_name = 'kind'
        AND udt_name <> 'AppSettingKind'
   ) THEN
      ALTER TABLE "AppSetting"
         ALTER COLUMN "kind" DROP DEFAULT,
         ALTER COLUMN "kind" TYPE "AppSettingKind"
            USING "kind"::text::"AppSettingKind",
         ALTER COLUMN "kind" SET DEFAULT 'Setting';
   END IF;
END
$$;
