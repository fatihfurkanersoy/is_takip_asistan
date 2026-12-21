/** İki notalık yumuşak uyarı. Ses dosyası gerekmez. */
export function chime() {
  const audio = new AudioContext(), start = audio.currentTime + 0.05;
  [659.25, 880].forEach((pitch, i) => {
    const tone = audio.createOscillator(), level = audio.createGain(), at = start + i * 0.17;
    tone.frequency.value = pitch;
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.16, at + 0.02);
    level.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    tone.connect(level).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 1.2);
  });
  setTimeout(() => void audio.close(), 2000);
}
