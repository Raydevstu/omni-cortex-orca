import { describe, it, expect, vi, beforeEach, afterEach } from 'bun:test';

const jsonMock = vi.fn((_body: any, _init?: any) => ({
  body: _body,
  init: _init,
  status: _init?.status ?? 200,
}));

vi.mock('next/server', () => ({
  NextRequest: class {},
  NextResponse: { json: jsonMock },
}));

vi.mock('@/lib/auth', () => ({
  apiGuard: vi.fn(),
  getAuthState: vi.fn(),
}));

import { POST } from './route';
import { apiGuard } from '@/lib/auth';

const fetchMock = vi.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

describe('POST /api/memory/status (recall)', () => {
  beforeEach(() => {
    (apiGuard as any).mockResolvedValue({
      ok: true,
      user: null,
      mode: 'open',
      viaAgent: false,
    });
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { facts: [{ content: 'test fact' }] } }),
    } as Response);
    jsonMock.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns retrievedAt, factCount, tokensUsed in recall response', async () => {
    // Single body parse — a real Request body stream can only be consumed once.
    const body = JSON.stringify({ action: 'recall', query: 'test query' });
    const req = new Request('http://localhost/api/memory/status', {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', host: 'localhost' },
    }) as unknown as Request;

    await POST(req as any);

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          retrievedAt: expect.any(String),
          factCount: expect.any(Number),
          tokensUsed: expect.any(Number),
        }),
      }),
      expect.anything()
    );
  });
});
