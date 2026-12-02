-- A band's own categories can now be income too. Existing rows are expense
-- categories, which is what the default gives them.
ALTER TABLE "FinanceCustomCategory" ADD COLUMN "kind" "FinanceKind" NOT NULL DEFAULT 'EXPENSE';

-- A name is unique per band and kind, so "Merch" can be both.
DROP INDEX "FinanceCustomCategory_boardId_name_key";
CREATE UNIQUE INDEX "FinanceCustomCategory_boardId_kind_name_key" ON "FinanceCustomCategory"("boardId", "kind", "name");
