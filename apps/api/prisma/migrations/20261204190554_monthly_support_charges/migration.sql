-- CreateTable
CREATE TABLE "MonthlySupportCharge" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" TEXT NOT NULL,
    "storeTransactionId" TEXT NOT NULL,
    "store" "SubscriptionStore" NOT NULL,
    "chargedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MonthlySupportCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MonthlySupportCharge_storeTransactionId_key" ON "MonthlySupportCharge"("storeTransactionId");

-- CreateIndex
CREATE INDEX "MonthlySupportCharge_userId_idx" ON "MonthlySupportCharge"("userId");

-- AddForeignKey
ALTER TABLE "MonthlySupportCharge" ADD CONSTRAINT "MonthlySupportCharge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the API reads this table (see 20261102200000_lock_down_data_api).
ALTER TABLE "MonthlySupportCharge" ENABLE ROW LEVEL SECURITY;
