/** Where fill-ins answer a poll. Short, because it is read in a text message. */
export const FILL_IN_ROUTE = 'a';

export function fillInPath(token: string): string {
  return `/${FILL_IN_ROUTE}/${token}`;
}
