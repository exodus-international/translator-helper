-- A btree index row holds at most 2,704 bytes, so the unique index on the whole
-- "sourceKey" refused long prayers and litanies. It is on a hash of it instead.

-- AlterTable
ALTER TABLE "standard_translation" ADD COLUMN "sourceKeyHash" TEXT;
-- The same hash `entryData` in standard-translation.repository.ts writes.
UPDATE "standard_translation" SET "sourceKeyHash" = encode(sha256(convert_to("sourceKey", 'UTF8')), 'hex');
ALTER TABLE "standard_translation" ALTER COLUMN "sourceKeyHash" SET NOT NULL;

-- DropIndex
DROP INDEX "standard_translation_languageId_sourceProjectId_sourceKey_key";

-- CreateIndex
-- NULLS NOT DISTINCT (Postgres 15+), added by hand: a null sourceProjectId
-- means "every project in the language", so two general entries with the same
-- source in one language are duplicates. Prisma's schema can't say this.
CREATE UNIQUE INDEX "standard_translation_scope_sourceKeyHash_key" ON "standard_translation"("languageId", "sourceProjectId", "sourceKeyHash") NULLS NOT DISTINCT;
