// A quiet, slowly shifting electric-piano loop. No audio is created until play.
let context, master, bus, timer, beat, next
const chords = [
  [50, 57, 61, 64, 69],
  [45, 52, 59, 61, 68],
  [47, 54, 57, 62, 66],
  [43, 50, 57, 59, 66],
]
function note(midi, time, gain) {
  const voice = context.createOscillator()
  const envelope = context.createGain()
  voice.frequency.value = 440 * 2 ** ((midi - 69) / 12)
  envelope.gain.setValueAtTime(0, time)
  envelope.gain.linearRampToValueAtTime(gain, time + 0.035)
  envelope.gain.exponentialRampToValueAtTime(0.00001, time + 3.8)
  voice.connect(envelope).connect(master)
  voice.start(time)
  voice.stop(time + 4)
}
function schedule() {
  while (next < context.currentTime + 0.6) {
    const bar = Math.floor(beat / 8)
    const chord = chords[bar % 4]
    if (beat % 8 === 0) chord.forEach((m, i) => note(m, next + i * 0.053, 0.064))
    if (beat % 8 === 3 || beat % 8 === 6) note(chord[((bar + beat) % 4) + 1] + 12, next, 0.024)
    next += 0.46
    beat++
  }
}
export async function play(enabled) {
  if (!context) {
    context = new AudioContext()
    bus = context.createGain()
    bus.connect(context.destination)
    bus.gain.value = 0.65
  }
  clearInterval(timer)
  if (enabled) {
    await context.resume()
    master = context.createGain()
    master.connect(bus)
    next = context.currentTime + 0.06
    beat = 0
    schedule()
    timer = setInterval(schedule, 250)
  } else {
    const old = master
    if (!old) return
    old.gain.setTargetAtTime(0, context.currentTime, 0.09)
    setTimeout(() => old.disconnect(), 500)
  }
}
