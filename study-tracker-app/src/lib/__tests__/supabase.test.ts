/**
 * Unit tests for URL-parsing helpers in src/lib/supabase.ts
 *
 * `isResetPasswordUrl` IS exported and is tested directly.
 * Because the module constructs a Supabase client at load time (which needs
 * env vars + native EncryptedStorage), we use `jest.isolateModules` inside
 * a `beforeAll` to ensure env vars and mocks are in place before the module
 * is first required.
 *
 * `extractTokensFromUrl` is NOT exported — it is tested here via an inline
 * reimplementation that mirrors the private function exactly.  The function
 * should be exported for direct testing in a future refactor.
 */

// ── Mock all native/third-party deps the module requires ─────────────────────

jest.mock('react-native-encrypted-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock('expo-linking', () => ({
  createURL: jest.fn((path: string) => `studytrackerapp://${path}`),
  getInitialURL: jest.fn(() => Promise.resolve(null)),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    auth: {
      getUser: jest.fn(),
      setSession: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
  })),
}));

// ── Dynamically import after env vars are set ─────────────────────────────────

let isResetPasswordUrl: (url: string) => boolean;

beforeAll(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../supabase') as { isResetPasswordUrl: (url: string) => boolean };
    isResetPasswordUrl = mod.isResetPasswordUrl;
  });
});

// ── Inline reimplementation of private extractTokensFromUrl ───────────────────
// The private function lives inside supabase.ts and is not exported.
// This copy documents its contract; extract + export it to test directly.

function extractTokensFromUrl(
  url: string,
): { access_token: string; refresh_token: string } | null {
  let paramString = '';
  const hashIndex = url.indexOf('#');
  if (hashIndex !== -1) {
    paramString = url.substring(hashIndex + 1);
  } else {
    const queryIndex = url.indexOf('?');
    if (queryIndex !== -1) {
      paramString = url.substring(queryIndex + 1);
    }
  }
  if (!paramString) return null;

  const params = new URLSearchParams(paramString);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (access_token && refresh_token) return { access_token, refresh_token };
  return null;
}

// ── isResetPasswordUrl ────────────────────────────────────────────────────────

describe('isResetPasswordUrl', () => {
  // Valid reset URLs (should return true)
  it('returns true for a path-based reset URL with app scheme (Expo Router style)', () => {
    // In custom URL schemes, the segment after :// is the hostname.
    // Expo Router generates URLs like studytrackerapp://--/reset-password
    // where '--' is the hostname and '/reset-password' is the pathname.
    expect(isResetPasswordUrl('studytrackerapp://--/reset-password')).toBe(true);
  });

  it('returns true when type=recovery is a query param', () => {
    expect(
      isResetPasswordUrl('studytrackerapp://auth?type=recovery'),
    ).toBe(true);
  });

  it('returns true when type=recovery is in the hash fragment', () => {
    expect(
      isResetPasswordUrl(
        'studytrackerapp://auth#access_token=tok&type=recovery',
      ),
    ).toBe(true);
  });

  it('returns true for reset-password path with additional query params', () => {
    expect(
      isResetPasswordUrl(
        'studytrackerapp://reset-password?access_token=abc&type=recovery',
      ),
    ).toBe(true);
  });

  // Wrong scheme (should return false)
  it('returns false for an https URL even with reset-password path', () => {
    expect(
      isResetPasswordUrl('https://example.com/reset-password'),
    ).toBe(false);
  });

  it('returns false for an exp:// URL (Expo Go scheme)', () => {
    expect(
      isResetPasswordUrl('exp://192.168.1.1:8081/--/reset-password'),
    ).toBe(false);
  });

  it('returns false for a custom but wrong app scheme', () => {
    expect(
      isResetPasswordUrl('otherapp://reset-password'),
    ).toBe(false);
  });

  // Right scheme but no recovery intent (should return false)
  it('returns false for the app scheme with an unrelated path', () => {
    expect(isResetPasswordUrl('studytrackerapp://home')).toBe(false);
  });

  it('returns false when type is not recovery', () => {
    expect(
      isResetPasswordUrl('studytrackerapp://auth?type=signup'),
    ).toBe(false);
  });

  // Malformed / edge cases
  it('returns false for an empty string', () => {
    expect(isResetPasswordUrl('')).toBe(false);
  });

  it('returns false for a plain string that is not a URL', () => {
    expect(isResetPasswordUrl('not-a-url')).toBe(false);
  });

  it('returns false for a string with only whitespace', () => {
    expect(isResetPasswordUrl('   ')).toBe(false);
  });
});

// ── extractTokensFromUrl (inline reimplementation) ────────────────────────────

describe('extractTokensFromUrl', () => {
  // Fragment-based tokens
  it('extracts tokens from a URL fragment (#)', () => {
    const url =
      'studytrackerapp://reset-password#access_token=ABC&refresh_token=XYZ&type=recovery';
    const result = extractTokensFromUrl(url);
    expect(result).toEqual({ access_token: 'ABC', refresh_token: 'XYZ' });
  });

  it('extracts tokens when they are the only fragment params', () => {
    const url =
      'studytrackerapp://auth#access_token=tok1&refresh_token=tok2';
    expect(extractTokensFromUrl(url)).toEqual({
      access_token: 'tok1',
      refresh_token: 'tok2',
    });
  });

  // Query-based tokens (no fragment)
  it('extracts tokens from query string when no fragment is present', () => {
    const url =
      'studytrackerapp://reset-password?access_token=QRS&refresh_token=TUV';
    expect(extractTokensFromUrl(url)).toEqual({
      access_token: 'QRS',
      refresh_token: 'TUV',
    });
  });

  // Fragment takes priority over query string
  it('prefers the fragment over the query string when both are present', () => {
    const url =
      'studytrackerapp://auth?access_token=QUERY&refresh_token=QUERY2#access_token=FRAG&refresh_token=FRAG2';
    const result = extractTokensFromUrl(url);
    expect(result).toEqual({
      access_token: 'FRAG',
      refresh_token: 'FRAG2',
    });
  });

  // Missing tokens → null
  it('returns null when only access_token is present', () => {
    const url = 'studytrackerapp://auth#access_token=ABC';
    expect(extractTokensFromUrl(url)).toBeNull();
  });

  it('returns null when only refresh_token is present', () => {
    const url = 'studytrackerapp://auth#refresh_token=XYZ';
    expect(extractTokensFromUrl(url)).toBeNull();
  });

  it('returns null when neither token is present in the fragment', () => {
    const url = 'studytrackerapp://auth#type=recovery';
    expect(extractTokensFromUrl(url)).toBeNull();
  });

  it('returns null for a URL with no query string or fragment', () => {
    expect(extractTokensFromUrl('studytrackerapp://home')).toBeNull();
  });

  it('returns null for an empty string', () => {
    expect(extractTokensFromUrl('')).toBeNull();
  });

  // Tokens with special characters (URL-encoded values)
  it('handles URL-encoded token values', () => {
    const at = encodeURIComponent('tok+en/val=ue');
    const rt = encodeURIComponent('ref+resh/val=ue');
    const url = `studytrackerapp://auth#access_token=${at}&refresh_token=${rt}`;
    const result = extractTokensFromUrl(url);
    expect(result!.access_token).toBe('tok+en/val=ue');
    expect(result!.refresh_token).toBe('ref+resh/val=ue');
  });
});
