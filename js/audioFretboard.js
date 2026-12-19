/* ==========================================================================
   hyFen8ed Chord Charts (cc.hyfen8ed.com)
   Standard-Tuning Acoustic Fretboard Voicings, SVG Renderer & Karplus-Strong Audio
   ========================================================================== */

(function (global) {
  'use strict';

  // Standard Tuning MIDI pitches: E2(40), A2(45), D3(50), G3(55), B3(59), E4(64)
  const STANDARD_TUNING_MIDI = [40, 45, 50, 55, 59, 64];

  // Hand-curated Standard Tuning acoustic guitar shapes (frets low-E to high-E)
  const CURATED_SHAPES = {
    'G':      { frets: [3, 2, 0, 0, 3, 3], baseFret: 1 },
    'G6':     { frets: [3, 2, 0, 0, 0, 0], baseFret: 1 },
    'G7':     { frets: [3, 2, 0, 0, 0, 1], baseFret: 1 },
    'Gmaj7':  { frets: [3, 2, 0, 0, 0, 2], baseFret: 1 },
    'G/B':    { frets: [-1, 2, 0, 0, 3, 3], baseFret: 1 },
    'Gsus4':  { frets: [3, 3, 0, 0, 1, 3], baseFret: 1 },

    'C':      { frets: [-1, 3, 2, 0, 1, 0], baseFret: 1 },
    'Cadd9':  { frets: [-1, 3, 2, 0, 3, 3], baseFret: 1 },
    'Cmaj7':  { frets: [-1, 3, 2, 0, 0, 0], baseFret: 1 },
    'C7':     { frets: [-1, 3, 2, 3, 1, 0], baseFret: 1 },
    'C/G':    { frets: [3, 3, 2, 0, 1, 0], baseFret: 1 },
    'C/E':    { frets: [0, 3, 2, 0, 1, 0], baseFret: 1 },
    'Cm':     { frets: [-1, 1, 3, 3, 2, 1], baseFret: 3, barre: 1 },

    'D':      { frets: [-1, -1, 0, 2, 3, 2], baseFret: 1 },
    'Dsus4':  { frets: [-1, -1, 0, 2, 3, 3], baseFret: 1 },
    'Dsus2':  { frets: [-1, -1, 0, 2, 3, 0], baseFret: 1 },
    'D7':     { frets: [-1, -1, 0, 2, 1, 2], baseFret: 1 },
    'Dmaj7':  { frets: [-1, -1, 0, 2, 2, 2], baseFret: 1 },
    'D/F#':   { frets: [2, 0, 0, 2, 3, 2], baseFret: 1 },
    'Dm':     { frets: [-1, -1, 0, 2, 3, 1], baseFret: 1 },
    'Dm7':    { frets: [-1, -1, 0, 2, 1, 1], baseFret: 1 },

    'Em':     { frets: [0, 2, 2, 0, 0, 0], baseFret: 1 },
    'Em7':    { frets: [0, 2, 2, 0, 3, 3], baseFret: 1 },
    'E':      { frets: [0, 2, 2, 1, 0, 0], baseFret: 1 },
    'E7':     { frets: [0, 2, 0, 1, 0, 0], baseFret: 1 },
    'Esus4':  { frets: [0, 2, 2, 2, 0, 0], baseFret: 1 },

    'Am':     { frets: [-1, 0, 2, 2, 1, 0], baseFret: 1 },
    'Am7':    { frets: [-1, 0, 2, 0, 1, 0], baseFret: 1 },
    'Am/G':   { frets: [3, 0, 2, 2, 1, 0], baseFret: 1 },
    'A':      { frets: [-1, 0, 2, 2, 2, 0], baseFret: 1 },
    'Asus2':  { frets: [-1, 0, 2, 2, 0, 0], baseFret: 1 },
    'Asus4':  { frets: [-1, 0, 2, 2, 3, 0], baseFret: 1 },
    'A7':     { frets: [-1, 0, 2, 0, 2, 0], baseFret: 1 },
    'Amaj7':  { frets: [-1, 0, 2, 1, 2, 0], baseFret: 1 },

    'F':      { frets: [1, 3, 3, 2, 1, 1], baseFret: 1, barre: 1 },
    'Fmaj7':  { frets: [-1, 3, 3, 2, 1, 0], baseFret: 1 },
    'Fm':     { frets: [1, 3, 3, 1, 1, 1], baseFret: 1, barre: 1 },
    'F#m':    { frets: [2, 4, 4, 2, 2, 2], baseFret: 1, barre: 2 },
    'F#':     { frets: [2, 4, 4, 3, 2, 2], baseFret: 1, barre: 2 },

    'B':      { frets: [-1, 2, 4, 4, 4, 2], baseFret: 1, barre: 2 },
    'Bm':     { frets: [-1, 2, 4, 4, 3, 2], baseFret: 1, barre: 2 },
    'Bm7':    { frets: [-1, 2, 0, 2, 0, 2], baseFret: 1 },
    'B7':     { frets: [-1, 2, 1, 2, 0, 2], baseFret: 1 },

    'Bb':     { frets: [-1, 1, 3, 3, 3, 1], baseFret: 1, barre: 1 },
    'Bbm':    { frets: [-1, 1, 3, 3, 2, 1], baseFret: 1, barre: 1 },
    'Eb':     { frets: [-1, 1, 3, 3, 3, 1], baseFret: 6, barre: 1 },
    'Ab':     { frets: [1, 3, 3, 2, 1, 1], baseFret: 4, barre: 1 },
    'Db':     { frets: [-1, 1, 3, 3, 3, 1], baseFret: 4, barre: 1 },
    'C#m':    { frets: [-1, 1, 3, 3, 2, 1], baseFret: 4, barre: 1 },
    'G#m':    { frets: [1, 3, 3, 1, 1, 1], baseFret: 4, barre: 1 },
    'Gm':     { frets: [1, 3, 3, 1, 1, 1], baseFret: 3, barre: 1 }
  };

  /**
   * Look up or algorithmically derive a playable Standard-Tuning shape for any chord
   */
  function getChordVoicing(chordName) {
    if (!chordName) return CURATED_SHAPES['G'];
    const clean = chordName.trim();
    if (CURATED_SHAPES[clean]) return CURATED_SHAPES[clean];

    const CE = global.ChordEngine;
    const parsed = CE ? CE.parseChord(clean) : null;
    if (!parsed || parsed.isNC) return null;

    // Try enharmonic alias (e.g. Gb -> F#, A# -> Bb)
    const rootSemi = CE.parseNoteSemitone(parsed.root);
    const sharpAlias = CE.NOTES_SHARP[rootSemi] + parsed.quality;
    const flatAlias = CE.NOTES_FLAT[rootSemi] + parsed.quality;
    if (CURATED_SHAPES[sharpAlias]) return CURATED_SHAPES[sharpAlias];
    if (CURATED_SHAPES[flatAlias]) return CURATED_SHAPES[flatAlias];

    // Strip slash bass or extended tensions to find closest curated voicing
    const baseTriadSharp = CE.NOTES_SHARP[rootSemi] + (parsed.isMinor ? 'm' : '');
    const baseTriadFlat = CE.NOTES_FLAT[rootSemi] + (parsed.isMinor ? 'm' : '');
    if (CURATED_SHAPES[baseTriadSharp]) return CURATED_SHAPES[baseTriadSharp];
    if (CURATED_SHAPES[baseTriadFlat]) return CURATED_SHAPES[baseTriadFlat];

    // Algorithmic movable E-shape or A-shape barre chord fallback
    const eDist = ((rootSemi - 4) + 12) % 12; // Semitones above low E
    const aDist = ((rootSemi - 9) + 12) % 12; // Semitones above open A

    if (eDist > 0 && eDist <= 7) {
      return {
        frets: parsed.isMinor ? [1, 3, 3, 1, 1, 1] : [1, 3, 3, 2, 1, 1],
        baseFret: eDist,
        barre: 1
      };
    }
    const bf = Math.max(1, aDist);
    return {
      frets: parsed.isMinor ? [-1, 1, 3, 3, 2, 1] : [-1, 1, 3, 3, 3, 1],
      baseFret: bf,
      barre: 1
    };
  }

  /**
   * Render a crisp, scalable SVG guitar chord diagram
   */
  function renderChordSvg(chordName, size = 'normal') {
    const voicing = getChordVoicing(chordName);
    if (!voicing) return '';

    const w = size === 'compact' ? 84 : 104;
    const h = size === 'compact' ? 104 : 126;
    const padL = 16;
    const padR = 14;
    const padT = 24;
    const padB = 14;
    const gridW = w - padL - padR;
    const gridH = h - padT - padB;
    const numStrings = 6;
    const numFrets = 4;
    const strGap = gridW / (numStrings - 1);
    const fretGap = gridH / numFrets;
    const baseFret = voicing.baseFret || 1;

    let svg = `<svg class="fretboard-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-label="${chordName} guitar chord diagram" role="img">`;

    // Nut (thick bar if baseFret === 1) or baseFret label
    if (baseFret === 1) {
      svg += `<line x1="${padL - 1}" y1="${padT}" x2="${padL + gridW + 1}" y2="${padT}" class="fb-nut" stroke-width="4" />`;
    } else {
      svg += `<text x="${padL - 5}" y="${padT + fretGap * 0.65}" text-anchor="end" class="fb-fret-num">${baseFret}fr</text>`;
    }

    // Horizontal frets
    for (let f = 0; f <= numFrets; f++) {
      const y = padT + f * fretGap;
      svg += `<line x1="${padL}" y1="${y}" x2="${padL + gridW}" y2="${y}" class="fb-grid-line" stroke-width="1.2" />`;
    }

    // Vertical strings
    for (let s = 0; s < numStrings; s++) {
      const x = padL + s * strGap;
      svg += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + gridH}" class="fb-grid-line" stroke-width="${1.5 - s * 0.12}" />`;
    }

    // Optional barre bar
    if (voicing.barre) {
      const barreFret = voicing.barre;
      let firstStr = -1;
      let lastStr = -1;
      voicing.frets.forEach((f, idx) => {
        if (f >= barreFret) {
          if (firstStr === -1) firstStr = idx;
          lastStr = idx;
        }
      });
      if (firstStr !== -1 && lastStr > firstStr) {
        const x1 = padL + firstStr * strGap;
        const x2 = padL + lastStr * strGap;
        const cy = padT + (barreFret - 0.5) * fretGap;
        svg += `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" class="fb-barre" stroke-width="7" stroke-linecap="round" />`;
      }
    }

    // Muted (X), Open (O), and Fretted Dots
    voicing.frets.forEach((fret, sIdx) => {
      const x = padL + sIdx * strGap;
      if (fret === -1) {
        svg += `<text x="${x}" y="${padT - 7}" text-anchor="middle" class="fb-mute">×</text>`;
      } else if (fret === 0) {
        svg += `<circle cx="${x}" cy="${padT - 10}" r="3.4" class="fb-open" fill="none" stroke-width="1.5" />`;
      } else {
        const relFret = Math.min(numFrets, Math.max(1, fret));
        const cy = padT + (relFret - 0.5) * fretGap;
        svg += `<circle cx="${x}" cy="${cy}" r="5.2" class="fb-dot" />`;
      }
    });

    svg += `</svg>`;
    return svg;
  }

  /* ========================================================================
     Web Audio Karplus-Strong Acoustic Steel-String Synthesizer
     ======================================================================== */
  let audioCtx = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Synthesize a single plucked acoustic guitar string using Karplus-Strong
   */
  function pluckString(ctx, freq, startTime, duration = 2.1, velocity = 0.28) {
    const sampleRate = ctx.sampleRate;
    const totalSamples = Math.floor(sampleRate * duration);
    const period = Math.max(2, Math.round(sampleRate / freq));
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // Warm pick excitation burst with subtle low-pass smoothing
    let prevNoise = 0;
    for (let i = 0; i < period; i++) {
      const raw = (Math.random() * 2 - 1);
      const filtered = 0.55 * raw + 0.45 * prevNoise;
      prevNoise = filtered;
      data[i] = filtered * velocity;
    }

    // Damped string loop (steel-string acoustic brightness decay)
    const damping = freq < 140 ? 0.9962 : 0.9945;
    for (let i = period; i < totalSamples; i++) {
      data[i] = ((data[i - period] + data[i - period + 1]) * 0.5) * damping;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    // Warm acoustic wood body resonance filter (~210 Hz warmth + gentle high roll-off)
    const bodyEQ = ctx.createBiquadFilter();
    bodyEQ.type = 'peaking';
    bodyEQ.frequency.value = 215;
    bodyEQ.Q.value = 1.2;
    bodyEQ.gain.value = 3.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(1.0, startTime);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(bodyEQ);
    bodyEQ.connect(env);
    env.connect(ctx.destination);

    src.start(startTime);
  }

  /**
   * Strum a guitar chord in Standard Tuning, optionally shifted by `capoOffset` semitones
   * when auditioning capo shapes at true concert pitch!
   */
  function strumChord(chordName, capoOffset = 0) {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const voicing = getChordVoicing(chordName);
    if (!voicing) return;

    const baseOffset = (voicing.baseFret || 1) - 1;
    const now = ctx.currentTime + 0.01;
    let strumIndex = 0;

    voicing.frets.forEach((fret, stringIdx) => {
      if (fret === -1) return; // muted string
      const actualFret = fret === 0 ? 0 : fret + baseOffset;
      const midiNote = STANDARD_TUNING_MIDI[stringIdx] + actualFret + capoOffset;
      const freq = midiToFreq(midiNote);
      const start = now + strumIndex * 0.028; // Natural 28ms acoustic down-strum stagger
      pluckString(ctx, freq, start, 2.2, 0.25);
      strumIndex++;
    });
  }

  global.AudioFretboard = {
    CURATED_SHAPES,
    getChordVoicing,
    renderChordSvg,
    strumChord
  };
})(window);
