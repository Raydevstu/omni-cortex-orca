import { describe, it, expect, vi, beforeEach, afterEach } from 'bun:test';
import { JSDOM } from 'jsdom';

/* ------------------------------------------------------------------ */
/* jsdom DOM setup (required by React + @testing-library/react)       */
/* ------------------------------------------------------------------ */
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'http://localhost',
});
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
globalThis.navigator = dom.window.navigator as unknown as Navigator;
globalThis.HTMLElement = dom.window.HTMLElement as unknown as typeof HTMLElement;
globalThis.Element = dom.window.Element as unknown as typeof Element;
globalThis.Event = dom.window.Event as unknown as typeof Event;

const fetchMock = vi.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

import { render, act } from '@testing-library/react';
import { MemoryStatusIndicator } from './MemoryStatusIndicator';

const mockStatusActive = {
  ok: true,
  platform: 'opencode',
  health: 'active',
  healthReason: 'Memory capture and recall are active.',
  lastState: 'captured',
  lastCaptureAt: new Date().toISOString(),
  minutesSinceLastCapture: 5,
  lastMessages: 42,
  lastSkipped: 0,
  retrievedAt: '2026-12-06T19:30:00.000Z',
  factCount: 7,
  spoolFiles: 3,
  spoolBytes: 10240,
  recentLogs: ['capture ok', 'recall ok'],
  hubUrl: 'http://127.0.0.1:3018',
  timestamp: new Date().toISOString(),
};

const mockStatusUncaptured = {
  ...mockStatusActive,
  health: 'uncaptured',
  healthReason: 'No memory status captured yet.',
  lastState: 'uncaptured',
  lastCaptureAt: null,
  minutesSinceLastCapture: null,
  lastMessages: 0,
  lastSkipped: 0,
  retrievedAt: null,
  factCount: 0,
};

describe('MemoryStatusIndicator', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders without crashing when health is an unknown value (uncaptured)', async () => {
    // The API can return health values not in HEALTH_CONFIG (e.g. 'uncaptured',
    // 'captured_offline', 'skipped_no_scope'). The component must defensively
    // fall back to the 'unknown' config instead of throwing.
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => mockStatusUncaptured,
    } as Response);

    let threw: Error | null = null;
    act(() => {
      try {
        render(<MemoryStatusIndicator />);
      } catch (e) {
        threw = e as Error;
      }
    });

    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(threw).toBeNull();
  });

  it('renders the active pill with health badge', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => mockStatusActive,
    } as Response);

    let threw: Error | null = null;
    act(() => {
      try {
        render(<MemoryStatusIndicator />);
      } catch (e) {
        threw = e as Error;
      }
    });

    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(threw).toBeNull();
  });
});
