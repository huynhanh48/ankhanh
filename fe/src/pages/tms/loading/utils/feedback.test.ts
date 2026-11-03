import { afterEach, describe, expect, it, vi } from 'vitest';
import { playScanFeedback } from './feedback';

type FakeOscillator = {
  type: string;
  frequency: { value: number };
  connect: () => void;
  start: () => void;
  stop: () => void;
};

const setAudioContext = (ctor: unknown) => {
  Object.defineProperty(window, 'AudioContext', {
    value: ctor,
    configurable: true,
    writable: true,
  });
};

describe('playScanFeedback', () => {
  const originalAudioContext = window.AudioContext;

  afterEach(() => {
    setAudioContext(originalAudioContext);
  });

  it('plays a high tone for success and a low tone for failure', () => {
    const oscillators: FakeOscillator[] = [];
    const start = vi.fn();
    class FakeContext {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      resume = vi.fn();
      createOscillator = (): FakeOscillator => {
        const oscillator: FakeOscillator = {
          type: 'sine',
          frequency: { value: 0 },
          connect: vi.fn(),
          start,
          stop: vi.fn(),
        };
        oscillators.push(oscillator);
        return oscillator;
      };
      createGain = () => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      });
    }
    setAudioContext(FakeContext);

    expect(() => playScanFeedback(true)).not.toThrow();
    expect(() => playScanFeedback(false)).not.toThrow();

    expect(start).toHaveBeenCalledTimes(2);
    expect(oscillators.map((item) => item.frequency.value)).toEqual([880, 220]);
  });

  it('never throws when the Web Audio API is unavailable', () => {
    setAudioContext(undefined);
    expect(() => playScanFeedback(true)).not.toThrow();
  });
});
