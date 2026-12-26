-- Who can go to an event: set on the event page, and fed by the Confirm polls
-- started from it (AvailabilityPoll.forEventId).

-- AlterTable
ALTER TABLE "AvailabilityPoll" ADD COLUMN "forEventId" UUID;

-- CreateTable
CREATE TABLE "EventPerson" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "userId" UUID,
    "fillInName" TEXT,
    "available" BOOLEAN,
    "statusAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventPerson_pkey" PRIMARY KEY ("id")
);

-- The API is the only reader.
ALTER TABLE "EventPerson" ENABLE ROW LEVEL SECURITY;

-- A bandmate or a fill-in, never both and never neither.
ALTER TABLE "EventPerson" ADD CONSTRAINT "EventPerson_user_or_fill_in" CHECK (
  ("userId" IS NOT NULL AND "fillInName" IS NULL)
  OR ("userId" IS NULL AND "fillInName" IS NOT NULL)
);

-- CreateIndex
CREATE INDEX "AvailabilityPoll_forEventId_idx" ON "AvailabilityPoll"("forEventId");
CREATE INDEX "EventPerson_eventId_idx" ON "EventPerson"("eventId");
CREATE UNIQUE INDEX "EventPerson_eventId_userId_key" ON "EventPerson"("eventId", "userId");

-- AddForeignKey
ALTER TABLE "AvailabilityPoll" ADD CONSTRAINT "AvailabilityPoll_forEventId_fkey" FOREIGN KEY ("forEventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EventPerson" ADD CONSTRAINT "EventPerson_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EventPerson" ADD CONSTRAINT "EventPerson_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
