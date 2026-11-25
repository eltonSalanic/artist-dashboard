-- AlterTable: an event's `location` stays the venue's name; `address` is the
-- venue's street address, the only thing the apps hand to a maps app.
ALTER TABLE "Event" ADD COLUMN "address" TEXT;
