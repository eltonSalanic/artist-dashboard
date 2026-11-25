/**
 * Where a venue's address opens. Only the address goes in: a venue's name
 * ("The Echo", "Mom's garage") searches badly on its own and can send a maps
 * app to the wrong city, while a street address is what geocoders resolve.
 * Returns null for a blank address, so nothing opens Maps without one.
 *
 * - `ios`: Apple Maps' universal link, which iOS hands to the Maps app.
 * - `android`: a `geo:` URI, which the system offers to the maps app.
 * - `web`: Google Maps' cross-platform search URL.
 */
export function mapsUrl(
  address: string | null | undefined,
  platform: 'ios' | 'android' | 'web',
): string | null {
  const trimmed = address?.trim();
  if (!trimmed) return null;
  const query = encodeURIComponent(trimmed);
  switch (platform) {
    case 'ios':
      return `https://maps.apple.com/?q=${query}`;
    case 'android':
      return `geo:0,0?q=${query}`;
    case 'web':
      return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }
}
