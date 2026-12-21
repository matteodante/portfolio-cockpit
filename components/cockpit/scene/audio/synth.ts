// All frequencies in Hz, envelopes in seconds. Each game owns one graph.
export function createSynth(ctx: BaseAudioContext) {
  const master = ctx.createGain()
  master.gain.value = 0
  // Shared bus, including panel cues. Leave headroom after the compressor's
  // automatic makeup gain, even when a flyby and a crash coincide.
  master.gain.setTargetAtTime(0.29, ctx.currentTime, 0.055)
  const rumble = ctx.createBiquadFilter()
  rumble.type = 'highpass'
  rumble.frequency.value = 38
  rumble.Q.value = -3
  const soften = ctx.createBiquadFilter()
  soften.type = 'highshelf'
  soften.frequency.value = 2250
  soften.gain.value = -4.5
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -21
  limiter.knee.value = 10
  limiter.ratio.value = 6
  limiter.attack.value = 0.004
  limiter.release.value = 0.23
  rumble
    .connect(soften)
    .connect(limiter)
    .connect(master)
    .connect(ctx.destination)

  const world = ctx.createGain()
  const helmet = ctx.createBiquadFilter()
  helmet.type = 'lowpass'
  helmet.frequency.value = 8500
  helmet.Q.value = -3
  world.connect(helmet).connect(rumble)

  // A diffuse stereo tail for the score and resonant metal. Keep dry
  // transients and propulsion out of it so the controls feel immediate.
  const room = ctx.createConvolver()
  const impulse = ctx.createBuffer(
    2,
    Math.floor(ctx.sampleRate * 1.8),
    ctx.sampleRate
  )
  for (let ear = 0; ear < 2; ear++) {
    const data = impulse.getChannelData(ear)
    for (let i = Math.floor(ctx.sampleRate * 0.024); i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
  }
  room.buffer = impulse
  const wet = ctx.createGain()
  wet.gain.value = 0.2
  room.connect(wet).connect(world)

  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function voice(
    kind: 'sine' | 'triangle' | 'noise',
    hz: number,
    pan = 0,
    ui = false
  ) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    gain.connect(stereo).connect(ui ? rumble : world)
    if (kind === 'noise') {
      const source = ctx.createBufferSource()
      source.buffer = noise
      source.loop = true
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = 0.85
      band.frequency.value = hz
      source.connect(band).connect(gain)
      return { source, stereo, level: gain.gain, pitch: band.frequency }
    }
    const source = ctx.createOscillator()
    source.type = kind
    source.frequency.value = hz
    source.connect(gain)
    return { source, stereo, level: gain.gain, pitch: source.frequency }
  }

  function startVoice(
    source: OscillatorNode | AudioBufferSourceNode,
    when: number
  ) {
    if ('buffer' in source) source.start(when, Math.random() * noise.duration)
    else source.start(when)
  }

  function loop(kind: 'sine' | 'triangle' | 'noise', hz: number, pan = 0) {
    const v = voice(kind, hz, pan)
    startVoice(v.source, ctx.currentTime)
    let level = 0
    let pitch = hz
    let position = pan
    return (gain: number, frequency: number, smooth = 0.08, side = pan) => {
      if (!(gain || level)) return
      const now = ctx.currentTime
      if (level !== gain) v.level.setTargetAtTime(gain, now, smooth)
      if (pitch !== frequency) v.pitch.setTargetAtTime(frequency, now, smooth)
      if (position !== side) v.stereo.pan.setTargetAtTime(side, now, smooth)
      level = gain
      pitch = frequency
      position = side
    }
  }

  type Envelope = {
    to?: number
    delay?: number
    attack?: number
    pan?: number
    room?: boolean
    ui?: boolean
    kind?: 'sine' | 'triangle' | 'noise'
  }
  function play(
    hz: number,
    peak: number,
    duration: number,
    options: Envelope = {}
  ) {
    const { kind = 'sine', attack = 0.014, delay = 0, to = hz } = options
    const v = voice(kind, hz, options.pan, options.ui)
    if (options.room) v.stereo.connect(room)
    const start = ctx.currentTime + delay
    const end = start + duration
    v.pitch.setValueAtTime(hz, start)
    if (hz !== to) v.pitch.exponentialRampToValueAtTime(to, end)
    v.level.setValueAtTime(0, start)
    v.level.linearRampToValueAtTime(peak, start + attack)
    v.level.exponentialRampToValueAtTime(0.0001, end)
    startVoice(v.source, start)
    v.source.stop(end + 0.01)
  }

  return {
    play,
    loop,
    filter: helmet.frequency,
    world: world.gain,
    silence() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
    },
  }
}
