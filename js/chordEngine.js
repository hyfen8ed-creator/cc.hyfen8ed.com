/* ==========================================================================
   hyFen8ed Chord Charts (cc.hyfen8ed.com)
   Core Music Theory, ChordPro, PDF/UG Import, Capo & Song-Form Engine
   ========================================================================== */

(function (global) {
  'use strict';

  const NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTES_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  const NOTE_TO_SEMITONE = {
    'C': 0,  'B#': 0,
    'C#': 1, 'Db': 1,
    'D': 2,
    'D#': 3, 'Eb': 3,
    'E': 4,  'Fb': 4,
    'F': 5,  'E#': 5,
    'F#': 6, 'Gb': 6,
    'G': 7,
    'G#': 8, 'Ab': 8,
    'A': 9,
    'A#': 10, 'Bb': 10,
    'B': 11, 'Cb': 11
  };

  // Keys that naturally prefer flats
  const FLAT_KEYS = new Set([
    'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb',
    'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm'
  ]);

  // 12-key picker display order (Assemble Prelude style circle/chromatic)
  const ALL_MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  // Kyle's Standard Tuning (E A D G B E) Open Heartland Cowboy Chords weighted for Capo scoring
  const COWBOY_CHORD_WEIGHTS = {
    'G': 10, 'C': 10, 'D': 10, 'Em': 10, 'Am': 10,
    'Cadd9': 10, 'Dsus4': 9, 'Dsus2': 9, 'Asus2': 9, 'Asus4': 9,
    'E': 9, 'A': 9, 'Dm': 8, 'E7': 8, 'A7': 8, 'D7': 8, 'G7': 8, 'B7': 7,
    'F': 6, 'Fmaj7': 9, 'Bm': 4
  };

  // Strict regex matching musical chord tokens (root + quality/extension + optional slash bass)
  const CHORD_TOKEN_REGEX = /^([A-G][#b]?)(m|min|maj|dim|aug|sus|add|[0-9]|[#b+\-()]|no[0-9]|M)*(?:\/([A-G][#b]?))?$/;

  const SECTION_HEADER_REGEX = /^(?:\[|\()?((?:intro|verse|pre[-\s]?chorus|chorus|post[-\s]?chorus|bridge|interlude|solo|instrumental|turnaround|tag|vamp|ending|outro|hook|refrain)(?:\s*[0-9A-Za-z#\-]*)?)(?:\]|\))?:?\s*$/i;

  function parseNoteSemitone(noteStr) {
    if (!noteStr) return null;
    const normalized = noteStr.charAt(0).toUpperCase() + noteStr.slice(1).replace('♯', '#').replace('♭', 'b');
    return Object.prototype.hasOwnProperty.call(NOTE_TO_SEMITONE, normalized)
      ? NOTE_TO_SEMITONE[normalized]
      : null;
  }

  function semitoneToNote(semi, useFlats) {
    const idx = ((semi % 12) + 12) % 12;
    return useFlats ? NOTES_FLAT[idx] : NOTES_SHARP[idx];
  }

  function shouldUseFlats(keyName, accidentalPref) {
    if (accidentalPref === 'flats') return true;
    if (accidentalPref === 'sharps') return false;
    if (!keyName) return false;
    return FLAT_KEYS.has(keyName.trim());
  }

  /**
   * Parse an individual chord string into { root, quality, bass, isMinor }
   */
  function parseChord(chordStr) {
    if (!chordStr || typeof chordStr !== 'string') return null;
    const trimmed = chordStr.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    if (trimmed === 'N.C.' || trimmed === 'NC') {
      return { raw: trimmed, isNC: true, root: 'N.C.', quality: '', bass: null, isMinor: false };
    }
    const m = trimmed.match(/^([A-G][#b]?)([^/\s]*)(?:\/([A-G][#b]?))?$/);
    if (!m) return null;
    const root = m[1];
    const quality = m[2] || '';
    const bass = m[3] || null;
    if (parseNoteSemitone(root) === null) return null;
    if (bass && parseNoteSemitone(bass) === null) return null;

    // Validate quality isn't an English word suffix (e.g. "Am" is valid, "And" is not)
    if (quality && !/^(m|min|maj|M|dim|aug|sus|add|[0-9]|[#b+\-°ø()]|no[0-9])*$/.test(quality)) {
      return null;
    }
    const isMinor = /^(m|min)(?!aj)/i.test(quality);
    return { raw: trimmed, isNC: false, root, quality, bass, isMinor };
  }

  /**
   * Transpose a single chord by `semitones`
   */
  function transposeChord(chordStr, semitones, useFlats) {
    const parsed = parseChord(chordStr);
    if (!parsed) return chordStr;
    if (parsed.isNC) return parsed.raw;

    const rootSemi = parseNoteSemitone(parsed.root);
    const newRoot = semitoneToNote(rootSemi + semitones, useFlats);
    let result = newRoot + parsed.quality;
    if (parsed.bass) {
      const bassSemi = parseNoteSemitone(parsed.bass);
      result += '/' + semitoneToNote(bassSemi + semitones, useFlats);
    }
    return result;
  }

  /**
   * Format a chord according to Assemble Prelude's Voicing Display mode:
   * - 'full': Cadd9/G
   * - 'root': C (or Am for minor, strips extensions and slash bass)
   * - 'bass': G (shows slash bass if present, otherwise root note)
   * - 'nashville': 4/5 or 6m relative to keyRootSemitone
   */
  function formatChordVoicing(chordStr, mode, keyRootSemi) {
    if (!mode || mode === 'full') return chordStr;
    const parsed = parseChord(chordStr);
    if (!parsed || parsed.isNC) return chordStr;

    if (mode === 'root') {
      return parsed.root + (parsed.isMinor ? 'm' : '');
    }

    if (mode === 'bass') {
      return parsed.bass ? parsed.bass : parsed.root;
    }

    if (mode === 'nashville') {
      const scaleIntervals = {
        0: '1', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4',
        6: '#4', 7: '5', 8: 'b6', 9: '6', 10: 'b7', 11: '7'
      };
      const base = typeof keyRootSemi === 'number' ? keyRootSemi : 0;
      const rootRel = (((parseNoteSemitone(parsed.root) - base) % 12) + 12) % 12;
      let deg = scaleIntervals[rootRel] + (parsed.isMinor ? 'm' : '');
      const ext = parsed.quality.replace(/^(m|min)/, '');
      if (ext) deg += ext;
      if (parsed.bass) {
        const bassRel = (((parseNoteSemitone(parsed.bass) - base) % 12) + 12) % 12;
        deg += '/' + scaleIntervals[bassRel];
      }
      return deg;
    }

    return chordStr;
  }

  /**
   * Compute diatonic palette chords for a given Major or Minor key + Kyle's Cowboy extras
   */
  function getKeyPalette(keyStr, accidentalPref) {
    const clean = (keyStr || 'G').trim();
    const isMinorKey = /m$/i.test(clean) && !/maj/i.test(clean);
    const rootNote = isMinorKey ? clean.slice(0, -1) : clean;
    const rootSemi = parseNoteSemitone(rootNote) ?? 7; // Default G
    const useFlats = shouldUseFlats(clean, accidentalPref);

    // Major scale degrees: I, ii, iii, IV, V, vi, vii° + popular heartland colors (IVadd9, Vsus4)
    const majorPattern = [
      { offset: 0, suffix: '', roman: 'I' },
      { offset: 2, suffix: 'm', roman: 'ii' },
      { offset: 4, suffix: 'm', roman: 'iii' },
      { offset: 5, suffix: '', roman: 'IV' },
      { offset: 7, suffix: '', roman: 'V' },
      { offset: 9, suffix: 'm', roman: 'vi' },
      { offset: 5, suffix: 'add9', roman: 'IVadd9' },
      { offset: 7, suffix: 'sus4', roman: 'Vsus4' }
    ];

    const minorPattern = [
      { offset: 0, suffix: 'm', roman: 'i' },
      { offset: 3, suffix: '', roman: 'III' },
      { offset: 5, suffix: 'm', roman: 'iv' },
      { offset: 7, suffix: 'm', roman: 'v' },
      { offset: 7, suffix: '', roman: 'V' },
      { offset: 8, suffix: '', roman: 'VI' },
      { offset: 10, suffix: '', roman: 'VII' },
      { offset: 8, suffix: 'add9', roman: 'VIadd9' }
    ];

    const pattern = isMinorKey ? minorPattern : majorPattern;
    return pattern.map((item) => ({
      chord: semitoneToNote(rootSemi + item.offset, useFlats) + item.suffix,
      roman: item.roman
    }));
  }

  /**
   * Recommend top Capo positions (Standard Tuning E A D G B E) that maximize open cowboy chords
   */
  function recommendCapoPositions(uniqueChords, sungKey) {
    const parsedList = uniqueChords.map(parseChord).filter((c) => c && !c.isNC);
    const sungKeyClean = (sungKey || 'G').trim();
    const isMinor = /m$/i.test(sungKeyClean);
    const sungRoot = parseNoteSemitone(isMinor ? sungKeyClean.slice(0, -1) : sungKeyClean) ?? 7;

    const results = [];
    for (let capo = 0; capo <= 9; capo++) {
      const shapeKeyRoot = semitoneToNote(sungRoot - capo, false);
      const shapeKey = shapeKeyRoot + (isMinor ? 'm' : '');
      const useFlats = shouldUseFlats(shapeKey, 'auto');
      let score = 0;
      const mapped = [];

      for (const c of parsedList) {
        const shaped = transposeChord(c.raw, -capo, useFlats);
        mapped.push(shaped);
        const pShape = parseChord(shaped);
        const baseTriad = pShape ? pShape.root + (pShape.isMinor ? 'm' : '') : shaped;
        if (COWBOY_CHORD_WEIGHTS[shaped]) {
          score += COWBOY_CHORD_WEIGHTS[shaped];
        } else if (COWBOY_CHORD_WEIGHTS[baseTriad]) {
          score += COWBOY_CHORD_WEIGHTS[baseTriad] - 1;
        } else if (shaped.includes('#') || shaped.includes('b')) {
          score -= 4;
        }
      }

      // Bonus for familiar acoustic shape keys (G, C, D, A, E, Am, Em)
      if (['G', 'C', 'D', 'A', 'E', 'Em', 'Am'].includes(shapeKey)) {
        score += 12;
      }

      results.push({
        capo,
        shapeKey,
        score,
        shapesPreview: mapped.slice(0, 6)
      });
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Detect if a plain-text line is a "chord line" (Ultimate Guitar / PraiseCharts style)
   */
  function isChordLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return false;
    // Ignore section headers like [Chorus] or Verse 1:
    if (SECTION_HEADER_REGEX.test(trimmed)) return false;
    if (/^\{.*\}$/.test(trimmed)) return false;

    // Strip bar lines and repeat markers
    const cleaned = trimmed.replace(/[||:∕/\\]+/g, ' ').trim();
    if (!cleaned) return false;

    const tokens = cleaned.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;

    let chordCount = 0;
    for (const tok of tokens) {
      const stripped = tok.replace(/^[(\[]|[)\]]$/g, '');
      if (stripped === 'N.C.' || stripped === 'NC' || stripped === '%' || /^x[0-9]+$/i.test(stripped)) {
        chordCount++;
      } else if (CHORD_TOKEN_REGEX.test(stripped) && parseChord(stripped)) {
        chordCount++;
      }
    }

    // Careful single-word ambiguity check ("A", "Am", "Be", "Go", "Do")
    if (tokens.length === 1) {
      const single = tokens[0];
      // If a single token is "A" or "Am" with no extra spaces or chord qualities, only treat as chord if uppercase/musical
      if (single === 'I' || single === 'Be' || single === 'Go' || single === 'Do') return false;
      return chordCount === 1;
    }

    return chordCount / tokens.length >= 0.65;
  }

  /**
   * Merge an Ultimate Guitar chord line (with column offsets) into the lyric line below it
   */
  function mergeChordsOverLyrics(chordLine, lyricLine) {
    const regex = /\S+/g;
    const placements = [];
    let match;
    while ((match = regex.exec(chordLine)) !== null) {
      const tok = match[0];
      if (tok === '|' || tok === '/' || tok === ':') continue;
      placements.push({ col: match.index, chord: tok.replace(/^\[|\]$/g, '') });
    }
    if (placements.length === 0) return lyricLine;

    let padded = lyricLine;
    const maxCol = placements[placements.length - 1].col;
    if (padded.length < maxCol) {
      padded = padded.padEnd(maxCol, ' ');
    }

    let out = '';
    let cursor = 0;
    for (const p of placements) {
      const pos = Math.max(cursor, p.col);
      out += padded.slice(cursor, pos) + '[' + p.chord + ']';
      cursor = pos;
    }
    out += padded.slice(cursor);
    return out.trimEnd();
  }

  /**
   * Convert raw pasted text (Ultimate Guitar, CCLI SongSelect, PraiseCharts, or plain lyrics)
   * into clean, normalized ChordPro text.
   */
  function convertRawToChordPro(rawText, fallbackMeta = {}) {
    if (!rawText) return '';
    const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

    // If it already contains ChordPro directives or inline [Chord]lyric pairs, lightly normalize headers
    const hasChordProDirectives = /\{(title|t|artist|st|key|capo|c|comment|soc|sov|start_of_)/i.test(rawText);
    const hasInlineBrackets = /\[[A-G][#b]?[^\]]*\][A-Za-z]/.test(rawText);
    if (hasChordProDirectives || hasInlineBrackets) {
      return rawText.trim();
    }

    const output = [];
    let detectedKey = fallbackMeta.key || '';
    let detectedCapo = fallbackMeta.capo || '';
    let detectedTempo = fallbackMeta.tempo || '';
    let title = fallbackMeta.title || '';
    let artist = fallbackMeta.artist || '';

    let i = 0;
    // Inspect top lines for metadata cues (Capo, Key, Tempo, BPM, Artist)
    while (i < Math.min(lines.length, 10)) {
      const l = lines[i].trim();
      if (!l) { i++; continue; }

      const capoM = l.match(/^capo(?:\s*fret)?\s*[:\-]?\s*([0-9]{1,2})/i);
      if (capoM) { detectedCapo = capoM[1]; i++; continue; }

      const keyM = l.match(/^key\s*[:\-]\s*([A-G][#b]?m?)/i);
      if (keyM) { detectedKey = keyM[1]; i++; continue; }

      const tempoM = l.match(/^(?:tempo|bpm)\s*[:\-]\s*([0-9]{2,3})/i);
      if (tempoM) { detectedTempo = tempoM[1]; i++; continue; }

      const artistM = l.match(/^(?:artist|by|written by)\s*[:\-]\s*(.+)$/i);
      if (artistM) { artist = artistM[1].trim(); i++; continue; }

      // Skip Ultimate Guitar boilerplate lines
      if (/ultimate[-\s]?guitar\.com|tuning\s*:\s*e\s*a\s*d\s*g\s*b\s*e/i.test(l)) {
        i++;
        continue;
      }
      break;
    }

    const capNum = parseInt(detectedCapo, 10) || 0;

    // Infer shape key from first chord if no explicit Key header was present
    let firstRawChord = null;
    for (let k = i; k < lines.length; k++) {
      const lt = lines[k].trim();
      if (isChordLine(lt)) {
        const tok = lt.replace(/[||:∕/\\]+/g, ' ').trim().split(/\s+/)[0];
        const cleanTok = tok ? tok.replace(/^[(\[]|[)\]]$/g, '') : '';
        if (parseChord(cleanTok) && cleanTok !== 'N.C.') {
          firstRawChord = cleanTok;
          break;
        }
      }
    }

    // Ultimate Guitar / plain-text tabs with "Capo N" write fretboard shapes relative to the capo.
    // Normalize chords +N semitones to true Concert (Sung) Key so Sung Key, Capo Shapes, Bass/Keys, and Audio all align!
    if (!detectedKey && firstRawChord) {
      const pFirst = parseChord(firstRawChord);
      if (pFirst) {
        const shapeRoot = pFirst.root + (pFirst.isMinor ? 'm' : '');
        detectedKey = capNum > 0 ? transposeChord(shapeRoot, capNum, false) : shapeRoot;
      }
    }
    const useConcertFlats = shouldUseFlats(detectedKey, 'auto');
    const liftChord = (ch) => (capNum > 0 ? transposeChord(ch, capNum, useConcertFlats) : ch);

    if (title) output.push(`{title: ${title}}`);
    if (artist) output.push(`{artist: ${artist}}`);
    if (detectedKey) output.push(`{key: ${detectedKey}}`);
    if (detectedCapo) output.push(`{capo: ${detectedCapo}}`);
    if (detectedTempo) output.push(`{tempo: ${detectedTempo}}`);
    if (output.length > 0) output.push('');

    for (; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        output.push('');
        continue;
      }

      // Section headers like [Verse 1], Chorus:, (Bridge)
      const secMatch = trimmed.match(SECTION_HEADER_REGEX);
      if (secMatch) {
        const cleanSec = secMatch[1].replace(/\b\w/g, (ch) => ch.toUpperCase());
        output.push(`{c: ${cleanSec}}`);
        continue;
      }

      // Check if this is a chord line
      if (isChordLine(line)) {
        const liftedLine = capNum > 0
          ? line.replace(/\S+/g, (tok) => {
              const clean = tok.replace(/^\[|\]$/g, '');
              return parseChord(clean) ? liftChord(clean) : tok;
            })
          : line;

        const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
        const nextTrim = nextLine.trim();
        if (
          nextTrim &&
          !isChordLine(nextLine) &&
          !SECTION_HEADER_REGEX.test(nextTrim) &&
          !/^\{.*\}$/.test(nextTrim)
        ) {
          output.push(mergeChordsOverLyrics(liftedLine, nextLine));
          i++; // consumed the lyric line
        } else {
          // Pure instrumental / intro chord bar line
          const chordTokens = liftedLine.replace(/(\S+)/g, (tok) => {
            if (tok === '|' || tok === '/' || /^x[0-9]+$/i.test(tok)) return tok;
            const clean = tok.replace(/^\[|\]$/g, '');
            return parseChord(clean) ? `[${clean}]` : tok;
          });
          output.push(chordTokens.trim());
        }
        continue;
      }

      output.push(line);
    }

    return output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /**
   * Extract layout-preserved text from a PDF file ArrayBuffer using local offline PDF.js
   * Preserves exact horizontal character spacing so chords sit directly over their target words!
   */
  async function extractPdfToChordPro(arrayBuffer, filename = '') {
    const pdfjsLib = global.pdfjsLib || global['pdfjs-dist/build/pdf'];
    if (!pdfjsLib) {
      throw new Error('Offline PDF parser (PDF.js) is not loaded.');
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.min.js';

    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const allLines = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      // Group text items by approximate Y coordinate (within 3.5pt tolerance)
      const rows = [];
      for (const item of textContent.items) {
        if (!item.str) continue;
        const x = item.transform[4];
        const y = item.transform[5];
        const fontSize = Math.max(6, Math.abs(item.transform[0]) || item.height || 10);

        let row = rows.find((r) => Math.abs(r.y - y) <= 3.5);
        if (!row) {
          row = { y, fontSize, items: [] };
          rows.push(row);
        }
        row.items.push({ x, str: item.str, width: item.width || item.str.length * (fontSize * 0.55) });
      }

      // Sort top-to-bottom (PDF Y origin is bottom-left)
      rows.sort((a, b) => b.y - a.y);

      // Find left margin minimum X
      let minX = Infinity;
      for (const r of rows) {
        for (const it of r.items) {
          if (it.str.trim() && it.x < minX) minX = it.x;
        }
      }
      if (!Number.isFinite(minX)) minX = 0;

      let prevY = null;
      for (const r of rows) {
        if (prevY !== null && prevY - r.y > r.fontSize * 1.9) {
          allLines.push('');
        }
        prevY = r.y;

        r.items.sort((a, b) => a.x - b.x);
        const charWidth = Math.max(4.2, r.fontSize * 0.52);
        let lineStr = '';

        for (const it of r.items) {
          const targetCol = Math.max(0, Math.round((it.x - minX) / charWidth));
          if (lineStr.length < targetCol) {
            lineStr = lineStr.padEnd(targetCol, ' ');
          } else if (lineStr.length > 0 && !lineStr.endsWith(' ') && !it.str.startsWith(' ')) {
            if (targetCol > lineStr.length) lineStr += ' ';
          }
          lineStr += it.str;
        }

        const trimmed = lineStr.trim();
        if (/^Page\s+[0-9]+\s*(of|\/)\s*[0-9]+$/i.test(trimmed)) continue;
        allLines.push(lineStr.trimEnd());
      }
      if (pageNum < pdf.numPages) allLines.push('');
    }

    const nonEmptyCount = allLines.filter((l) => l.trim().length > 0).length;
    if (nonEmptyCount === 0) {
      throw new Error('This PDF contains flattened vector/image curves with no selectable text layer. Paste raw text or drop a text-selectable PDF.');
    }

    const baseTitle = filename
      ? filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Imported Chart';

    return convertRawToChordPro(allLines.join('\n'), { title: baseTitle, artist: 'Kyle Holloway' });
  }

  /**
   * Parse a ChordPro document into structured metadata, sections, instrument notes, and unique chords
   */
  function parseChordProDocument(chordProText) {
    const meta = {
      title: 'Untitled Song',
      artist: 'Kyle Holloway',
      key: 'G',
      capo: 0,
      tempo: '',
      time: '4/4'
    };

    const sections = [];
    const globalNotes = []; // { instrument: 'all'|'guitar'|'vocals'|'bass'|'keys'|'drums', text }
    const uniqueChordsSet = new Set();

    let currentSection = {
      id: 'sec-0',
      label: 'Intro / Main',
      type: 'default',
      lines: [],
      notes: []
    };

    const pushSectionIfNonEmpty = () => {
      if (currentSection.lines.length > 0 || currentSection.notes.length > 0 || sections.length > 0) {
        // Trim trailing blank lines inside section
        while (
          currentSection.lines.length > 0 &&
          currentSection.lines[currentSection.lines.length - 1].type === 'empty'
        ) {
          currentSection.lines.pop();
        }
        if (currentSection.lines.length > 0 || currentSection.notes.length > 0) {
          sections.push(currentSection);
        }
      }
    };

    const startSection = (label, type = 'section') => {
      pushSectionIfNonEmpty();
      currentSection = {
        id: `sec-${sections.length + 1}`,
        label: label.trim(),
        type,
        lines: [],
        notes: []
      };
    };

    const rawLines = (chordProText || '').replace(/\r\n/g, '\n').split('\n');

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();

      // Directive {tag: value} or {soc}
      const dirMatch = trimmed.match(/^\{([a-zA-Z_]+)(?:\s*:\s*(.*))?\}$/);
      if (dirMatch) {
        const tag = dirMatch[1].toLowerCase();
        const val = (dirMatch[2] || '').trim();

        if (tag === 'title' || tag === 't') {
          if (val) meta.title = val;
          continue;
        }
        if (tag === 'artist' || tag === 'subtitle' || tag === 'st') {
          if (val) meta.artist = val;
          continue;
        }
        if (tag === 'key') {
          if (val) meta.key = val;
          continue;
        }
        if (tag === 'capo') {
          const n = parseInt(val, 10);
          if (!Number.isNaN(n)) meta.capo = Math.max(0, Math.min(11, n));
          continue;
        }
        if (tag === 'tempo' || tag === 'bpm') {
          meta.tempo = val;
          continue;
        }
        if (tag === 'time') {
          if (val) meta.time = val;
          continue;
        }
        if (tag === 'c' || tag === 'comment') {
          // Instrument note inside comment? e.g. {c: Guitar: Palm mute verse}
          const instM = val.match(/^(guitar|acoustic|vocals?|bass|keys|piano|drums?|band)\s*:\s*(.+)$/i);
          if (instM) {
            const inst = normalizeInstrument(instM[1]);
            currentSection.notes.push({ instrument: inst, text: instM[2].trim() });
          } else if (val) {
            startSection(val, classifySectionType(val));
          }
          continue;
        }
        if (tag.startsWith('note')) {
          const parts = tag.split('_');
          const inst = parts[1] ? normalizeInstrument(parts[1]) : 'all';
          if (val) {
            if (sections.length === 0 && currentSection.lines.length === 0) {
              globalNotes.push({ instrument: inst, text: val });
            } else {
              currentSection.notes.push({ instrument: inst, text: val });
            }
          }
          continue;
        }
        if (tag === 'soc' || tag === 'start_of_chorus') {
          startSection(val || 'Chorus', 'chorus');
          continue;
        }
        if (tag === 'sov' || tag === 'start_of_verse') {
          startSection(val || 'Verse', 'verse');
          continue;
        }
        if (tag === 'sob' || tag === 'start_of_bridge') {
          startSection(val || 'Bridge', 'bridge');
          continue;
        }
        if (tag === 'eoc' || tag === 'end_of_chorus' || tag === 'eov' || tag === 'end_of_verse' || tag === 'eob' || tag === 'end_of_bridge') {
          continue;
        }
      }

      // Bracketed section headers like [Chorus] or [Verse 1]
      const secBracket = trimmed.match(SECTION_HEADER_REGEX);
      if (secBracket && !parseChord(secBracket[1])) {
        startSection(secBracket[1], classifySectionType(secBracket[1]));
        continue;
      }

      // Instrument cue line like [Guitar: Strum 16ths]
      const inlineInst = trimmed.match(/^\[(guitar|acoustic|vocals?|bass|keys|piano|drums?|band)\s*:\s*(.+)\]$/i);
      if (inlineInst) {
        currentSection.notes.push({
          instrument: normalizeInstrument(inlineInst[1]),
          text: inlineInst[2].trim()
        });
        continue;
      }

      if (!trimmed) {
        if (currentSection.lines.length > 0 && currentSection.lines[currentSection.lines.length - 1].type !== 'empty') {
          currentSection.lines.push({ type: 'empty', tokens: [] });
        }
        continue;
      }

      // Parse inline [Chord]lyric segments into renderable word/syllable clusters
      const segments = parseChordLyricLine(rawLine, uniqueChordsSet);
      const hasLyrics = segments.some((s) => s.lyric.trim().length > 0);
      currentSection.lines.push({
        type: hasLyrics ? 'lyric' : 'chords-only',
        segments
      });
    }

    pushSectionIfNonEmpty();

    if (sections.length === 0) {
      sections.push({
        id: 'sec-1',
        label: 'Verse 1',
        type: 'verse',
        lines: [],
        notes: []
      });
    }

    return {
      meta,
      sections,
      globalNotes,
      uniqueChords: Array.from(uniqueChordsSet)
    };
  }

  function normalizeInstrument(raw) {
    const r = (raw || '').toLowerCase();
    if (r.startsWith('guit') || r.startsWith('acous')) return 'guitar';
    if (r.startsWith('voc')) return 'vocals';
    if (r.startsWith('bas')) return 'bass';
    if (r.startsWith('key') || r.startsWith('pian')) return 'keys';
    if (r.startsWith('drum')) return 'drums';
    return 'all';
  }

  function classifySectionType(label) {
    const l = (label || '').toLowerCase();
    if (l.includes('chorus') || l.includes('hook')) return 'chorus';
    if (l.includes('bridge')) return 'bridge';
    if (l.includes('intro') || l.includes('outro') || l.includes('inst') || l.includes('solo') || l.includes('turn')) return 'instrumental';
    return 'verse';
  }

  /**
   * Break a single ChordPro line into [{ chord, lyric }] pairs AND word-grouped clusters
   * so chords never split words awkwardly on stage wrap.
   */
  function parseChordLyricLine(line, uniqueChordsSet) {
    const parts = line.split(/(\[[^\]]+\])/g);
    const rawPairs = [];
    let pendingChord = null;

    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('[') && part.endsWith(']')) {
        const inner = part.slice(1, -1).trim();
        if (pendingChord !== null) {
          rawPairs.push({ chord: pendingChord, lyric: '' });
        }
        pendingChord = inner;
        if (parseChord(inner) && inner !== 'N.C.') {
          uniqueChordsSet.add(inner);
        }
      } else {
        rawPairs.push({ chord: pendingChord, lyric: part });
        pendingChord = null;
      }
    }
    if (pendingChord !== null) {
      rawPairs.push({ chord: pendingChord, lyric: '' });
    }
    return rawPairs;
  }

  /**
   * Build final SongBookPro-ready `.pro` file text with optional transposition or capo-shape bake-in
   */
  function exportToSongBookPro(parsedDoc, options = {}) {
    const {
      targetKey = parsedDoc.meta.key,
      capo = parsedDoc.meta.capo,
      transposeSemitones = 0,
      useFlats = false,
      bakeCapoShapes = false,
      customFormLabels = null,
      instrumentFilter = 'all'
    } = options;

    const shift = bakeCapoShapes ? transposeSemitones - capo : transposeSemitones;
    const lines = [];

    lines.push(`{title: ${parsedDoc.meta.title}}`);
    lines.push(`{artist: ${parsedDoc.meta.artist}}`);
    lines.push(`{key: ${targetKey}}`);
    if (capo > 0) {
      lines.push(`{capo: ${capo}}`);
    }
    if (parsedDoc.meta.tempo) {
      lines.push(`{tempo: ${parsedDoc.meta.tempo}}`);
    }
    if (parsedDoc.meta.time) {
      lines.push(`{time: ${parsedDoc.meta.time}}`);
    }
    lines.push('');

    // Global notes matching filter
    for (const n of parsedDoc.globalNotes) {
      if (instrumentFilter === 'all' || n.instrument === 'all' || n.instrument === instrumentFilter) {
        const prefix = n.instrument !== 'all' ? `${n.instrument.toUpperCase()}: ` : '';
        lines.push(`{c: ${prefix}${n.text}}`);
      }
    }

    // Order sections according to custom song form if active
    let orderedSections = parsedDoc.sections;
    if (Array.isArray(customFormLabels) && customFormLabels.length > 0) {
      orderedSections = customFormLabels
        .map((idOrLabel) =>
          parsedDoc.sections.find((s) => s.id === idOrLabel || s.label === idOrLabel)
        )
        .filter(Boolean);
    }

    for (const sec of orderedSections) {
      lines.push(`{c: ${sec.label}}`);
      for (const n of sec.notes) {
        if (instrumentFilter === 'all' || n.instrument === 'all' || n.instrument === instrumentFilter) {
          const prefix = n.instrument !== 'all' ? `${n.instrument.toUpperCase()}: ` : '';
          lines.push(`{c: ${prefix}${n.text}}`);
        }
      }
      for (const l of sec.lines) {
        if (l.type === 'empty') {
          lines.push('');
          continue;
        }
        let built = '';
        for (const seg of l.segments) {
          if (seg.chord) {
            const shifted = shift !== 0 ? transposeChord(seg.chord, shift, useFlats) : seg.chord;
            built += `[${shifted}]`;
          }
          if (seg.lyric) {
            built += seg.lyric;
          } else if (seg.chord && l.type === 'chords-only') {
            built += '   ';
          }
        }
        lines.push(built.trimEnd());
      }
      lines.push('');
    }

    return lines.join('\n').trim() + '\n';
  }

  global.ChordEngine = {
    ALL_MAJOR_KEYS,
    NOTES_SHARP,
    NOTES_FLAT,
    parseNoteSemitone,
    semitoneToNote,
    shouldUseFlats,
    parseChord,
    transposeChord,
    formatChordVoicing,
    getKeyPalette,
    recommendCapoPositions,
    isChordLine,
    convertRawToChordPro,
    extractPdfToChordPro,
    parseChordProDocument,
    exportToSongBookPro
  };
})(window);
