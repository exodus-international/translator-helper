-- Every invitation made before this granted Translator, so the default is also
-- the right value for the rows that already exist.
ALTER TABLE "invitation" ADD COLUMN "role" "ProjectRole" NOT NULL DEFAULT 'TRANSLATOR';
