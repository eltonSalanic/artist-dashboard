import { maskEmail, maskToken, redactPath } from './redact.js';

describe('redact', () => {
  it('keeps only the first letter and domain of an email', () => {
    expect(maskEmail('elton@example.com')).toBe('e***@example.com');
    expect(maskEmail('not-an-email')).toBe('***');
  });

  it('keeps only the ends of a token', () => {
    expect(maskToken('ExponentPushToken[abcdefghijkl]')).toBe('Expo…jkl]');
    expect(maskToken('short')).toBe('***');
  });

  it('drops the token from a fill-in link and leaves other paths alone', () => {
    expect(redactPath('/a/s3cret/answer?x=1')).toBe('/a/***/answer?x=1');
    expect(redactPath('/a/assets/font.ttf')).toBe('/a/assets/font.ttf');
    expect(redactPath('/boards/b1/polls')).toBe('/boards/b1/polls');
  });
});
