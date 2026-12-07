-- Availability polls: an admin asks the band whether they are free on a day
-- (CONFIRM) or which days and times work (FIND). Inbox rows gain a POLL kind
-- that points at the poll.

-- CreateEnum
CREATE TYPE "PollKind" AS ENUM ('CONFIRM', 'FIND');

-- AlterEnum
ALTER TYPE "InboxKind" ADD VALUE 'POLL';

-- AlterTable
ALTER TABLE "MentionNotification" ADD COLUMN     "pollId" UUID;

-- CreateTable
CREATE TABLE "AvailabilityPoll" (
    "id" UUID NOT NULL,
    "boardId" UUID NOT NULL,
    "kind" "PollKind" NOT NULL,
    "eventType" "EventType" NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "location" TEXT,
    "address" TEXT,
    "days" TEXT[],
    "startMinute" INTEGER,
    "endMinute" INTEGER,
    "findTime" BOOLEAN NOT NULL DEFAULT false,
    "closedAt" TIMESTAMP(3),
    "eventId" UUID,
    "nudgedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AvailabilityPoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PollInvitee" (
    "id" UUID NOT NULL,
    "pollId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "answeredAt" TIMESTAMP(3),
    "available" BOOLEAN,
    "days" JSONB,

    CONSTRAINT "PollInvitee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AvailabilityPoll_boardId_closedAt_idx" ON "AvailabilityPoll"("boardId", "closedAt");

-- CreateIndex
CREATE INDEX "AvailabilityPoll_eventId_idx" ON "AvailabilityPoll"("eventId");

-- CreateIndex
CREATE INDEX "PollInvitee_userId_idx" ON "PollInvitee"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PollInvitee_pollId_userId_key" ON "PollInvitee"("pollId", "userId");

-- CreateIndex
CREATE INDEX "MentionNotification_pollId_idx" ON "MentionNotification"("pollId");

-- AddForeignKey
ALTER TABLE "MentionNotification" ADD CONSTRAINT "MentionNotification_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "AvailabilityPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AvailabilityPoll" ADD CONSTRAINT "AvailabilityPoll_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AvailabilityPoll" ADD CONSTRAINT "AvailabilityPoll_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AvailabilityPoll" ADD CONSTRAINT "AvailabilityPoll_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PollInvitee" ADD CONSTRAINT "PollInvitee_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "AvailabilityPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PollInvitee" ADD CONSTRAINT "PollInvitee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The API is the only reader (see 20261102200000_lock_down_data_api).
ALTER TABLE "AvailabilityPoll" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PollInvitee" ENABLE ROW LEVEL SECURITY;
