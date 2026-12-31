/* Dungeon Foley. All sources are synthesized once per variation, then replayed
   from memory. Nothing is scheduled on the music clock or fetched over HTTP. */
(() => {
  'use strict';
  const rate = 32000;
  const random = (a, b) => a + Math.random() * (b - a);
  const samples = seconds => Math.round(rate * seconds);

  // Damped, inharmonic modes of different objects.
  const steel = [1, 1.49, 2.44, 3.18, 4.93, 5.34, 6.87, 8.22];
  const bronze = [1, 1.997, 2.412, 3.08, 4.05, 5.34, 6.57, 8.5, 11.15, 15.72];
  const wood = [1, 1.58, 2.73, 4.12, 6.22];
  const lengths = {
    sword: .34, heavy: .44, hit: .31, hurt: .49, block: .49, parry: .97,
    dash: .4, step: .22, bow: .31, arrow: .25, potion: .82, death: .69,
    bell: 2.4, click: .12, level: 1.27, gate: 1.55, win: 2.55, lose: 1.87
  };

  function synthesize(context, name) {
    const buffer = context.createBuffer(1, samples(lengths[name]), rate);
    const out = buffer.getChannelData(0);

    function ring(time, hz, duration, level, modes = steel) {
      modes.forEach((mode, index) => {
        const frequency = hz * mode * random(.997, 1.003);
        if (frequency > 13000) return;
        const w = frequency * 2 * Math.PI / rate;
        const span = samples(duration / (1 + index * .15));
        const decay = Math.exp(-6 / span);
        const a = 2 * decay * Math.cos(w), b = decay * decay;
        let x = Math.sin(w) * level / (1 + index * .41), y = 0;
        const end = Math.min(out.length, samples(time) + span);
        for (let i = samples(time); i < end; i++) {
          out[i] += x;
          const next = a * x - b * y;
          y = x;
          x = next;
        }
      });
    }

    // An impulse gliding to its final frequency. For impacts, string releases
    // and liquid bubbles, with a short onset to avoid discontinuities.
    function glide(time, duration, from, to, level) {
      const first = samples(time), n = Math.min(samples(duration), out.length - first);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const e = 1 - i / n;
        phase += (to + (from - to) * e ** 5) * 2 * Math.PI / rate;
        out[first + i] += Math.sin(phase) * level * Math.min(1, i / 22) * e * e * e;
      }
    }

    // Noise through a swept state-variable bandpass. The low end of the band
    // supplies the weight of the swing while a faster, narrow band adds air.
    function noise(time, rise, duration, from, to, damping, level) {
      const first = samples(time), n = Math.min(samples(duration), out.length - first);
      const apex = Math.max(1, samples(rise));
      let low = 0, band = 0, f = 2 * Math.sin(Math.PI * from / rate);
      const df = (2 * Math.sin(Math.PI * to / rate) - f) / n;
      for (let i = 0; i < n; i++) {
        low += f * band;
        band += f * (Math.random() * 2 - 1 - low - damping * band);
        const e = i < apex ? i / apex : (n - i) / (n - apex);
        out[first + i] += band * Math.sqrt(4 * damping / f) * e * e * level;
        f += df;
      }
    }

    function thump(time, strength) {
      glide(time, .21, 182, 49, strength * .95);
      noise(time, .005, .145, 260, 68, .84, strength * .6);
      noise(time, .001, .06, 1840, 620, .65, strength * .26);
    }

    function chain(time, count, spacing, level) {
      for (let i = 0; i < count; i++) {
        const t = time + spacing * (i + Math.random() * .55);
        ring(t, random(1150, 2260), .1, random(.2, 1) * level);
        noise(t, .001, .018, 4820, 2460, .66, level * .41);
      }
    }

    function shatter(time, count, length, level) {
      for (let j = 0; j < count; j++) {
        const t = Math.random();
        noise(time + t * length, .0006, random(.009, .036),
          random(800, 4620), 348, random(.2, .75), (1 - t) * level);
      }
    }

    switch (name) {
      case 'sword':
      case 'heavy': {
        const heavy = name === 'heavy', p = heavy ? .68 : 1, t = heavy ? .125 : .074;
        noise(0, t, t + .198, 312 * p, 67, .93, heavy ? .47 : .28);
        noise(.006, t, t + .153, 1700 * p, 270, .55, .19);
        noise(.018, t, t + .095, 4600, 1360, .62, .093);
        ring(t + .014, 815 * p, .26, .069);
        if (heavy) glide(.108, .29, 122, 33, .45);
        break;
      }
      case 'hit':
      case 'hurt':
        thump(0, name === 'hit' ? .86 : 1.21);
        shatter(.003, 18, .122, .196);
        noise(.023, .013, .186, 680, 151, .69, .224);
        for (let i = 0; i < 10; i++) {
          const f = random(205, 675);
          glide(.008 + .009 * i, .044, f, f * 1.24, random(.045, .12));
        }
        chain(.042, 6, .015, .099);
        if (name === 'hurt') {
          noise(.049, .029, .4, 787, 114, .46, .127);
          glide(.05, .4, 84, 36, .58);
        } else {
          ring(.004, 648, .245, .216);
          ring(.026, 1081, .271, .091);
        }
        break;
      case 'block':
        thump(0, .77);
        noise(0, .002, .108, 2740, 830, .68, .41);
        ring(.001, 312, .47, .41);
        ring(.006, 873, .31, .23);
        chain(.043, 6, .015, .116);
        break;
      case 'parry':
        thump(0, .71);
        noise(0, .003, .149, 4630, 1400, .61, .38);
        ring(0, 545, .66, .32);
        ring(.005, 1234, .94, .29);
        ring(.008, 1241, .84, .14);
        noise(.051, .059, .46, 1470, 4870, .54, .061);
        break;
      case 'dash':
        shatter(0, 9, .133, .18);
        noise(0, .039, .331, 163, 72, .87, .31);
        noise(.005, .044, .274, 2280, 410, .84, .148);
        noise(.11, .049, .272, 740, 200, .77, .12);
        chain(.173, 4, .018, .049);
        break;
      case 'step':
        // A padded heel, then a softer brush of the sole on dusty stone.
        noise(0, .012, .119, random(165,216), 83, .98, .122);
        noise(.008, .012, .082, 485, 205, .96, .067);
        noise(random(.022,.046), .018, .126, 980, 446, .8, .031);
        noise(.017, .009, .061, 1840, 890, .93, .014);
        break;
      case 'bow':
        noise(0, .002, .061, 3440, 660, .69, .216);
        ring(.001, 262, .106, .142, wood);
        glide(.003, .183, 197, 152, .193);
        glide(.003, .171, 435, 306, .092);
        ring(.009, 794, .104, .129, wood);
        noise(.012, .032, .291, 1850, 640, .4, .101);
        shatter(.004, 5, .039, .139);
        break;
      case 'arrow':
        thump(0, .43);
        ring(0, 275, .17, .216, wood);
        shatter(0, 7, .049, .222);
        break;
      case 'potion':
        ring(0, 1520, .273, .108);
        noise(.022, .127, .5, 475, 2410, .63, .119);
        for (let i = 0; i < 26; i++) {
          const f = random(185, 621);
          glide(.026 + random(.006, .395), .067, f, f * 1.48, random(.042, .163));
        }
        ring(.35, 1624, .46, .058);
        break;
      case 'death':
        noise(0, .08, .423, 317, 95, .33, .157);
        chain(.095, 10, .032, .089);
        thump(.21, .53);
        ring(.23, 218, .339, .126);
        shatter(.234, 17, .302, .11);
        thump(.37, .246);
        break;
      case 'click':
        ring(0, 710, .107, .135, wood);
        noise(0, .001, .048, 1960, 955, .56, .139);
        ring(.021, 1285, .088, .059);
        break;
      case 'gate':
        thump(0, .64);
        noise(.06, .23, 1.24, 126, 48, .85, .22);
        noise(.13, .53, 1.11, 864, 421, .8, .103);
        for (let i = 0; i < 8; i++) {
          const t = .058 + .128 * i;
          ring(t, random(112, 132), .22, .113, wood);
          chain(t, 5, .014, .067);
        }
        thump(1.121, 1.06);
        shatter(1.143, 21, .358, .16);
        break;
      case 'bell':
      case 'win':
      case 'level': {
        const level = name === 'level', win = name === 'win';
        const hz = level ? 478 : win ? 204 : 127;
        const attack = level ? .061 : win ? .18 : .003;
        const tail = lengths[name] - attack;
        noise(0, attack, level ? .6 : .88, 132, 926, .49, .081);
        ring(attack, hz, tail, .246, bronze);
        ring(attack, hz * 1.009, tail * .89, .087, bronze);
        if (!level) thump(attack, .35);
        if (level || win) {
          noise(attack, .137, tail, 710, 3810, .58, .049);
          chain(attack, 24, tail / 32, .03);
        }
        break;
      }
      case 'lose':
        thump(0, .77);
        glide(0, 1.85, 104, 35, .543);
        noise(0, .096, 1.82, 184, 36, .46, .148);
        ring(.08, 88, 1.72, .12, bronze);
        break;
    }

    for (let i = 0; i < out.length; i++) {
      const x = out[i];
      out[i] = .57 * x / Math.sqrt(1 + x * x);
    }
    return buffer;
  }

  // Early reflections and a dark diffuse tail in a single shared stone room.
  function room(context) {
    const convolver = context.createConvolver();
    const hz = context.sampleRate;
    const impulse = context.createBuffer(2, Math.floor(hz * .27), hz);
    const decay = Math.exp(-15 / hz);
    for (let channel = 0; channel < 2; channel++) {
      const out = impulse.getChannelData(channel);
      let value = 0;
      let level = .019 * Math.sqrt(44100 / hz);
      for (let i = Math.floor(.034 * hz); i < out.length; i++) {
        value += (Math.random() * 2 - 1 - value) * .28;
        out[i] = value * level;
        level *= decay;
      }
      out[Math.floor(hz * (.025 + .008 * channel))] += .153;
      out[Math.floor(hz * (.064 - .011 * channel))] -= .105;
    }
    convolver.normalize = false;
    convolver.buffer = impulse;
    return convolver;
  }

  window.makeSfx = (context, destination = context.destination) => {
    const cache = new Map(), bus = context.createGain();
    const reverb = room(context);
    const limiter = context.createWaveShaper();
    // Reserve room for overlapping impacts. The central range stays linear.
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) {
      const x = 8 * i / (curve.length - 1) - 4;
      curve[i] = Math.abs(x) < .64 ? x :
        Math.sign(x) * (.64 + .32 * Math.tanh((Math.abs(x) - .64) / .32));
    }
    limiter.curve = curve;
    bus.gain.value = .25;
    bus.connect(reverb).connect(limiter);
    bus.connect(limiter).connect(destination);

    // Prepare the longer cues in separate idle turns rather than doing the
    // synthesis at the exact moment the player blocks or opens a new gate.
    if(window.requestIdleCallback){
      const queue=['gate','parry','block','heavy','bell','death','level'];
      const prepare=deadline=>{
        if(deadline.timeRemaining()>5){
          const name=queue.shift();
          if(!cache.has(name))cache.set(name,synthesize(context,name));
        }
        if(queue.length&&context.state!=='closed')requestIdleCallback(prepare);
      };
      requestIdleCallback(prepare);
    }
    return (name, pan = 0, volume = 1) => {
      if (!(volume > 0) || !Object.hasOwn(lengths, name)) return;
      const varied = ['step', 'hit', 'sword', 'bow'].includes(name);
      const key = varied ? name + Math.floor(Math.random() * (name === 'step' ? 7 : 3)) : name;
      if (!cache.has(key)) cache.set(key, synthesize(context, name));
      const source = context.createBufferSource();
      const panner = context.createStereoPanner();
      const gain = context.createGain();
      source.buffer = cache.get(key);
      source.playbackRate.value = varied ? random(.9, 1.1) : random(.97, 1.03);
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.gain.value = volume;
      source.connect(gain).connect(panner).connect(bus);
      source.onended=()=>{source.disconnect();gain.disconnect();panner.disconnect();};
      source.start();
    };
  };
})();
