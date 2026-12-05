-- AlterTable
ALTER TABLE "NotificationDelivery" ADD COLUMN "claimedAt" TIMESTAMP(3);

-- Rows already stuck in SENDING have no claim time. Stamp them now, so the
-- dispatcher requeues them once the stale window passes, and a row an older
-- instance is still sending during a rolling deploy gets the same grace.
UPDATE "NotificationDelivery" SET "claimedAt" = CURRENT_TIMESTAMP WHERE "status" = 'SENDING';

-- CreateIndex
CREATE INDEX "NotificationDelivery_status_claimedAt_idx" ON "NotificationDelivery"("status", "claimedAt");
