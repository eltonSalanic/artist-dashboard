import { mapsUrl } from './maps';
import { createEventSchema, updateEventSchema } from './dto/event.dto';

describe('mapsUrl', () => {
  const address = '1805 Geary Blvd, San Francisco, CA';
  const encoded = '1805%20Geary%20Blvd%2C%20San%20Francisco%2C%20CA';

  it('opens Apple Maps on iOS', () => {
    expect(mapsUrl(address, 'ios')).toBe(`https://maps.apple.com/?q=${encoded}`);
  });

  it('hands Android a geo: URI', () => {
    expect(mapsUrl(address, 'android')).toBe(`geo:0,0?q=${encoded}`);
  });

  it('uses Google Maps search on the web', () => {
    expect(mapsUrl(address, 'web')).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encoded}`,
    );
  });

  it('escapes characters that would break the query', () => {
    expect(mapsUrl('12 Rue & Co #4', 'ios')).toBe('https://maps.apple.com/?q=12%20Rue%20%26%20Co%20%234');
  });

  it('opens nothing without an address', () => {
    expect(mapsUrl(null, 'ios')).toBeNull();
    expect(mapsUrl(undefined, 'android')).toBeNull();
    expect(mapsUrl('   ', 'web')).toBeNull();
  });
});

describe('event address', () => {
  const base = { type: 'SHOW', title: 'Neon Harbor', startsAt: '2026-09-04T20:00:00Z' };

  it('takes a venue name and an address on create, trimmed', () => {
    const parsed = createEventSchema.parse({
      ...base,
      location: ' The Fillmore ',
      address: ' 1805 Geary Blvd ',
    });
    expect(parsed).toEqual(
      expect.objectContaining({ location: 'The Fillmore', address: '1805 Geary Blvd' }),
    );
  });

  it('leaves the address optional on create', () => {
    expect(createEventSchema.parse(base)).not.toHaveProperty('address');
  });

  it('clears the address with null on update', () => {
    expect(updateEventSchema.parse({ address: null })).toEqual({ address: null });
  });

  it('refuses an address over 500 characters', () => {
    expect(updateEventSchema.safeParse({ address: 'x'.repeat(501) }).success).toBe(false);
  });
});
