import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

const mocks = vi.hoisted(() => ({
  listVideoInputDevices: vi.fn(async () => []),
  decodeFromStream: vi.fn(async () => ({ stop: vi.fn() })),
}));

vi.mock('@zxing/browser', () => ({
  BrowserCodeReader: {
    listVideoInputDevices: mocks.listVideoInputDevices,
  },
  BrowserMultiFormatReader: class {
    decodeFromStream(
      _stream: MediaStream,
      _video: HTMLVideoElement,
      _callback: unknown,
    ) {
      return mocks.decodeFromStream();
    }
  },
}));

import { cameraErrorMessage, useQrScanner } from './useQrScanner';

const ScannerHarness = () => {
  const videoRef = React.useRef(document.createElement('video'));
  const scanner = useQrScanner(videoRef, () => {});
  return (
    <button type="button" onClick={() => void scanner.start()}>
      Start camera
    </button>
  );
};

describe('cameraErrorMessage', () => {
  it('explains how to enable Safari camera access after permission is denied', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toContain(
      'Cài đặt trang web → Camera → Cho phép',
    );
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toContain(
      'Cài đặt iPhone',
    );
  });

  it('provides a general recovery message for other camera errors', () => {
    expect(cameraErrorMessage(new Error('camera failed'))).toContain(
      'kiểm tra quyền camera của Safari',
    );
  });
});

describe('useQrScanner', () => {
  it('requests camera access before enumerating devices for Safari user-gesture support', async () => {
    mocks.listVideoInputDevices.mockClear();
    mocks.decodeFromStream.mockClear();
    const getUserMedia = vi
      .spyOn(navigator.mediaDevices, 'getUserMedia')
      .mockResolvedValue(new MediaStream());

    const screen = await render(<ScannerHarness />);
    await screen.getByRole('button', { name: 'Start camera' }).click();

    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(mocks.decodeFromStream).toHaveBeenCalledOnce();
    expect(mocks.listVideoInputDevices).toHaveBeenCalledOnce();

    getUserMedia.mockRestore();
  });
});
