/**
 * Unit tests for URL-parsing helpers in src/lib/supabase.ts
 *
 * `extractTokensFromUrl` is NOT exported — it is tested here via an inline
 * reimplementation that mirrors the private function exactly.  The function
 * should be exported for direct testing in a future refactor.
 */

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
