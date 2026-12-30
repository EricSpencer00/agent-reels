// Everything you hear except the voice, synthesized.
let ac, out, music, noise, timer, mine = 0

function open() {
  if (ac) return ac.resume()
  ac = new AudioContext()
  out = ac.createDynamicsCompressor()
  out.connect(ac.destination)
  music = ac.createGain()
  music.connect(out)
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
}
function env(to, at, peak, len) {
  const g = ac.createGain()
  g.gain.setValueAtTime(peak, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  g.connect(to)
  return g
}
function tone(to, at, type, from, till, peak, len) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(till, at + len)
  o.connect(env(to, at, peak, len))
  o.start(at)
  o.stop(at + len)
}
function hiss(to, at, kind, from, till, peak, len) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter()
  s.buffer = noise
  f.type = kind
  f.frequency.setValueAtTime(from, at)
  f.frequency.exponentialRampToValueAtTime(till, at + len)
  s.connect(f).connect(env(to, at, peak, len))
  s.start(at, Math.random() * 0.5)
  s.stop(at + len)
}

const SCALE = [0, 3, 5, 7, 10, 12]
function step(n, at, seed) {
  const beat = n % 16, bar = Math.floor(n / 16) % 4
  const note = 220 * 2 ** ((SCALE[(seed >>> ((n * 3) % 13)) % 6] + [0, 0, -4, -2][bar]) / 12)
  if ([0, 3, 6, 10].includes(beat)) tone(music, at, 'sine', 150, 42, 0.9, 0.28)
  if (beat === 4 || beat === 12) hiss(music, at, 'highpass', 1500, 900, 0.45, 0.16)
  if (beat % 2 === 0) hiss(music, at, 'highpass', 8000, 7000, 0.12, 0.04)
  if ([0, 3, 6, 8, 11, 14].includes(beat)) {
    tone(music, at, 'square', note * 2, note * 2, 0.09, 0.2)
    tone(music, at, 'square', note * 2.96, note * 2.96, 0.05, 0.12)
  }
}

export function beat(seed) {
  open()
  hush()
  const id = ++mine, len = 60 / 140 / 4
  let n = 0, at = ac.currentTime + 0.05
  music.gain.cancelScheduledValues(0)
  music.gain.value = 0.4
  timer = setInterval(() => {
    if (id !== mine) return
    if (at < ac.currentTime) at = ac.currentTime + 0.02
    while (at < ac.currentTime + 0.15) { step(n++, at, seed); at += len }
  }, 40)
}
export function hush() {
  clearInterval(timer)
  mine++
  music?.gain.setTargetAtTime(0, ac.currentTime, 0.03)
}
export const duck = on => music?.gain.setTargetAtTime(on ? 0.2 : 0.4, ac.currentTime, 0.08)
export const sfx = {
  boom: () => { tone(out, ac.currentTime, 'sine', 110, 28, 1, 1.1); hiss(out, ac.currentTime, 'lowpass', 900, 80, 0.5, 0.35) },
  whoosh: () => hiss(out, ac.currentTime, 'bandpass', 400, 5000, 0.5, 0.28),
  key: () => hiss(out, ac.currentTime, 'bandpass', 2600, 1800, 0.35, 0.03),
  ding: () => { tone(out, ac.currentTime, 'sine', 1320, 1320, 0.25, 0.5); tone(out, ac.currentTime + 0.09, 'sine', 1760, 1760, 0.25, 0.6) }
}
