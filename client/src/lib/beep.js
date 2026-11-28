// Sprint 42: the alert sound for the bell, with no audio file and no
// dependency. A browser only lets audio start after a real tap, so the
// sound is OFF until the admin turns it on - that click is also the
// gesture that unlocks the audio context for the rest of the session.
//
// Sound is a nicety, never a requirement: every call here is wrapped so a
// blocked or missing AudioContext can only mean silence, never an error.

const STORAGE_KEY = 'freddo-notif-sound';

let context = null;

export function soundEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundEnabled(on) {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // private mode: the sound just will not persist
  }
}

// Called from the enabling click: creates/resumes the context while the
// browser still considers us inside a user gesture.
export function unlockSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!context) context = new Ctx();
    if (context.state === 'suspended') context.resume().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

// Two short tones - a café counter "ding" rather than a phone ringtone.
export function playAlert() {
  if (!soundEnabled()) return;
  try {
    if (!unlockSound() || !context) return;
    const now = context.currentTime;
    [880, 1320].forEach((freq, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = freq;
      const start = now + index * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.16);
    });
  } catch {
    // audio blocked: the badge and the title still did their job
  }
}
