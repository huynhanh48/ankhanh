import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDocument } from './download';

const fakeTab = () => ({ location: { href: '' }, close: vi.fn() });

describe('openDocument', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens the tab before loading and navigates it to the blob URL', async () => {
    const tab = fakeTab();
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as never);
    const load = vi.fn().mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));

    await expect(openDocument(load, { filename: 'tem.pdf', onError: vi.fn() })).resolves.toBe(true);

    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.location.href.startsWith('blob:')).toBe(true);
  });

  it('closes the tab and reports the error when the document fails', async () => {
    const tab = fakeTab();
    vi.spyOn(window, 'open').mockReturnValue(tab as never);
    const onError = vi.fn();

    await expect(
      openDocument(() => Promise.reject(new Error('boom')), { filename: 'tem.pdf', onError }),
    ).resolves.toBe(false);

    expect(tab.close).toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });

  it('falls back to a download when the popup is blocked', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    const click = vi.fn();
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const element = originalCreate(tag);
      if (tag === 'a') element.click = click;
      return element;
    });

    await expect(
      openDocument(() => Promise.resolve(new Blob(['%PDF'])), { filename: 'tem.pdf', onError: vi.fn() }),
    ).resolves.toBe(true);

    expect(click).toHaveBeenCalled();
  });
});
