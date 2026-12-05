-- No backfill: on its first run the reminder job finds the last day's due
-- reminders unmarked, queues them (the dedupe key turns each into a no-op)
-- and marks them.

-- AlterTable
ALTER TABLE "Reminder" ADD COLUMN     "queuedFor" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TaskReminder" ADD COLUMN     "queuedFor" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "EventReminder" ADD COLUMN     "queuedFor" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PushTicket" (
    "id" TEXT NOT NULL,
    "deliveryId" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PushTicket_createdAt_idx" ON "PushTicket"("createdAt");

-- CreateIndex
CREATE INDEX "PushTicket_deliveryId_idx" ON "PushTicket"("deliveryId");

-- CreateIndex
CREATE INDEX "Reminder_remindAt_idx" ON "Reminder"("remindAt");

-- AddForeignKey
ALTER TABLE "PushTicket" ADD CONSTRAINT "PushTicket_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "NotificationDelivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

