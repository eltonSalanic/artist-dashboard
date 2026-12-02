import { useState } from 'react';
import { View } from 'react-native';
import {
  BAND_ACCOUNT,
  FINANCE_SORTS,
  categoryKind,
  categoryOptions,
  parseMoneyToCents,
  type FinanceMemberRef,
  type FinanceSort,
  type FinanceViewFilters,
  type OwnCategory,
} from '@artist/shared';
import { ChoiceChips } from '@/components/choice-chips';
import { PickOne } from '@/components/pick-one';
import { TextField } from '@/components/text-field';
import { spacing } from '@/theme';

/** Cents as the text an amount box shows: `1250` → "12.50". */
const toText = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2));

/**
 * Narrowing a ledger list: type, who paid, category, owed or paid back, an
 * amount range and the sort. Search lives above the list, not in here, so it's
 * always one tap away. Reset is the filter sheet's, in its header.
 *
 * `members` off hides "Who paid" (a member's own list is all theirs),
 * `kinds` off hides the type (a member's list is all expenses), and `payback`
 * off hides "Paid back" (a member's page has its own switch for it).
 */
export function FinanceFilters({
  filters,
  onChange,
  members,
  kinds = true,
  payback = true,
  customCategories = [],
}: {
  filters: FinanceViewFilters;
  onChange: (next: FinanceViewFilters) => void;
  members?: FinanceMemberRef[];
  kinds?: boolean;
  payback?: boolean;
  /** The band's own categories, each offered after its kind's built-in ones. */
  customCategories?: OwnCategory[];
}) {
  // Typed amounts stay as typed; the filter only takes them once they parse.
  const [min, setMin] = useState(toText(filters.minCents));
  const [max, setMax] = useState(toText(filters.maxCents));
  const set = (patch: Partial<FinanceViewFilters>) => onChange({ ...filters, ...patch });
  const amount = (text: string) => (text.trim() === '' ? null : parseMoneyToCents(text));
  const categories = categoryOptions(
    filters.kind === 'INCOME' || filters.kind === 'EXPENSE' ? filters.kind : 'all',
    customCategories,
  );

  return (
    <View style={{ gap: spacing.lg, paddingVertical: spacing.sm }}>
      {kinds && (
        <ChoiceChips<string>
          label="Type"
          value={filters.kind}
          onChange={(kind) =>
            set({
              kind,
              // A category from the other side would match nothing.
              category:
                filters.category !== 'all' &&
                (kind === 'all' || categoryKind(filters.category) === kind)
                  ? filters.category
                  : 'all',
            })
          }
          choices={[
            { value: 'all', label: 'Everything' },
            { value: 'EXPENSE', label: 'Expenses' },
            { value: 'INCOME', label: 'Income' },
          ]}
        />
      )}
      {members && (
        <ChoiceChips<string>
          multiple
          label="Who paid"
          hint="Pick one or more. None picked shows everyone."
          value={filters.members}
          onChange={(picked) => set({ members: picked })}
          choices={[
            { value: BAND_ACCOUNT, label: 'Band account' },
            ...members.map((m) => ({ value: m.id, label: m.displayName })),
          ]}
        />
      )}
      <PickOne
        label="Category"
        noneLabel="All categories"
        value={filters.category === 'all' ? null : filters.category}
        options={categories.map((c) => ({ value: c.key, label: c.label }))}
        onChange={(value) => set({ category: value ?? 'all' })}
      />
      {payback && filters.kind !== 'INCOME' && (
        <ChoiceChips<FinanceViewFilters['payback']>
          label="Paid back"
          hint="Only expenses a member paid out of pocket."
          value={filters.payback}
          onChange={(payback) => set({ payback })}
          choices={[
            { value: 'all', label: 'Any' },
            { value: 'owed', label: 'Owed back' },
            { value: 'paid', label: 'Paid back' },
          ]}
        />
      )}
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Min amount"
            value={min}
            onChangeText={(text) => {
              setMin(text);
              const cents = amount(text);
              if (cents !== null || text.trim() === '') set({ minCents: cents });
            }}
            keyboardType="decimal-pad"
            placeholder="0.00"
            error={min.trim() !== '' && amount(min) === null ? 'Like 12.50' : null}
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label="Max amount"
            value={max}
            onChangeText={(text) => {
              setMax(text);
              const cents = amount(text);
              if (cents !== null || text.trim() === '') set({ maxCents: cents });
            }}
            keyboardType="decimal-pad"
            placeholder="Any"
            error={max.trim() !== '' && amount(max) === null ? 'Like 12.50' : null}
          />
        </View>
      </View>
      <ChoiceChips<FinanceSort>
        label="Sort"
        value={filters.sort}
        onChange={(sort) => set({ sort })}
        choices={FINANCE_SORTS.map((s) => ({ value: s.value, label: s.label }))}
      />
    </View>
  );
}
