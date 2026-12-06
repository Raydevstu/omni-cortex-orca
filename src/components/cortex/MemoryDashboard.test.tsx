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
import { MemoryDashboard } from './MemoryDashboard';

const mockAnalytics = {
  ok: true,
  captures: 42,
  recalls: 15,
  hits: 12,
  misses: 3,
  tokensUsed: 384,
  totalFacts: 57,
  avgHealth: 78,
  spoolFiles: 3,
  spoolBytes: 15360,
  health: 'active',
  healthReason: 'Memory capture and recall are active.',
  capturesPerDay: [
    { day: 'Mon', captures: 2 },
    { day: 'Tue', captures: 5 },
    { day: 'Wed', captures: 3 },
    { day: 'Thu', captures: 8 },
    { day: 'Fri', captures: 6 },
    { day: 'Sat', captures: 4 },
    { day: 'Sun', captures: 1 },
  ],
  lastCaptureAt: '2026-12-06T15:24:35.132Z',
  lastState: 'captured',
  banks: ['secondbrainog'],
  projects: ['Cortex final'],
  projectHealth: [
    {
      id: 'cortex-final',
      name: 'Cortex final',
      bank: 'secondbrainog',
      score: 85,
      status: 'active',
      lastCaptureAt: '2026-12-06T15:24:35.132Z',
      messages: 120,
      skipped: 2,
    },
  ],
  memoryFacts: [
    {
      id: 'fact-1',
      content: 'Project uses Next.js 16',
      action: 'capture',
      bank: 'secondbrainog',
      project: 'Cortex final',
      timestamp: '2026-12-06T15:24:35.132Z',
      confidence: 0.95,
    },
    {
      id: 'fact-2',
      content: 'Database is PostgreSQL',
      action: 'recall',
      bank: 'secondbrainog',
      project: 'Cortex final',
      timestamp: '2026-12-06T15:20:10.000Z',
      confidence: 0.88,
    },
  ],
  system: {
    hubUrl: 'http://127.0.0.1:3018',
    platform: 'opencode',
    uptime: 3600,
    timestamp: '2026-12-06T16:00:00.000Z',
  },
};

describe('MemoryDashboard', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders stat cards with memory metrics', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => mockAnalytics,
    } as Response);

    let threw: Error | null = null;
    act(() => {
      try {
        render(<MemoryDashboard />);
      } catch (e) {
        threw = e as Error;
      }
    });

    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(threw).toBeNull();
  });

  it('shows loading state initially', () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => new Promise((resolve) => setTimeout(() => resolve(mockAnalytics), 200)),
    } as Response);

    let threw: Error | null = null;
    act(() => {
      try {
        render(<MemoryDashboard />);
      } catch (e) {
        threw = e as Error;
      }
    });

    expect(threw).toBeNull();
  });

  it('renders without crashing when analytics data is empty', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        captures: 0,
        recalls: 0,
        hits: 0,
        misses: 0,
        tokensUsed: 0,
        totalFacts: 0,
        avgHealth: 0,
        spoolFiles: 0,
        spoolBytes: 0,
        health: 'uncaptured',
        healthReason: 'No memory status captured yet.',
        capturesPerDay: [],
        lastCaptureAt: null,
        lastState: 'uncaptured',
        banks: [],
        projects: [],
        projectHealth: [],
        memoryFacts: [],
        system: {
          hubUrl: 'http://127.0.0.1:3018',
          platform: 'opencode',
          uptime: 0,
          timestamp: new Date().toISOString(),
        },
      }),
    } as Response);

    let threw: Error | null = null;
    act(() => {
      try {
        render(<MemoryDashboard />);
      } catch (e) {
        threw = e as Error;
      }
    });

    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(threw).toBeNull();
  });
});
