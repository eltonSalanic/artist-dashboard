import { Platform, Share } from 'react-native';
import { fillInMessage, type FillInLinkDto, type PollDto } from '@artist/shared';
import { env } from '@/lib/env';

/**
 * Opens the share sheet with a fill-in's link, to send from the admin's own
 * Messages. On iOS the link goes in as its own item, which is what makes
 * Messages draw the big preview; Android's sheet only takes text.
 */
export async function shareFillInLink(
  link: FillInLinkDto,
  poll: PollDto,
  bandName: string,
): Promise<void> {
  const url = `${env.apiUrl}${link.path}`;
  const message = fillInMessage(poll, bandName);
  await Share.share(
    Platform.OS === 'ios' ? { message, url } : { message: `${message} ${url}` },
  );
}
