/**
 * Existing frontend tests (shipped with the workspace).
 *
 * They mock `fetch` and drive the app through the DOM only (data-testid contract in TASK.md).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import App from './App';

function task(id: number) {
  return {
    id,
    title: `任务 #${id}`,
    description: `第 ${id} 号任务`,
    status: 'todo',
    project: 'alpha',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

function pageFromUrl(url: string): number {
  return Number(new URL(url, 'http://localhost').searchParams.get('page') ?? '1');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('renders the first page of tasks from the API', async () => {
    const fetchMock = vi.fn((url: string) => {
      const page = pageFromUrl(url);
      return Promise.resolve(
        jsonResponse({ items: [task(70 - page)], total: 60, page, pageSize: 10 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('任务 #69')).toBeTruthy();
    expect(screen.getByTestId('page-info').textContent).toBe('第 1 / 6 页');
    expect(screen.getByTestId('total-count').textContent).toBe('共 60 条');
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/tasks');
  });

  it('requests the next page when the next button is clicked', async () => {
    const fetchMock = vi.fn((url: string) => {
      const page = pageFromUrl(url);
      return Promise.resolve(
        jsonResponse({ items: [task(70 - page)], total: 60, page, pageSize: 10 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    expect(await screen.findByText('任务 #69')).toBeTruthy();

    fireEvent.click(screen.getByTestId('next-page'));

    await waitFor(() => expect(screen.getByTestId('page-info').textContent).toBe('第 2 / 6 页'));
    expect(await screen.findByText('任务 #68')).toBeTruthy();
    expect(String(fetchMock.mock.calls[1][0])).toContain('page=2');
  });
});
