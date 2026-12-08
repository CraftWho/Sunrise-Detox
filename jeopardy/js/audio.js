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
    function stopAll() { Object.keys(clips).forEach(stopClip); }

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
        timesUp()     { stopClip(soundFor('theme')); trigger('timesUp'); },
        win()         { setTimeout(() => trigger('win'), 1200); },   // after the final "correct" sound

        // Think music follows the question timer (must be a recording).
        startTheme()  { const id = soundFor('theme'); if (clips[id]) playClip(id); },
        pauseTheme()  { const id = soundFor('theme'); if (clips[id]) clips[id].pause(); },
        resumeTheme() { const id = soundFor('theme'); if (clips[id] && !broken[id]) { const p = clips[id].play(); if (p && p.catch) p.catch(() => {}); } },
        stopTheme()   { const id = soundFor('theme'); if (clips[id]) stopClip(id); }
    };
})();
