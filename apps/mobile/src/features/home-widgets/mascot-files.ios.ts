import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';
import { reportError } from '@/lib/report-error';
import { MASCOT_IMAGES } from './mascot-images';

let copied: Promise<string | null> | null = null;

/**
 * A widget can't read the app's bundle, only the shared app group folder, so
 * the mascot pictures are copied there once per launch. Resolves to the
 * folder's `file://` URL, or null if there's no app group (then widgets just
 * show no mascot).
 */
export function mascotFolder(): Promise<string | null> {
  copied ??= (async () => {
    if (!widgetsDirectory) return null;
    const dir = widgetsDirectory.replace(/\/$/, '');
    try {
      for (const [key, module] of Object.entries(MASCOT_IMAGES)) {
        const asset = await Asset.fromModule(module).downloadAsync();
        if (!asset.localUri) continue;
        const target = new File(`${dir}/${key}.png`);
        if (target.exists) target.delete();
        new File(asset.localUri).copy(target);
      }
      return dir;
    } catch (error) {
      reportError(error, { where: 'homeWidgets.mascots' });
      copied = null;
      return null;
    }
  })();
  return copied;
}
