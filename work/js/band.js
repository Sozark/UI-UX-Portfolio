/* BandBuilder mini: a 4 x 12 step sequencer. All sounds are synthesized, no audio files. */
(() => {
  const host = document.querySelector('[data-band]');
  if (!host) return;
  const STEPS = 12;
  const TRACKS = [
    { id: 'piano', name: 'Piano', start: [0, 3, 6, 10] },
    { id: 'hat', name: 'Hi-hat', start: [0, 2, 4, 6, 8, 10] },
    { id: 'snare', name: 'Snare', start: [3, 9] },
    { id: 'kick', name: 'Kick', start: [0, 6, 7] },
  ];
  /* pentatonic notes per step, so anything a visitor taps sounds good */
  const NOTES = [261.6, 329.6, 392, 440, 392, 329.6, 261.6, 293.7, 329.6, 392, 440, 523.3];

  let ctx, out, noise;
  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function envelope(t, peak, length) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(out);
    return g;
  }
  function tone(t, type, from, to, peak, length) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length * 0.6);
    o.connect(envelope(t, peak, length));
    o.start(t); o.stop(t + length);
  }
  function hiss(t, filter, freq, peak, length) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    f.type = filter; f.frequency.value = freq;
    s.connect(f).connect(envelope(t, peak, length));
    s.start(t); s.stop(t + length);
  }
  const SOUND = {
    piano: (t, step) => {
      tone(t, 'triangle', NOTES[step], NOTES[step], 0.35, 0.5);
      tone(t, 'sine', NOTES[step] * 2, NOTES[step] * 2, 0.08, 0.3);
    },
    hat: (t) => hiss(t, 'highpass', 7000, 0.25, 0.07),
    snare: (t) => { hiss(t, 'bandpass', 1800, 0.5, 0.18); tone(t, 'triangle', 190, 120, 0.3, 0.12); },
    kick: (t) => tone(t, 'sine', 150, 45, 0.9, 0.28),
  };

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const board = el('div', 'band__board');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', 'Beat grid. Arrow keys move, Space or Enter adds or removes a sound.');
  const cells = TRACKS.map((track, row) => {
    const line = el('div', `band__track band__track--${track.id}`);
    const name = el('span', 'band__name', track.name);
    const steps = el('div', 'band__steps');
    const list = Array.from({ length: STEPS }, (_, step) => {
      const b = el('button', 'band__pad');
      b.type = 'button';
      b.tabIndex = row || step ? -1 : 0;
      b.setAttribute('aria-label', `${track.name}, step ${step + 1}`);
      b.setAttribute('aria-pressed', track.start.includes(step));
      b.addEventListener('click', () => {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', on);
        if (on && !playing) { audio(); SOUND[track.id](ctx.currentTime, step); }
      });
      b.addEventListener('focus', () => {
        board.querySelectorAll('[tabindex="0"]').forEach((x) => (x.tabIndex = -1));
        b.tabIndex = 0;
      });
      b.addEventListener('keydown', (e) => {
        const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
        if (!move) return;
        e.preventDefault();
        cells[(row + move[0] + TRACKS.length) % TRACKS.length][(step + move[1] + STEPS) % STEPS].focus();
      });
      steps.append(b);
      return b;
    });
    line.append(name, steps);
    board.append(line);
    return list;
  });

  const button = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
  const play = button('band__play', 'Play');
  const loop = button('band__tool', 'Loop on');
  loop.setAttribute('aria-pressed', 'true');
  const clear = button('band__tool', 'Clear');
  const tempo = el('label', 'band__tempo', 'Slow');
  const slider = el('input');
  Object.assign(slider, { type: 'range', min: 80, max: 180, value: 120 });
  slider.setAttribute('aria-label', 'Tempo');
  tempo.append(slider, el('span', '', 'Fast'));
  const controls = el('div', 'band__controls');
  controls.append(play, loop, clear, tempo);
  host.append(board, controls);

  let playing = false, step = 0, nextTime = 0, timer, frame, queue = [];
  function schedule() {
    while (playing && nextTime < ctx.currentTime + 0.1) {
      if (step === STEPS) {
        if (loop.getAttribute('aria-pressed') !== 'true') {
          clearInterval(timer);
          queue.push({ step: -1, time: nextTime });
          return;
        }
        step = 0;
      }
      TRACKS.forEach((track, row) => {
        if (cells[row][step].getAttribute('aria-pressed') === 'true') SOUND[track.id](nextTime, step);
      });
      queue.push({ step, time: nextTime });
      nextTime += 30 / slider.value; /* eighth notes */
      step++;
    }
  }
  const mark = (s) => cells.forEach((list) => list.forEach((b, i) => b.classList.toggle('is-now', i === s)));
  function draw() {
    while (queue.length && queue[0].time <= ctx.currentTime) {
      const { step: s } = queue.shift();
      if (s < 0) return stop();
      mark(s);
    }
    frame = requestAnimationFrame(draw);
  }
  function stop() {
    playing = false;
    clearInterval(timer); cancelAnimationFrame(frame);
    queue = []; mark(-1);
    play.textContent = 'Play';
  }
  play.addEventListener('click', () => {
    if (playing) return stop();
    audio();
    playing = true; step = 0; nextTime = ctx.currentTime + 0.05;
    play.textContent = 'Stop';
    schedule(); timer = setInterval(schedule, 25); draw();
  });
  loop.addEventListener('click', () => {
    const on = loop.getAttribute('aria-pressed') !== 'true';
    loop.setAttribute('aria-pressed', on);
    loop.textContent = on ? 'Loop on' : 'Loop off';
  });
  clear.addEventListener('click', () => cells.flat().forEach((b) => b.setAttribute('aria-pressed', 'false')));
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
})();
