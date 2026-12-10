// Sunrise Survey Showdown - Host Edition. Game logic.
// Needs: js/feud-questions.js, js/audio.js (SDAudio), js/win.js (SDWin), and game.js's showScreen / setMode.
//
// One round, like the TV show:
//   buzz    - host taps SHOW THE QUESTION (it stays hidden until then), reads it, and OPENS THE BUZZERS. One player from each team taps their BUZZ
//             button (or presses Z / M on a keyboard). The first one wins the buzz.
//   fo1     - that team gives an answer (tap it on the board, or NOT ON THE BOARD).
//             #1 answer wins the face-off right away.
//   fo2     - the other team answers. The higher-ranked answer wins the face-off.
//             If neither answer is on the board, buzz again.
//   decide  - the face-off winner chooses PLAY or PASS.
//   play    - the team in control names answers. 3 strikes -> steal.
//   steal   - the other team gets ONE guess to steal all the round points.
//   done    - points awarded; reveal the rest; next round.
// If the game ends in a tie, a tiebreaker round is played.
// Then the leading team plays FAST MONEY: two players, 5 quick questions each against a countdown,
// answers are revealed afterwards, and together they need 200 points.
const FD = (() => {
    const $ = id => document.getElementById(id);
    const HUES = [18, 100, 142, 174, 200, 220, 240, 262, 290, 320];   // Jeopardy-style: a new color each game
    const MAX_TIEBREAKERS = 3;
    let G = null;          // the running game
    let history = [];      // snapshots for UNDO
    let FM = null;         // Fast Money state (null when not playing it)

    // Answer clock: counts down while a team is on the spot to answer. At zero it sounds TIME'S UP,
    // and the host decides what happens (usually a strike). Chosen on the setup screen; 0 = off.
    const CLOCK_KEY = 'sdj-fd-clock';
    let clockSecs = 15;
    try { const v = parseInt(localStorage.getItem(CLOCK_KEY)); if ([0, 5, 10, 15].includes(v)) clockSecs = v; } catch (e) {}
    let clockTimer = null, clockKey = '';
    function setClock(n) {
        clockSecs = n;
        try { localStorage.setItem(CLOCK_KEY, String(n)); } catch (e) {}
        SDAudio.click();
        drawClockButtons();
    }
    function drawClockButtons() {
        [0, 5, 10, 15].forEach(n => { const b = $('fd-clock-' + n); if (b) b.classList.toggle('opt-on', n === clockSecs); });
    }
    function stopClock() {
        clearInterval(clockTimer); clockTimer = null; clockKey = '';
        const c = $('fd-clock'); if (c) c.classList.remove('on', 'up');
    }
    // Called after every redraw. Restarts the clock whenever it becomes someone's turn to answer.
    function syncClock() {
        const r = G && G.r;
        const answering = r && ['fo1', 'fo2', 'play', 'steal'].includes(r.phase) && clockSecs > 0 && !FM;
        if (!answering) { stopClock(); return; }
        const key = [G.roundIdx, r.phase, r.revealed.filter(v => v !== 'no').length, r.strikes, r.fo ? r.fo.first : ''].join('|');
        if (key === clockKey) return;                       // same turn: let it keep running
        stopClock(); clockKey = key;
        const c = $('fd-clock'), bar = c.querySelector('i'), txt = c.querySelector('span');
        c.classList.add('on'); c.classList.remove('up');
        let left = clockSecs;
        const draw = () => { bar.style.width = (left / clockSecs * 100) + '%'; txt.innerText = Math.ceil(left); c.classList.toggle('low', left <= 3); };
        draw();
        clockTimer = setInterval(() => {
            left = Math.max(0, left - 0.1); draw();
            if (left <= 0) {
                clearInterval(clockTimer); clockTimer = null;
                c.classList.add('up'); txt.innerText = "TIME'S UP!";
                SDAudio.timesUp();
            }
        }, 100);
    }

    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ---------- color theme ----------
    function newTheme() {
        const cur = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--fd-h')) || -1;
        let h; do { h = HUES[Math.floor(Math.random() * HUES.length)]; } while (h === cur);
        document.documentElement.style.setProperty('--fd-h', h);
    }

    // ---------- setup ----------
    function open() {
        drawClockButtons();
        renderSetList();
        showScreen('fd-setup-screen');
    }

    function renderSetList() {
        const list = $('fd-set-list');
        list.innerHTML = '';
        Object.keys(FEUD_SETS).forEach(key => {
            const btn = document.createElement('button');
            btn.className = 'menu-btn';
            btn.innerText = FEUD_SETS[key].title;
            btn.onclick = () => { SDAudio.gameStart(); fadeTo(() => startGame(key)); };
            list.appendChild(btn);
        });
    }

    function toggleKey() { document.body.classList.toggle('show-key'); SDAudio.click(); }

    function leaveGame() {
        stopClock();
        stopFastTimer();
        FM = null;
        $('fd-container').classList.remove('fm');
        SDWin.stop();
        SDAudio.stopAll();
    }

    function backToSetup() {
        leaveGame();
        SDAudio.select();
        open();
    }

    // ---------- game state ----------
    function startGame(setKey) {
        SDWin.preload();
        const set = FEUD_SETS[setKey];
        const clean = (v, d) => (v || '').trim().toUpperCase() || d;
        FM = null;
        G = {
            setKey, title: set.title, roundIdx: 0,
            baseRounds: set.rounds.length,
            rounds: set.rounds.slice(),
            tiebreakers: 0,
            names: [clean($('fd-name-0').value, 'TEAM 1'), clean($('fd-name-1').value, 'TEAM 2')],
            scores: [0, 0],
            r: null
        };
        history = [];
        newTheme();
        showScreen('');
        $('fd-container').style.display = 'flex';
        $('fd-container').classList.remove('fm');
        newRound(false);
    }

    const isTiebreak = () => G.roundIdx >= G.baseRounds;
    const mult = () => isTiebreak() ? 1 : ROUND_MULTIPLIERS[Math.min(G.roundIdx, ROUND_MULTIPLIERS.length - 1)];
    const roundData = () => G.rounds[G.roundIdx];
    const leader = () => G.scores[0] === G.scores[1] ? -1 : (G.scores[0] > G.scores[1] ? 0 : 1);

    function newRound(withSound) {
        const d = roundData();
        G.r = { revealed: d.a.map(() => 'no'), strikes: 0, bank: 0, control: null, phase: 'buzz', qShown: false, armed: false, winner: null, fo: null, note: '' };
        render();
    }

    function snapshot() {
        history.push(JSON.stringify({ roundIdx: G.roundIdx, rounds: G.rounds, tiebreakers: G.tiebreakers, scores: G.scores, r: G.r }));
        if (history.length > 80) history.shift();
    }
    function undo() {
        if (FM || !history.length) return;
        const s = JSON.parse(history.pop());
        G.roundIdx = s.roundIdx; G.rounds = s.rounds; G.tiebreakers = s.tiebreakers; G.scores = s.scores; G.r = s.r;
        SDAudio.click();
        render();
    }

    // ---------- face-off buzzers ----------
    function showQuestion() {
        const r = G.r;
        if (r.phase !== 'buzz' || r.qShown) return;
        snapshot();
        r.qShown = true;
        SDAudio.roundStart();
        render();
    }

    function openBuzzers() {
        if (G.r.phase !== 'buzz' || G.r.armed) return;
        if (!G.r.qShown) snapshot();
        G.r.qShown = true;                   // opening the buzzers also reveals the question
        G.r.armed = true; G.r.note = '';
        SDAudio.buzzOpen();
        render();
    }

    // A player hit their buzzer. First press wins; the other team is locked out.
    function buzz(team) {
        if (!G || FM) return;
        const r = G.r;
        if (r.phase !== 'buzz' || !r.armed) return;
        snapshot();
        SDAudio.buzzIn(team);
        r.fo = { first: team, firstRank: null, winner: null };
        r.phase = 'fo1'; r.armed = false; r.note = '';
        render();
        const card = $('fd-team-card-' + team);
        card.classList.remove('buzzed'); void card.offsetWidth; card.classList.add('buzzed');
    }

    // keyboard buzzers for a laptop: Z = team 1, M = team 2
    document.addEventListener('keydown', e => {
        if (!G || FM || e.repeat || $('fd-container').style.display !== 'flex') return;
        if (/^(input|textarea)$/i.test((e.target.tagName || ''))) return;
        const k = (e.key || '').toLowerCase();
        if (k === 'z') buzz(0); else if (k === 'm') buzz(1);
    });

    function faceoffWin(team) {
        G.r.fo.winner = team;
        G.r.phase = 'decide';
        setTimeout(() => SDAudio.select(), 250);
    }

    function revealOne(i) {
        const r = G.r;
        r.revealed[i] = 'yes';
        r.bank += roundData().a[i][1] * mult();
        SDAudio.reveal();
    }

    function tapSlot(i) {
        const r = G.r;
        if (FM || r.revealed[i] !== 'no') return;
        if (r.phase === 'buzz' || r.phase === 'decide') return;     // nobody is answering right now
        snapshot();

        if (r.phase === 'fo1') {
            revealOne(i);
            r.fo.firstRank = i;
            if (i === 0) faceoffWin(r.fo.first);                       // the #1 answer wins at once
            else r.phase = 'fo2';
            render(); return;
        }
        if (r.phase === 'fo2') {
            revealOne(i);
            const first = r.fo.first, second = 1 - first;
            // lower number = more popular answer. A miss by the first team counts as worst.
            const secondWins = r.fo.firstRank === 'miss' || i < r.fo.firstRank;
            faceoffWin(secondWins ? second : first);
            render(); return;
        }
        if (r.phase === 'done') {                                      // just showing it, no points
            r.revealed[i] = 'late';
            SDAudio.reveal(); render(); return;
        }
        revealOne(i);
        const allShown = r.revealed.every(v => v !== 'no');
        if (r.phase === 'steal') endRound(1 - r.control);              // the steal worked
        else if (r.phase === 'play' && allShown) endRound(r.control);  // cleared the board
        else render();
    }

    function notOnBoard() {                     // a face-off answer that is not on the board
        const r = G.r;
        if (r.phase !== 'fo1' && r.phase !== 'fo2') return;
        snapshot();
        SDAudio.strike();
        flashStrike(1);
        if (r.phase === 'fo1') {
            r.fo.firstRank = 'miss'; r.phase = 'fo2';
        } else if (r.fo.firstRank === 'miss') {                        // neither answer was on the board
            r.phase = 'buzz'; r.qShown = true; r.armed = false; r.fo = null; r.note = 'Neither answer was on the board. Read it again and open the buzzers!';
        } else {
            faceoffWin(r.fo.first);                                    // second team missed, first team keeps it
        }
        render();
    }

    function decide(play) {                     // face-off winner: PLAY or PASS
        snapshot();
        const w = G.r.fo.winner;
        G.r.control = play ? w : 1 - w;
        G.r.phase = 'play';
        SDAudio.select();
        render();
    }

    function strike() {
        const r = G.r;
        if (r.phase !== 'play' && r.phase !== 'steal') return;
        snapshot();
        SDAudio.strike();
        if (r.phase === 'steal') {              // steal missed
            flashStrike(1);
            endRound(r.control);
            return;
        }
        r.strikes++;
        flashStrike(r.strikes);
        if (r.strikes >= 3) { r.phase = 'steal'; setTimeout(() => SDAudio.stealChance(), 700); }
        render();
    }

    function endRound(team) {
        const r = G.r;
        r.phase = 'done'; r.winner = team;
        G.scores[team] += r.bank;
        setTimeout(() => SDAudio.bank(), 350);
        render();
    }

    function revealAll() {
        snapshot();
        G.r.revealed = G.r.revealed.map(v => v === 'no' ? 'late' : v);
        SDAudio.reveal();
        render();
    }

    // A tiebreaker round borrows a round from another survey.
    function addTiebreaker() {
        const others = Object.keys(FEUD_SETS).filter(k => k !== G.setKey);
        const used = new Set(G.rounds.map(rd => rd.q));
        const pool = [];
        others.forEach(k => FEUD_SETS[k].rounds.forEach(rd => { if (!used.has(rd.q)) pool.push(rd); }));
        if (!pool.length) return false;
        G.rounds.push(pool[Math.floor(Math.random() * pool.length)]);
        G.tiebreakers++;
        return true;
    }

    function nextRound() {
        const lastRound = G.roundIdx >= G.rounds.length - 1;
        if (lastRound) {
            if (G.scores[0] === G.scores[1] && G.tiebreakers < MAX_TIEBREAKERS) {
                snapshot();
                if (addTiebreaker()) { G.roundIdx++; newRound(true); return; }
            }
            if (leader() >= 0 && FAST_MONEY[G.setKey]) { startFast(leader()); return; }
            finish(); return;
        }
        snapshot();
        G.roundIdx++;
        newRound(true);
    }

    function finish(note) {
        stopClock();
        stopFastTimer();
        SDAudio.stopAll();
        const max = Math.max(...G.scores);
        const winners = G.names.filter((_, i) => G.scores[i] === max);
        SDWin.show(winners, G.names.map((name, i) => ({ name, score: G.scores[i] })), note || '');
    }

    function renameTeam(i, v) { G.names[i] = (v || '').trim().toUpperCase() || ('TEAM ' + (i + 1)); render(); }
    function setScore(i, v) { G.scores[i] = Math.max(0, parseInt(v) || 0); render(); }

    // ---------- drawing the main game ----------
    function flashStrike(n) {
        const el = $('fd-strike-flash');
        el.innerHTML = Array(n).fill('<span>&#10005;</span>').join('');
        el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    }

    function render() {
        const r = G.r, d = roundData(), m = mult();
        const nm = t => G.names[t];
        const tag = isTiebreak() ? '  ·  TIEBREAKER' : (m > 1 ? `  ·  ${m === 2 ? 'DOUBLE' : 'TRIPLE'} POINTS` : '');
        $('fd-round-info').innerText = `${G.title.toUpperCase()}  ·  ROUND ${Math.min(G.roundIdx + 1, G.baseRounds)} OF ${G.baseRounds}${tag}`;
        const qEl = $('fd-question');
        const hideQ = r.phase === 'buzz' && !r.armed && !r.qShown;
        qEl.classList.toggle('hidden-q', hideQ);
        qEl.innerHTML = hideQ ? `<span class="q-cover">&#10067; THE QUESTION IS HIDDEN</span><span class="q-key">${esc(d.q)}</span>` : esc(d.q);
        $('fd-bank').innerText = r.bank;
        $('fd-strikes').innerHTML = [0, 1, 2].map(i => `<span class="${i < r.strikes ? 'hit' : ''}">${i < r.strikes ? '&#10005;' : ''}</span>`).join('');
        $('fd-undo-btn').disabled = history.length === 0;

        // who is "up": answering the face-off, choosing play/pass, or in control
        let up = null, upTag = '';
        if (r.phase === 'fo1') { up = r.fo.first; upTag = 'BUZZED IN!'; }
        else if (r.phase === 'fo2') { up = 1 - r.fo.first; upTag = 'ANSWERING'; }
        else if (r.phase === 'decide') { up = r.fo.winner; upTag = 'WON FACE-OFF'; }
        else if (r.phase === 'play') { up = r.control; upTag = 'IN CONTROL'; }
        [0, 1].forEach(t => {
            $('fd-team-name-' + t).value = G.names[t];
            $('fd-team-score-' + t).value = G.scores[t];
            const card = $('fd-team-card-' + t);
            const stealing = r.phase === 'steal' && r.control === 1 - t;
            card.classList.toggle('active', up === t);
            card.classList.toggle('stealing', stealing);
            card.classList.toggle('won', r.phase === 'done' && r.winner === t);
            $('fd-ctl-' + t).innerText = stealing ? 'STEAL!' : (r.phase === 'done' && r.winner === t ? 'WON THE ROUND' : (up === t ? upTag : ''));
        });

        // answers: fill down the left column, then the right
        const board = $('fd-board');
        board.style.gridTemplateRows = `repeat(${Math.ceil(d.a.length / 2)}, 1fr)`;
        board.innerHTML = d.a.map(([text, pts], i) => {
            const st = r.revealed[i];
            return `<button class="slot ${st !== 'no' ? 'revealed' : ''} ${st === 'late' ? 'late' : ''}" onclick="FD.tapSlot(${i})" aria-label="Answer ${i + 1}">
                <span class="slot-inner">
                    <span class="slot-front"><b>${i + 1}</b><i class="slot-key">${esc(text)} · ${pts * m}</i></span>
                    <span class="slot-back"><em>${esc(text)}</em><b>${pts * m}</b></span>
                </span></button>`;
        }).join('');

        // prompt + buttons for the current phase
        let prompt = '', btns = '';
        const miss = `<button class="fd-btn fd-strike-btn" onclick="FD.notOnBoard()">&#10005; NOT ON THE BOARD</button>`;
        if (r.phase === 'buzz') {
            const note = r.note ? esc(r.note) + '<br>' : '';
            if (!r.armed) {
                prompt = note + 'FACE-OFF! One player from each team steps up. Ready? Opening the buzzers also reveals the question.';
                btns = `<button class="fd-btn fd-go-btn" onclick="FD.openBuzzers()">OPEN THE BUZZERS</button>`;
            } else {
                prompt = 'BUZZ IN! First one to buzz gets to answer.';
                btns = `<div class="fd-buzz-row">
                    <button class="fd-buzz fd-buzz-0" onpointerdown="FD.buzz(0)"><b>BUZZ!</b><span>${esc(nm(0))} &nbsp;·&nbsp; key Z</span></button>
                    <button class="fd-buzz fd-buzz-1" onpointerdown="FD.buzz(1)"><b>BUZZ!</b><span>${esc(nm(1))} &nbsp;·&nbsp; key M</span></button>
                </div>`;
            }
        } else if (r.phase === 'fo1') {
            prompt = `${esc(nm(r.fo.first))} buzzed in first! Give your answer: tap it on the board, or NOT ON THE BOARD.`;
            btns = miss;
        } else if (r.phase === 'fo2') {
            const second = 1 - r.fo.first;
            prompt = r.fo.firstRank === 'miss'
                ? `${esc(nm(second))}: your turn! Tap your answer, or NOT ON THE BOARD.`
                : `${esc(nm(second))}: can you beat it? A higher answer wins control.`;
            btns = miss;
        } else if (r.phase === 'decide') {
            prompt = `${esc(nm(r.fo.winner))} won the face-off! Play or pass?`;
            btns = `<button class="fd-btn fd-go-btn" onclick="FD.decide(true)">PLAY</button>
                    <button class="fd-btn fd-alt-btn" onclick="FD.decide(false)">PASS</button>`;
        } else if (r.phase === 'play') {
            prompt = `${esc(nm(r.control))}: name an answer! Tap it on the board if it is there.`;
            btns = `<button class="fd-btn fd-strike-btn" onclick="FD.strike()">&#10005; STRIKE</button>`;
        } else if (r.phase === 'steal') {
            prompt = `STEAL! ${esc(nm(1 - r.control))} gets ONE guess. Tap the answer if it is on the board.`;
            btns = `<button class="fd-btn fd-strike-btn" onclick="FD.strike()">&#10005; STEAL MISSED</button>`;
        } else {
            const lastRound = G.roundIdx >= G.rounds.length - 1;
            const tie = lastRound && G.scores[0] === G.scores[1] && G.tiebreakers < MAX_TIEBREAKERS;
            const fast = lastRound && !tie && leader() >= 0 && FAST_MONEY[G.setKey];
            prompt = `${esc(nm(r.winner))} wins ${r.bank} points!` + (tie ? '<br>It is a tie! Time for a tiebreaker.' : '') +
                     (fast ? `<br>${esc(nm(leader()))} wins the game and plays FAST MONEY!` : '');
            const anyLeft = r.revealed.some(v => v === 'no');
            btns = (anyLeft ? `<button class="fd-btn fd-alt-btn" onclick="FD.revealAll()">REVEAL ALL</button>` : '') +
                   `<button class="fd-btn fd-go-btn" onclick="FD.nextRound()">${tie ? 'TIEBREAKER' : (fast ? 'FAST MONEY' : (lastRound ? 'SEE THE WINNER' : 'NEXT ROUND'))} &rarr;</button>`;
        }
        $('fd-prompt').innerHTML = prompt;
        $('fd-controls').innerHTML = btns;
        syncClock();
    }

    // =====================================================================
    // FAST MONEY
    // phases: intro -> run (player 1) -> between -> run (player 2) -> revealintro -> reveal -> result
    // =====================================================================
    function startFast(team) {
        stopClock();
        SDAudio.stopAll();
        const qs = FAST_MONEY[G.setKey];
        FM = { team, qs, phase: 'intro', who: 0, qi: 0, ans: [[], []], left: 0, timer: null, pos: 0, total: 0, shown: [] };
        newTheme();
        $('fd-container').classList.add('fm');
        $('fd-undo-btn').disabled = true;
        $('fd-round-info').innerText = `${G.title.toUpperCase()}  ·  BONUS ROUND`;
        SDAudio.roundStart();
        renderFast();
    }

    function stopFastTimer() { if (FM && FM.timer) { clearInterval(FM.timer); FM.timer = null; } }

    function fmStart(who) {
        stopFastTimer();
        FM.who = who; FM.qi = 0; FM.phase = 'run';
        FM.left = FAST_SECONDS[who];
        SDAudio.buzzOpen();
        SDAudio.startTheme();
        FM.timer = setInterval(() => {
            FM.left = Math.max(0, FM.left - 0.1);
            const t = $('fm-timer');
            if (t) { t.innerText = Math.ceil(FM.left); t.classList.toggle('low', FM.left <= 5); }
            if (FM.left <= 0) fmEndTurn(true);
        }, 100);
        renderFast();
    }

    function fmEndTurn(timedOut) {
        stopFastTimer();
        SDAudio.stopTheme();
        if (timedOut) SDAudio.timesUp();
        for (let i = 0; i < FM.qs.length; i++) if (!FM.ans[FM.who][i]) FM.ans[FM.who][i] = { label: 'NO ANSWER', pts: 0, idx: null, none: true };
        FM.phase = FM.who === 0 ? 'between' : 'revealintro';
        renderFast();
    }

    function fmAnswer(idx, pts, label) {
        if (FM.phase !== 'run') return;
        FM.ans[FM.who][FM.qi] = { label, pts, idx, none: false };
        FM.qi++;
        SDAudio.click();
        if (FM.qi >= FM.qs.length) fmEndTurn(false); else renderFast();
    }
    function fmChip(i) {
        const a = FM.qs[FM.qi].a[i];
        if (FM.who === 1 && FM.ans[0][FM.qi] && FM.ans[0][FM.qi].idx === i) return;     // can't repeat player 1
        fmAnswer(i, a[1], a[0]);
    }
    function fmTyped() {
        const v = parseInt($('fm-pts').value);
        if (isNaN(v) || v < 0) return;
        const hit = FM.qs[FM.qi].a.findIndex((a, i) => a[1] === v && !(FM.who === 1 && FM.ans[0][FM.qi] && FM.ans[0][FM.qi].idx === i));
        fmAnswer(hit >= 0 ? hit : null, v, hit >= 0 ? FM.qs[FM.qi].a[hit][0] : 'ANSWER');
    }
    function fmPass() { fmAnswer(null, 0, 'NO ANSWER'); }
    function fmSame() { SDAudio.strike(); flashStrike(1); }                               // player 2 repeated an answer: X, try again
    function fmBack() {
        if (FM.phase !== 'run' || FM.qi === 0) return;
        FM.qi--; FM.ans[FM.who][FM.qi] = undefined;
        SDAudio.click(); renderFast();
    }

    // reveal: row by row, player 1 then player 2
    function fmRevealNext() {
        if (FM.phase === 'revealintro') { FM.phase = 'reveal'; FM.pos = 0; renderFast(); return; }
        if (FM.phase !== 'reveal' || FM.pos >= FM.qs.length * 2) return;
        const row = Math.floor(FM.pos / 2), who = FM.pos % 2, a = FM.ans[who][row];
        FM.shown.push(FM.pos);
        FM.total += a.pts;
        FM.pos++;
        if (a.pts > 0) SDAudio.reveal(); else { SDAudio.strike(); flashStrike(1); }
        if (FM.pos >= FM.qs.length * 2) {
            FM.phase = 'result';
            const jackpot = FM.total >= FAST_TARGET;
            setTimeout(() => jackpot ? SDAudio.bank() : SDAudio.stealChance(), 700);
        }
        renderFast();
    }
    function fmRevealAll() { while (FM.phase === 'reveal') fmRevealNext(); }
    function fmSkip() { stopFastTimer(); SDAudio.stopAll(); FM = null; $('fd-container').classList.remove('fm'); finish(); }
    function fmFinish() {
        const t = FM.total, name = G.names[FM.team];
        const note = t >= FAST_TARGET ? `FAST MONEY JACKPOT! ${name} scored ${t}!` : `Fast Money: ${name} scored ${t}, ${FAST_TARGET - t} short of ${FAST_TARGET}.`;
        FM = null; $('fd-container').classList.remove('fm');
        finish(note);
    }

    function renderFast() {
        const f = FM, name = G.names[f.team];
        const who = f.who + 1;
        const title = { intro: 'FAST MONEY', run: `FAST MONEY  ·  PLAYER ${who}`, between: 'FAST MONEY', revealintro: 'FAST MONEY', reveal: 'THE REVEAL', result: 'FAST MONEY RESULT' }[f.phase];
        let h = `<div class="fm-head"><b>${esc(title)}</b><span>${esc(name)}  ·  need ${FAST_TARGET} to win</span></div>`;

        // rows: question number, player 1 cell, player 2 cell
        h += '<div class="fm-rows"><div class="fm-row fm-cols"><span class="fm-n"></span><div>PLAYER 1</div><div>PLAYER 2</div></div>';
        for (let i = 0; i < f.qs.length; i++) {
            const cell = w => {
                const pos = i * 2 + w, a = f.ans[w][i];
                if (f.shown.includes(pos)) return `<div class="fm-cell shown ${a.pts === 0 ? 'zero' : ''}"><em>${esc(a.label)}</em><b>${a.pts === 0 ? '&#10005;' : a.pts}</b></div>`;
                const done = !!a;
                return `<div class="fm-cell ${done ? 'done' : ''} ${f.phase === 'run' && f.who === w && f.qi === i ? 'now' : ''}"><i>${done ? '&#10003;' : (i + 1)}</i></div>`;
            };
            h += `<div class="fm-row"><span class="fm-n">${i + 1}</span>${cell(0)}${cell(1)}</div>`;
        }
        h += '</div>';
        h += `<div class="fm-total"><span>TOTAL</span><b>${f.total}</b><span>/ ${FAST_TARGET}</span></div>`;

        let body = '';
        if (f.phase === 'intro') {
            body = `<div class="fm-msg">${esc(name)} won the game and plays FAST MONEY!<br>Player 2 steps out and can't hear the answers.<br>Player 1: ${FAST_SECONDS[0]} seconds, 5 questions. Say "pass" to skip one.<br>The questions stay hidden until you tap below.</div>
                    <div class="fd-controls"><button class="fd-btn fd-go-btn" onclick="FD.fmStart(0)">SHOW QUESTION 1 &amp; START THE CLOCK (${FAST_SECONDS[0]} SEC)</button>
                    <button class="fd-btn fd-alt-btn" onclick="FD.fmSkip()">SKIP</button></div>`;
        } else if (f.phase === 'between') {
            body = `<div class="fm-msg">Player 1 is done!<br>Bring in Player 2. Same 5 questions, ${FAST_SECONDS[1]} seconds, and no repeating Player 1's answers.</div>
                    <div class="fd-controls"><button class="fd-btn fd-go-btn" onclick="FD.fmStart(1)">SHOW QUESTION 1 &amp; START THE CLOCK (${FAST_SECONDS[1]} SEC)</button></div>`;
        } else if (f.phase === 'run') {
            const q = f.qs[f.qi];
            const used = f.who === 1 && f.ans[0][f.qi] ? f.ans[0][f.qi].idx : -1;
            body = `<div class="fm-timer-row"><div id="fm-timer" class="fm-timer ${f.left <= 5 ? 'low' : ''}">${Math.ceil(f.left)}</div>
                      <div class="fm-q"><small>QUESTION ${f.qi + 1} OF ${f.qs.length}</small>${esc(q.q)}</div></div>
                    <div class="fm-chips">${q.a.map((a, i) => `<button class="fm-chip" ${i === used ? 'disabled' : ''} onclick="FD.fmChip(${i})">${esc(a[0])} <b>${a[1]}</b></button>`).join('')}</div>
                    <div class="fm-entry">
                      <input id="fm-pts" type="number" inputmode="numeric" min="0" max="100" placeholder="points" onkeydown="if(event.key==='Enter'){FD.fmTyped()}">
                      <button class="fd-btn" onclick="FD.fmTyped()">SET POINTS</button>
                      <button class="fd-btn fd-alt-btn" onclick="FD.fmPass()">PASS / NO ANSWER</button>
                      ${f.who === 1 ? '<button class="fd-btn fd-strike-btn fm-same" onclick="FD.fmSame()">&#10005; SAME ANSWER</button>' : ''}
                      <button class="fd-small-btn" onclick="FD.fmBack()">&#8630; BACK</button>
                    </div>`;
        } else if (f.phase === 'revealintro') {
            body = `<div class="fm-msg">Both players are done! Let's see what they said.</div>
                    <div class="fd-controls"><button class="fd-btn fd-go-btn" onclick="FD.fmRevealNext()">START THE REVEAL</button></div>`;
        } else if (f.phase === 'reveal') {
            const row = Math.floor(f.pos / 2);
            body = `<div class="fm-msg">${esc(f.qs[row].q)}<br><small>${f.pos % 2 === 0 ? 'PLAYER 1 said...' : 'PLAYER 2 said...'}</small></div>
                    <div class="fd-controls"><button class="fd-btn fd-go-btn" onclick="FD.fmRevealNext()">REVEAL NEXT</button>
                    <button class="fd-btn fd-alt-btn" onclick="FD.fmRevealAll()">REVEAL ALL</button></div>`;
        } else {
            const win = f.total >= FAST_TARGET;
            body = `<div class="fm-msg ${win ? 'fm-win' : ''}">${win ? `JACKPOT! ${esc(name)} scored ${f.total}!` : `${esc(name)} scored ${f.total}. ${FAST_TARGET - f.total} short of ${FAST_TARGET}. So close!`}</div>
                    <div class="fd-controls"><button class="fd-btn fd-go-btn" onclick="FD.fmFinish()">SEE THE WINNER &rarr;</button></div>`;
        }
        $('fd-fast').innerHTML = h + body;
    }

    newTheme();   // the menu starts in a random color; every new game then switches to a different one

    return { open, startGame, backToSetup, toggleKey, undo, setClock, showQuestion, openBuzzers, buzz, tapSlot, notOnBoard, decide, strike, revealAll, nextRound, renameTeam, setScore,
             fmStart, fmChip, fmTyped, fmPass, fmSame, fmBack, fmRevealNext, fmRevealAll, fmSkip, fmFinish,
             state: () => G, fast: () => FM };
})();
