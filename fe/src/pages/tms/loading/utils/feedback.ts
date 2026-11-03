let audioContext: AudioContext | undefined;

/**
 * Short beep for scan feedback. Uses the Web Audio API so no audio asset is needed and
 * the tone stays audible on mobile without autoplay permissions for media files.
 */
export const playScanFeedback = (success: boolean): void => {
  if (typeof window === 'undefined') return;
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextCtor) return;
  try {
    audioContext = audioContext ?? new AudioContextCtor();
    const context = audioContext;
    if (context.state === 'suspended') void context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = success ? 880 : 220;
    gain.gain.setValueAtTime(0.15, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.2);
  } catch {
    // Audio feedback is best-effort: a blocked audio context must never block scanning.
  }
};
