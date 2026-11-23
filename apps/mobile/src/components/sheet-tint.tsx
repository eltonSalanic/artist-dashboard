import { View } from 'react-native';
import { sheetBackground } from '@/lib/liquid-glass';

/**
 * The tint of a fit-to-contents sheet, as its own layer. Put it first inside
 * the sheet's root View, in place of a `backgroundColor` on that View.
 *
 * On iOS 26 the floating sheet stands taller than the content it fits to, so a
 * tint on the content alone stopped short and left a strip of bare, lighter
 * glass along the bottom. This layer runs past the content's bottom edge; the
 * sheet clips it to its own shape, and an absolutely placed child doesn't
 * change the height the sheet measures.
 */
export function SheetTint({ color }: { color: string }) {
  return (
    <View
      pointerEvents='none'
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: -200,
        backgroundColor: sheetBackground(color),
      }}
    />
  );
}
