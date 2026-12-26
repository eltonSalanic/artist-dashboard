-- Fill-ins on availability polls: people outside the band, asked by a private
-- link. A place on a poll now belongs to a bandmate (userId) or to a fill-in
-- (a name and the token in their link).

-- AlterTable
ALTER TABLE "PollInvitee" ADD COLUMN     "fillInName" TEXT,
ADD COLUMN     "fillInToken" TEXT,
ALTER COLUMN "userId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "PollInvitee_fillInToken_key" ON "PollInvitee"("fillInToken");

-- One or the other, never both and never neither.
ALTER TABLE "PollInvitee" ADD CONSTRAINT "PollInvitee_user_or_fill_in" CHECK (
  ("userId" IS NOT NULL AND "fillInName" IS NULL AND "fillInToken" IS NULL)
  OR ("userId" IS NULL AND "fillInName" IS NOT NULL AND "fillInToken" IS NOT NULL)
);
