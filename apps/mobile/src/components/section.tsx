import { createContext, use, type ReactNode } from 'react';
import { View } from 'react-native';
import { radius, spacing, useShadows, useTokens } from '@/theme';
import { PosterText } from './poster-text';

/**
 * Whether a `Section` draws itself as a solid card. The detail screens turn it
 * on for everything below them, so the section bodies they share with other
 * screens (notes, links, files, comments) become cards there without each one
 * being wrapped — a wrapper would leave an empty card behind a section that
 * hides itself. Off everywhere else.
 */
const SectionCardContext = createContext(false);

/** Inside a card-drawn section: a row there reaches into the card's padding. */
export function useInSectionCard(): boolean {
  return use(SectionCardContext);
}

export function SectionCards({ children }: { children: ReactNode }) {
  return <SectionCardContext.Provider value>{children}</SectionCardContext.Provider>;
}

/**
 * A labelled group on a detail screen: a small caps caption, then its content.
 * `action` sits at the caption's right edge, for the one control that belongs
 * to the whole group.
 */
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const tokens = useTokens();
  const shadows = useShadows();
  const card = use(SectionCardContext);
  return (
    <View
      style={
        card
          ? {
              gap: spacing.xs,
              padding: spacing.md,
              paddingTop: spacing.md - 2,
              backgroundColor: tokens.card,
              borderRadius: radius.lg,
              borderCurve: 'continuous',
              boxShadow: shadows.card,
            }
          : { gap: spacing.xs }
      }
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 20,
        }}
      >
        <PosterText
          variant="label"
          color={tokens.mutedForeground}
          accessibilityRole="header"
          // On a card, the caption matches the fact tiles' labels a size up.
          style={card ? { fontSize: 13, lineHeight: 17 } : undefined}
        >
          {title}
        </PosterText>
        {action}
      </View>
      {children}
    </View>
  );
}
