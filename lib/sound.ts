/**
 * Synthesizes a gentle, modern clinic intercom chime using the Web Audio API.
 * Works offline, requires no external audio assets, and prevents network failures.
 */
export function playIntercomChime(kind: "arrival" | "call" | "alert" = "call") {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    if (kind === "arrival") {
      // Pleasant rising 2-tone chime for patient arrival (G5 -> C6)
      playTone(ctx, 783.99, now, 0.4);
      playTone(ctx, 1046.5, now + 0.15, 0.6);
    } else if (kind === "alert") {
      // Attention chime (A5 -> F5)
      playTone(ctx, 880.0, now, 0.35);
      playTone(ctx, 698.46, now + 0.18, 0.5);
    } else {
      // Standard call chime (E5 -> A5)
      playTone(ctx, 659.25, now, 0.35);
      playTone(ctx, 880.0, now + 0.16, 0.55);
    }
  } catch {
    // Audio autoplay restrictions or unsupported browser audio context
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.exponentialRampToValueAtTime(0.2, startTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration);
}
