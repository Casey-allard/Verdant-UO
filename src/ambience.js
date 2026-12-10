import { chimeRatios } from './engine.js';
// A small original ambient score. Audio starts only after pressing the sound control.
let context,
  volume,
  clock,
  index = 0;
const chimeLevels = [0.16, 0.035, 0.012];
const melody = [
  196, 246.94, 293.66, 0, 220, 261.63, 329.63, 0, 174.61, 220, 261.63, 0, 164.81, 196, 246.94, 0,
];
function chime() {
  if (!context) return;
  const hz = melody[index++ % melody.length];
  if (!hz) return;
  const t = context.currentTime;
  for (const [mode, ratio] of chimeRatios.entries()) {
    const level = chimeLevels[mode];
    const oscillator = context.createOscillator(),
      envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = hz * ratio;
    envelope.gain.setValueAtTime(0.001, t);
    envelope.gain.exponentialRampToValueAtTime(level, t + 0.045);
    envelope.gain.exponentialRampToValueAtTime(0.001, t + 2.3);
    oscillator.connect(envelope).connect(volume);
    oscillator.start(t);
    oscillator.stop(t + 2.32);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }
}
export async function toggleAmbience() {
  if (clock) {
    clearInterval(clock);
    clock = null;
    volume.gain.setTargetAtTime(0, context.currentTime, 0.2);
    return false;
  }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error('Audio is unavailable in this browser.');
  if (!context) {
    context = new Audio();
    volume = context.createGain();
    volume.connect(context.destination);
  }
  await context.resume();
  volume.gain.setValueAtTime(0.32, context.currentTime);
  chime();
  clock = setInterval(chime, 1150);
  return true;
}
