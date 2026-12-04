-- AlterTable
ALTER TABLE "User" ADD COLUMN     "supportIntroSeenAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "UserSubscription" ALTER COLUMN "entitlement" SET DEFAULT 'supporter';

-- CreateTable
CREATE TABLE "Supporter" (
    "userId" UUID NOT NULL,
    "supporterUntil" TIMESTAMP(3),
    "showOnThanks" BOOLEAN NOT NULL DEFAULT false,
    "thanksName" TEXT,
    "projectName" TEXT,
    "firstSupportedAt" TIMESTAMP(3),
    "lastSupportedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supporter_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "SupportTip" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" TEXT NOT NULL,
    "storeTransactionId" TEXT NOT NULL,
    "store" "SubscriptionStore" NOT NULL,
    "purchasedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportTip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Supporter_showOnThanks_idx" ON "Supporter"("showOnThanks");

-- CreateIndex
CREATE UNIQUE INDEX "SupportTip_storeTransactionId_key" ON "SupportTip"("storeTransactionId");

-- CreateIndex
CREATE INDEX "SupportTip_userId_idx" ON "SupportTip"("userId");

-- AddForeignKey
ALTER TABLE "Supporter" ADD CONSTRAINT "Supporter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTip" ADD CONSTRAINT "SupportTip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The API is the only reader (see 20261102200000_lock_down_data_api).
ALTER TABLE "Supporter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SupportTip" ENABLE ROW LEVEL SECURITY;
