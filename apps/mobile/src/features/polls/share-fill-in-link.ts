import { Share } from 'react-native';
import { fillInMessage, type FillInLinkDto, type PollDto } from '@artist/shared';
import { env } from '@/lib/env';

/**
 * Opens the share sheet with a fill-in's link, to send from the admin's own
 * Messages. The text and link go as one string ending in the link, because as
 * separate items the sheet's Copy kept only the text.
 */
export async function shareFillInLink(
  link: FillInLinkDto,
  poll: PollDto,
  bandName: string,
): Promise<void> {
  await Share.share({ message: `${fillInMessage(poll, bandName)} ${env.apiUrl}${link.path}` });
}
