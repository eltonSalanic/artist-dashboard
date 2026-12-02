-- CreateTable: a band's own expense categories. Entries store `custom:<name>`,
-- so this table is only the list the apps offer.
CREATE TABLE "FinanceCustomCategory" (
    "id" UUID NOT NULL,
    "boardId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceCustomCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCustomCategory_boardId_name_key" ON "FinanceCustomCategory"("boardId", "name");

-- AddForeignKey
ALTER TABLE "FinanceCustomCategory" ADD CONSTRAINT "FinanceCustomCategory_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The API is the only reader (see 20261102200000_lock_down_data_api).
ALTER TABLE "FinanceCustomCategory" ENABLE ROW LEVEL SECURITY;
