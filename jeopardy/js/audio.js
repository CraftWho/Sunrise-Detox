// Sunrise Detox Jeopardy - audio.
//
// Every moment in the game is an EVENT (select, gameStart, correct, ...).
// Each event plays whichever SOUND is assigned to it. Assignments are chosen on
// sound-test.html and saved in this browser; DEFAULTS below are used until then.
//
// To add your own sound: put the file in audio/ and add a line to FILE_SOUNDS.
// Classic <script> (no modules) so the game also works when opened from a folder.
const SDAudio = (() => {

    // ---------------- 1. SOUND LIBRARY ----------------
    // Real recordings. id -> [label, file]
    const FILE_SOUNDS = {
        'file-theme':        ['Think music (30 seconds)',     'audio/think-music.wav'],
        'file-daily-double': ['Daily Double sparkle',         'audio/daily-double.wav'],
        'file-times-up':     ['Time\'s up beeps',             'audio/times-up.wav'],
        'file-correct':      ['Vibraphone bell',              'audio/correct.wav'],
        'file-wrong':        ['Trumpet "wah-wah"',            'audio/wrong.mp3'],
        'file-win':          ['Win jingle',                   'audio/win.mp3']
    };

    // Which sounds each event may use. 'files' = only recordings (long / pausable).
    // id -> { label, when, kind, def }
    const EVENTS = {
        intro:       { label: 'Intro',            when: 'Sunrise animation on the first screen',              kind: 'any',   def: 'synth-sunrise' },
        click:       { label: 'Button click',     when: 'Toggling TV / Mobile (stays on the same screen)',    kind: 'any',   def: 'synth-tick' },
        select:      { label: 'Menu choice',      when: 'A choice that leads to ANOTHER selection screen',    kind: 'any',   def: 'synth-ding' },
        gameStart:   { label: 'Game start',       when: 'Choosing a category set and the BOARD appears',      kind: 'any',   def: 'synth-flourish' },
        tile:        { label: 'Tile opened',      when: 'Tapping a $ tile and the question appears',          kind: 'any',   def: 'synth-double-ding' },
        dailyDouble: { label: 'Daily Double',     when: 'A Daily Double tile is picked',                      kind: 'files', def: 'file-daily-double' },
        theme:       { label: 'Think music',      when: 'Plays while the question timer runs',                kind: 'files', def: 'file-theme' },
        timesUp:     { label: 'Time\'s up',       when: 'The timer reaches zero',                             kind: 'files', def: 'file-times-up' },
        correct:     { label: 'Correct',          when: 'Host taps CORRECT (or a steal is correct)',          kind: 'any',   def: 'file-correct' },
        wrong:       { label: 'Wrong',            when: 'Host taps WRONG (or a steal is wrong)',              kind: 'any',   def: 'file-wrong' },
        buzzOpen:    { label: 'Buzzers open',  when: 'Survey Showdown: host opens the face-off buzzers',         kind: 'any',   def: 'synth-buzz-open' },
        buzzIn:      { label: 'Buzzer press',   when: 'Survey Showdown: a player buzzes in first',             kind: 'any',   def: 'synth-buzz-in' },
        reveal:      { label: 'Survey answer', when: 'Survey Showdown: an answer is revealed on the board',     kind: 'any',   def: 'synth-feud-ding' },
        strike:      { label: 'Strike (X)',     when: 'Survey Showdown: wrong answer buzzer',                  kind: 'any',   def: 'synth-buzzer' },
        bank:        { label: 'Round points',   when: 'Survey Showdown: a team wins the round points',         kind: 'any',   def: 'synth-bank' },
        roundStart:  { label: 'New round',      when: 'Survey Showdown: a new question appears',               kind: 'any',   def: 'synth-flourish' },
        stealChance: { label: 'Steal chance',   when: 'Survey Showdown: 3 strikes, the other team may steal',  kind: 'any',   def: 'synth-suspense' },
        pause:       { label: 'Pause',           when: 'Host taps PAUSE on the question timer',                 kind: 'any',   def: 'synth-pause' },
        resume:      { label: 'Play (resume)',    when: 'Host taps RESUME on the question timer',                kind: 'any',   def: 'synth-play' },
        steal:       { label: 'Steal',            when: 'A team starts a steal',                              kind: 'any',   def: 'synth-steal' },
        win:         { label: 'Winner',           when: 'The last question is done and a winner is shown',    kind: 'any',   def: 'file-win' }
    };

    const MAP_KEY = 'sdj-sounds-v1';
    const VOL_KEY = 'sdj-volume';

    // ---------------- 2. STATE ----------------
    let ctx = null, master = null;
    let volume = 0.8;
    let mapping = {};
    try { mapping = JSON.parse(localStorage.getItem(MAP_KEY) || '{}'); } catch (e) {}
    try { const v = parseFloat(localStorage.getItem(VOL_KEY)); if (!isNaN(v)) volume = Math.min(1, Math.max(0, v)); } catch (e) {}

    const clips = {};
    const broken = {};
    Object.keys(FILE_SOUNDS).forEach(id => {
        const a = new Audio(FILE_SOUNDS[id][1]);
        a.preload = 'auto';
        a.addEventListener('error', () => { broken[id] = true; });
        clips[id] = a;
    });

    function applyVolume() {
        Object.values(clips).forEach(a => { a.volume = volume; });
        if (master) master.gain.value = volume;
    }
    applyVolume();

    function ensureCtx() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
            master = ctx.createGain();
            master.connect(ctx.destination);
            applyVolume();
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    // Call from a user tap: unlocks audio on iPads/phones and desktop browsers.
    function unlock() {
        ensureCtx();
        Object.values(clips).forEach(a => {
            const v = a.volume;
            a.volume = 0;
            const p = a.play();
            if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; a.volume = v; }).catch(() => { a.volume = v; });
        });
    }

    // ---------------- 3. SYNTH BUILDING BLOCKS ----------------
    // Everything fades in/out so there are no clicks, pops or buzz.
    const N = { C4: 261.63, E4: 329.63, G4: 392.0, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, B5: 987.77, C6: 1046.5, E6: 1318.5, G6: 1568.0 };

    function bell(freq, start, dur, vol) {
        const c = ensureCtx(); if (!c) return;
        const t = c.currentTime + start;
        [[1, 1], [2, 0.35], [3, 0.12], [4.2, 0.06]].forEach(([mult, amp], i) => {
            const o = c.createOscillator(), g = c.createGain();
            o.type = 'sine'; o.frequency.value = freq * mult;
            const d = dur / (1 + i * 0.7);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, t + d);
            o.connect(g); g.connect(master);
            o.start(t); o.stop(t + d + 0.05);
        });
    }
    function womp(freq, start, dur, vol) {
        const c = ensureCtx(); if (!c) return;
        const t = c.currentTime + start;
        const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(freq * 0.9, t + dur);
        f.type = 'lowpass'; f.frequency.value = 700;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f); f.connect(g); g.connect(master);
        o.start(t); o.stop(t + dur + 0.05);
    }
    function pad(freq, start, dur, vol) {
        const c = ensureCtx(); if (!c) return;
        const t = c.currentTime + start;
        [-3, 3].forEach(cents => {
            const o = c.createOscillator(), g = c.createGain();
            o.type = 'sine'; o.frequency.value = freq; o.detune.value = cents;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g); g.connect(master);
            o.start(t); o.stop(t + dur + 0.05);
        });
    }


    // ---------------- 3b. CELEBRATION SOUNDS (win screen) ----------------
    // All original, made from simple tones and noise. Nothing here is a recording.
    let noiseBuffer = null;
    function noise() {
        if (!noiseBuffer) {
            noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
            const d = noiseBuffer.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        return noiseBuffer;
    }
    // A short burst of filtered noise (snare, clap, boom, crackle, cymbal).
    function hit(out, t, dur, type, freq, q, vol) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g); g.connect(out);
        s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    }
    // One musical note with a soft attack and a smooth fade.
    function tone(out, type, freq, t, dur, vol, lowpass) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = freq;
        let node = o;
        if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; o.connect(f); node = f; }
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        node.connect(g); g.connect(out);
        o.start(t); o.stop(t + dur + 0.05);
    }
    function sweep(out, type, f1, f2, t, dur, vol) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f1, t);
        o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur / 3));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + dur + 0.05);
    }
    function crash(out, t, vol) {
        hit(out, t, 2.2, 'highpass', 5500, 0.5, vol);
        hit(out, t, 1.2, 'bandpass', 8000, 0.6, vol * 0.7);
    }

    // Snare drumroll that speeds up, ending with a cymbal crash at 1.95 seconds.
    function drumroll(out) {
        if (!ensureCtx()) return;
        const t0 = ctx.currentTime + 0.05;
        let t = 0, gap = 0.13;
        while (t < 1.9) {
            hit(out, t0 + t, 0.12, 'bandpass', 1900, 0.8, 0.05 + 0.13 * (t / 1.9));
            t += gap; gap = Math.max(0.042, gap * 0.93);
        }
        tone(out, 'sine', 55, t0 + 1.95, 0.9, 0.3);
        crash(out, t0 + 1.95, 0.22);
    }

    // Applause: a swell of crowd noise plus lots of little claps.
    function cheer(out, delay) {
        if (!ensureCtx()) return;
        const t = ctx.currentTime + (delay || 0);
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise(); s.loop = true; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.4;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.1, t + 0.5);
        g.gain.linearRampToValueAtTime(0.08, t + 2.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
        s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 4.3);
        for (let i = 0; i < 70; i++) {
            const when = t + Math.random() * 3.6;
            const fade = 1 - Math.max(0, (when - t - 2.2) / 1.6);
            hit(out, when, 0.035, 'bandpass', 1200 + Math.random() * 2200, 1.3, 0.16 * fade);
        }
        // a few crowd "whoo" glides
        [0.15, 0.7, 1.3].forEach((d, i) => sweep(out, 'sawtooth', 380 + i * 60, 760 + i * 90, t + d, 0.55, 0.012));
    }

    // Firework: rising whistle, big boom, then crackle. Panned left or right at random.
    function firework(out, delay) {
        if (!ensureCtx()) return;
        const t = ctx.currentTime + (delay || 0);
        let dest = out;
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.4 - 0.7; p.connect(out); dest = p; }
        sweep(dest, 'sine', 500, 2300, t, 0.5, 0.05);
        const b = t + 0.52;
        hit(dest, b, 0.9, 'lowpass', 520, 0.7, 0.55);
        sweep(dest, 'sine', 120, 32, b, 0.7, 0.5);
        hit(dest, b, 0.25, 'bandpass', 2500, 0.8, 0.25);
        for (let i = 0; i < 9; i++) hit(dest, b + 0.12 + Math.random() * 0.9, 0.05, 'highpass', 3500 + Math.random() * 3000, 1, 0.1);
    }

    // Game-show buzzer: two slightly clashing low tones.
    function buzzer() {
        if (!ensureCtx()) return;
        const t = ctx.currentTime + 0.01;
        tone(master, 'sawtooth', 110, t, 0.9, 0.2, 1000);
        tone(master, 'square', 116.5, t, 0.9, 0.09, 800);
        tone(master, 'sawtooth', 55, t, 0.9, 0.16, 400);
    }
    // A player hits the buzzer. Team 1 and team 2 get slightly different pitches.
    function buzzin(team) {
        if (!ensureCtx()) return;
        const t = ctx.currentTime + 0.005, up = team ? 1.26 : 1;
        sweep(master, 'square', 420 * up, 760 * up, t, 0.16, 0.12);
        tone(master, 'sawtooth', 210 * up, t, 0.18, 0.08, 1200);
        bell(N.E6 * up, 0.12, 0.7, 0.1);
    }
    // Coins and a bell.
    function chaching() {
        if (!ensureCtx()) return;
        const t = ctx.currentTime + 0.01;
        for (let i = 0; i < 7; i++) bell(1500 + (i % 4) * 260, i * 0.055, 0.35, 0.05);
        hit(master, t, 0.05, 'highpass', 6000, 1, 0.1);
        bell(N.C6, 0.42, 1.2, 0.1); bell(N.E6, 0.42, 1.2, 0.08); bell(N.G6, 0.42, 1.2, 0.06);
    }
    // A rising swell that says "something is about to happen".
    function suspense() {
        if (!ensureCtx()) return;
        const t = ctx.currentTime + 0.01;
        sweep(master, 'sawtooth', 90, 200, t, 1.1, 0.07);
        sweep(master, 'triangle', 180, 400, t, 1.1, 0.1);
        for (let i = 0; i < 8; i++) hit(master, t + i * 0.14, 0.08, 'bandpass', 1500, 1, 0.04 + i * 0.01);
        bell(N.G5, 1.05, 0.9, 0.09);
    }

    // The winner song: 8 bars in C major, 132 beats per minute, about 14.5 seconds.
    const MUSIC_BPM = 132, MUSIC_BEATS = 32;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    // [midi note, start beat, length in beats]
    const LEAD = [
        [76,0,.5],[79,.5,.5],[84,1,1],[79,2,.5],[76,2.5,.5],[79,3,1],
        [81,4,.5],[81,4.5,.5],[84,5,1],[81,6,.5],[77,6.5,.5],[81,7,1],
        [83,8,.5],[86,8.5,.5],[91,9,1],[86,10,.5],[83,10.5,.5],[86,11,1],
        [84,12,1],[79,13,.5],[84,13.5,.5],[88,14,2],
        [81,16,.5],[84,16.5,.5],[88,17,1],[84,18,.5],[81,18.5,.5],[84,19,1],
        [84,20,.5],[81,20.5,.5],[77,21,1],[81,22,.5],[84,22.5,.5],[89,23,1],
        [86,24,.5],[83,24.5,.5],[79,25,.5],[83,25.5,.5],[86,26,1],[91,27,1],
        [88,28,1],[84,29,.5],[79,29.5,.5],[84,30,2]
    ];
    const BARS = [  // bass note, chord tones for the sparkly arpeggio
        [36, [60, 64, 67]], [41, [60, 65, 69]], [43, [62, 67, 71]], [36, [60, 64, 67]],
        [45, [60, 64, 69]], [41, [60, 65, 69]], [43, [62, 67, 71]], [36, [60, 64, 67]]
    ];
    function scheduleMusicLoop(out, t0) {
        const beat = 60 / MUSIC_BPM;
        LEAD.forEach(([m, b, len]) => {
            tone(out, 'sawtooth', hz(m), t0 + b * beat, len * beat * 0.95, 0.04, 2600);
            tone(out, 'sine', hz(m + 12), t0 + b * beat, len * beat * 0.7, 0.02);
        });
        BARS.forEach(([bass, chord], bar) => {
            const b0 = bar * 4;
            [0, 2].forEach(k => tone(out, 'triangle', hz(bass), t0 + (b0 + k) * beat, beat * 1.7, 0.2, 450));
            for (let i = 0; i < 8; i++) tone(out, 'sine', hz(chord[i % 3] + 12), t0 + (b0 + i / 2) * beat, beat * 0.45, 0.028);
            [0, 2].forEach(k => {                                   // kick
                const t = t0 + (b0 + k) * beat;
                sweep(out, 'sine', 150, 45, t, 0.16, 0.34);
            });
            [1, 3].forEach(k => hit(out, t0 + (b0 + k) * beat, 0.13, 'bandpass', 1900, 0.8, 0.12));   // snare
            for (let i = 0; i < 8; i++) hit(out, t0 + (b0 + i / 2 + 0.25) * beat, 0.04, 'highpass', 7000, 0.7, 0.03);  // hats
        });
        crash(out, t0, 0.07);
    }
    function playMusicOnce() { if (ensureCtx()) scheduleMusicLoop(master, ctx.currentTime + 0.05); }

    // Everything the win screen plays goes through one "bus" so Play Again can silence it instantly.
    let celeb = null;
    function celebBus() {
        if (!ensureCtx()) return null;
        if (!celeb) { const g = ctx.createGain(); g.gain.value = 1; g.connect(master); celeb = { bus: g, timer: null, music: false }; }
        return celeb.bus;
    }
    function startWinMusic() {
        const bus = celebBus(); if (!bus || celeb.music) return;
        celeb.music = true;
        const loop = MUSIC_BEATS * 60 / MUSIC_BPM;
        let next = ctx.currentTime + 0.05;
        const fill = () => { while (celeb && celeb.music && next < ctx.currentTime + 6) { scheduleMusicLoop(bus, next); next += loop; } };
        celeb.timer = setInterval(fill, 1500);
        fill();
    }
    function stopWinMusic() {
        if (!celeb) return;
        const c = celeb; celeb = null;
        clearInterval(c.timer); c.music = false;
        try {
            c.bus.gain.cancelScheduledValues(ctx.currentTime);
            c.bus.gain.setValueAtTime(c.bus.gain.value, ctx.currentTime);
            c.bus.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
        } catch (e) {}
        setTimeout(() => { try { c.bus.disconnect(); } catch (e) {} }, 400);
    }

    // id -> [label, play function]
    const SYNTH_SOUNDS = {
        'synth-tick':        ['Soft tick',                    () => bell(N.G6, 0, 0.12, 0.04)],
        'synth-ding':        ['Single ding',                  () => bell(N.G6, 0, 0.45, 0.07)],
        'synth-double-ding': ['Double ding (up)',             () => { bell(N.E5, 0, 0.35, 0.09); bell(N.G5, 0.09, 0.5, 0.09); }],
        'synth-chime3':      ['Rising 3-note chime',          () => { bell(N.C5, 0, 0.7, 0.1); bell(N.E5, 0.11, 0.7, 0.1); bell(N.G5, 0.22, 1.1, 0.12); }],
        'synth-flourish':    ['Start flourish (4-note run)',  () => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => bell(f, i * 0.09, 0.9, 0.1)); bell(N.E6, 0.4, 1.4, 0.09); }],
        'synth-sunrise':     ['Sunrise pad (slow, warm)',     () => [N.C4, N.G4, N.C5, N.E5, N.D5].forEach((f, i) => pad(f, i * 0.45, 5, 0.05))],
        'synth-steal':       ['Steal "ba-ding"',              () => { bell(N.E5, 0, 0.35, 0.1); bell(N.B5, 0.1, 0.6, 0.12); }],
        'synth-wrong':       ['Soft "wom-womp"',              () => { womp(233, 0, 0.45, 0.22); womp(196, 0.38, 0.8, 0.22); }],
        'synth-buzz-open':   ['Buzzers open (soft double ping)', () => { bell(N.C6, 0, 0.25, 0.07); bell(N.G6, 0.12, 0.45, 0.08); }],
        'synth-buzz-in':     ['Buzz-in ("BZZT-ding")',        () => buzzin(0)],
        'synth-feud-ding':   ['Survey "ding-ding"',           () => { bell(N.E6, 0, 0.5, 0.11); bell(N.G6, 0.09, 0.9, 0.11); bell(N.C6, 0.09, 1.0, 0.07); }],
        'synth-buzzer':      ['Wrong-answer buzzer',          () => buzzer()],
        'synth-bank':        ['Cha-ching (round won)',        () => chaching()],
        'synth-suspense':    ['Suspense rise (steal chance)', () => suspense()],
        'synth-pause':       ['Pause (two notes down)',       () => { bell(N.G5, 0, 0.3, 0.09); bell(N.C5, 0.1, 0.5, 0.09); }],
        'synth-play':        ['Play (two notes up)',          () => { bell(N.C5, 0, 0.3, 0.09); bell(N.G5, 0.1, 0.5, 0.09); }],
        'synth-drumroll':    ['Drumroll + cymbal crash',      () => drumroll(master)],
        'synth-cheer':       ['Cheering crowd',               () => cheer(master)],
        'synth-firework':    ['Firework (whistle, boom, crackle)', () => firework(master)],
        'synth-winner-music':['Winner song (one time through)', () => playMusicOnce()],
        'synth-fanfare':     ['Little fanfare',               () => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => bell(f, i * 0.16, 1.0, 0.12)); [N.C5, N.E5, N.G5, N.C6].forEach(f => bell(f, 0.75, 2.0, 0.09)); }]
    };

    // ---------------- 4. PLAYING ----------------
    function playClip(id) {
        const a = clips[id]; if (!a) return;
        try { a.currentTime = 0; } catch (e) {}
        a.volume = volume;
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
    }
    function stopClip(id) {
        const a = clips[id]; if (!a) return;
        a.pause();
        try { a.currentTime = 0; } catch (e) {}
    }
    function stopAll() { Object.keys(clips).forEach(stopClip); stopWinMusic(); }

    function playSound(id) {
        if (!id || id === 'none') return;
        if (SYNTH_SOUNDS[id]) { SYNTH_SOUNDS[id][1](); return; }
        if (clips[id]) { if (!broken[id]) playClip(id); }
    }

    function soundFor(ev) {
        const id = mapping[ev];
        const valid = id === 'none' || SYNTH_SOUNDS[id] || FILE_SOUNDS[id];
        return valid ? id : EVENTS[ev].def;
    }
    function trigger(ev) { playSound(soundFor(ev)); }

    // ---------------- 5. PUBLIC API ----------------
    return {
        unlock,
        EVENTS, FILE_SOUNDS, SYNTH_SOUNDS,
        getVolume() { return volume; },
        setVolume(v) {
            volume = Math.min(1, Math.max(0, v));
            try { localStorage.setItem(VOL_KEY, String(volume)); } catch (e) {}
            applyVolume();
        },
        getSound: soundFor,
        setSound(ev, id) { mapping[ev] = id; try { localStorage.setItem(MAP_KEY, JSON.stringify(mapping)); } catch (e) {} },
        resetSounds() { mapping = {}; try { localStorage.removeItem(MAP_KEY); } catch (e) {} },
        playSound,                 // play any sound by id (used by the audition page)
        preview(ev) { stopAll(); trigger(ev); },
        stopAll,

        // Game events
        intro()       { trigger('intro'); },
        click()       { trigger('click'); },
        select()      { trigger('select'); },
        gameStart()   { trigger('gameStart'); },
        tile()        { trigger('tile'); },
        dailyDouble() { stopClip(soundFor('theme')); trigger('dailyDouble'); },
        correct()     { trigger('correct'); },
        wrong()       { trigger('wrong'); },
        steal()       { trigger('steal'); },
        buzzOpen()    { trigger('buzzOpen'); },
        buzzIn(team)  { const id = soundFor('buzzIn'); if (id === 'synth-buzz-in') buzzin(team || 0); else playSound(id); },
        reveal()      { trigger('reveal'); },
        strike()      { trigger('strike'); },
        bank()        { trigger('bank'); },
        roundStart()  { trigger('roundStart'); },
        stealChance() { trigger('stealChance'); },
        pause()       { trigger('pause'); },
        resume()      { trigger('resume'); },
        timesUp()     { stopClip(soundFor('theme')); trigger('timesUp'); },
        win()         { setTimeout(() => trigger('win'), 1200); },   // after the final "correct" sound

        // Win screen (see js/win.js)
        winDrumroll() { const b = celebBus(); if (b) drumroll(b); },
        winReveal()   { const b = celebBus(); if (b) { crash(b, ctx.currentTime + 0.02, 0.2); cheer(b, 0.1); } trigger('win'); },
        firework()    { const b = celebBus(); if (b) firework(b); },
        startWinMusic, stopWinMusic,
        winMusicOn()  { return !!(celeb && celeb.music); },

        // Think music follows the question timer (must be a recording).
        startTheme()  { const id = soundFor('theme'); if (clips[id]) playClip(id); },
        pauseTheme()  { const id = soundFor('theme'); if (clips[id]) clips[id].pause(); },
        resumeTheme() { const id = soundFor('theme'); if (clips[id] && !broken[id]) { const p = clips[id].play(); if (p && p.catch) p.catch(() => {}); } },
        stopTheme()   { const id = soundFor('theme'); if (clips[id]) stopClip(id); }
    };
})();
