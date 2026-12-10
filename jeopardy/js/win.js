// Sunrise Detox Jeopardy - win screen.
// "AND THE WINNER IS..." drumroll, then the name pops in with confetti, fireworks,
// a winner song, and one celebration GIF.
//
// Each game won shows the NEXT GIF in the list (then it starts over), so there is
// always something new to look forward to. The game remembers its place in this browser.
// To add a GIF: put it in images/win/ and add its path to GIFS below.
// Classic <script> (no modules). Needs js/audio.js (SDAudio) loaded first.
const SDWin = (() => {

    const GIFS = [
        'images/win/winner-chicken-dinner-1.gif',
        'images/win/winning-continues.gif',
        'images/win/winner-baby-dance.gif',
        'images/win/winner-chicken-dinner-2.gif',
        'images/win/bugs-bunny-looney-tunes.gif',
        'images/win/dwayne-johnson-the-rock.gif',
        'images/win/for-the-win-fist-pump.gif',
        'images/win/happy.gif',
        'images/win/i-win-again-tracy-jordan.gif',
        'images/win/snoop-dogg-dancing.gif',
        'images/win/thank-you.gif',
        'images/win/will-ferrell-yes.gif',
        'images/win/winner-gotta.gif',
        'images/win/winner-win.gif'
    ];
    const GIF_KEY = 'sdj-win-gif';   // remembers which GIF is next
    const REVEAL_AFTER_MS = 2050;   // drumroll length before the winner appears
    const COLORS = ['#fbbf24', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#3b82f6', '#22d3ee', '#34d399', '#ffffff'];

    const $ = id => document.getElementById(id);
    let canvas, g, W = 0, H = 0, dpr = 1;
    let confetti = [], rockets = [], sparks = [];
    let raf = 0, last = 0, timers = [], active = false, fireworksOn = false, confettiTrickle = false;
    let nextRocket = 0;
    const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rand = (a, b) => a + Math.random() * (b - a);
    const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };

    // Which GIF this win gets. Counts up by one each time a game is won.
    function nextIndex() {
        let n = 0;
        try { n = parseInt(localStorage.getItem(GIF_KEY), 10) || 0; } catch (e) {}
        return ((n % GIFS.length) + GIFS.length) % GIFS.length;
    }
    function advanceIndex() {
        try { localStorage.setItem(GIF_KEY, String(nextIndex() + 1)); } catch (e) {}
    }
    // Load the upcoming GIF ahead of time (call when a game starts) so the win screen never waits on it.
    function preload() { const i = new Image(); i.src = GIFS[nextIndex()]; }

    // ---------- canvas ----------
    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth; H = window.innerHeight;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function addConfetti(n, fromX, spread, burst) {
        const room = 420 - confetti.length;
        for (let i = 0; i < Math.min(n, room); i++) {
            confetti.push({
                x: fromX < 0 ? rand(0, W) : fromX + rand(-spread, spread),
                y: burst ? rand(-20, H * 0.25) : -12,
                vx: burst ? rand(-260, 260) : rand(-40, 40),
                vy: burst ? rand(-120, 320) : rand(60, 160),
                w: rand(6, 12), h: rand(10, 18),
                rot: rand(0, 6.28), vr: rand(-7, 7),
                sway: rand(0, 6.28), swaySpeed: rand(2, 5),
                color: COLORS[(Math.random() * COLORS.length) | 0]
            });
        }
    }

    function launchRocket() {
        rockets.push({
            x: rand(W * 0.12, W * 0.88), y: H + 10,
            targetY: rand(H * 0.12, H * 0.45),
            t: 0, dur: 0.52,                                  // matches the whistle in the sound
            color: COLORS[(Math.random() * (COLORS.length - 1)) | 0]
        });
        rockets[rockets.length - 1].startY = H + 10;
        SDAudio.firework();
    }

    function explode(x, y, color) {
        const n = reduceMotion ? 20 : 64, hue2 = COLORS[(Math.random() * (COLORS.length - 1)) | 0];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05), sp = rand(90, 300);
            sparks.push({
                x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                life: rand(1.0, 1.7), age: 0, color: Math.random() < 0.7 ? color : hue2, px: x, py: y
            });
        }
        // a white flash
        sparks.push({ x, y, vx: 0, vy: 0, life: 0.18, age: 0, color: '#ffffff', flash: true, px: x, py: y });
    }

    function frame(now) {
        if (!active) return;
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
        g.clearRect(0, 0, W, H);

        if (confettiTrickle && !reduceMotion && Math.random() < dt * 22) addConfetti(1, -1, 0, false);
        if (fireworksOn && now >= nextRocket) { launchRocket(); nextRocket = now + rand(700, 1500); }

        // confetti
        for (let i = confetti.length - 1; i >= 0; i--) {
            const c = confetti[i];
            c.vy += 260 * dt; c.vx *= 1 - 0.8 * dt; c.vy = Math.min(c.vy, 230 + (c.vy > 0 ? 0 : 0));
            c.sway += c.swaySpeed * dt;
            c.x += (c.vx + Math.sin(c.sway) * 40) * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
            if (c.y > H + 30) { confetti.splice(i, 1); continue; }
            g.save(); g.translate(c.x, c.y); g.rotate(c.rot);
            g.scale(1, Math.abs(Math.cos(c.sway)) * 0.8 + 0.2);       // flutter
            g.fillStyle = c.color; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
            g.restore();
        }

        // rockets
        for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i];
            r.t += dt;
            const k = Math.min(1, r.t / r.dur), e = 1 - Math.pow(1 - k, 2);
            const y = r.startY + (r.targetY - r.startY) * e;
            g.strokeStyle = 'rgba(255,230,160,0.9)'; g.lineWidth = 3; g.lineCap = 'round';
            g.beginPath(); g.moveTo(r.x, y); g.lineTo(r.x, y + 18 * (1 - k * 0.6)); g.stroke();
            if (k >= 1) { explode(r.x, y, r.color); rockets.splice(i, 1); }
        }

        // sparks
        g.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            s.age += dt;
            if (s.age >= s.life) { sparks.splice(i, 1); continue; }
            const k = s.age / s.life;
            if (s.flash) {
                g.globalAlpha = (1 - k) * 0.6; g.fillStyle = '#fff';
                g.beginPath(); g.arc(s.x, s.y, 46 * (0.4 + k), 0, 6.28); g.fill();
                continue;
            }
            s.px = s.x; s.py = s.y;
            s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + 150 * dt;
            s.x += s.vx * dt; s.y += s.vy * dt;
            g.globalAlpha = 1 - k; g.strokeStyle = s.color; g.lineWidth = 2.6 * (1 - k * 0.6); g.lineCap = 'round';
            g.beginPath(); g.moveTo(s.px, s.py); g.lineTo(s.x, s.y); g.stroke();
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

        raf = requestAnimationFrame(frame);
    }

    // ---------- the GIF ----------
    function showGif() {
        const img = $('win-gif');
        img.src = GIFS[nextIndex()];
        advanceIndex();
        img.classList.remove('in'); void img.offsetWidth;   // restart the pop animation
        img.classList.add('in');
    }

    // ---------- the show ----------
    function reveal() {
        $('win-kicker').innerText = '🏆 WINNER 🏆';
        $('winner-name').classList.add('shown');
        $('win-extras').classList.add('shown');
        SDAudio.winReveal();
        addConfetti(reduceMotion ? 60 : 200, W * 0.1, W * 0.1, true);
        addConfetti(reduceMotion ? 60 : 200, W * 0.9, W * 0.1, true);
        confettiTrickle = true;
        later(() => { fireworksOn = true; nextRocket = 0; }, 300);
        later(() => { if (musicOn) SDAudio.startWinMusic(); }, 1800);
        showGif();
    }

    let musicOn = true;
    function toggleMusic() {
        musicOn = !musicOn;
        if (musicOn) SDAudio.startWinMusic(); else SDAudio.stopWinMusic();
        $('win-music-btn').innerText = musicOn ? '🔊 MUSIC ON' : '🔇 MUSIC OFF';
    }

    // standings: [{name, score}] for every team. winners: names of the team(s) with the top score.
    function show(winners, standings, note) {
        stop();
        canvas = $('win-canvas'); g = canvas.getContext('2d');
        resize(); window.addEventListener('resize', resize);

        $('winner-name').innerText = winners.length > 1 ? `TIE: ${winners.join(' & ')}` : winners[0];
        $('winner-name').classList.remove('shown');
        $('win-extras').classList.remove('shown');
        $('win-kicker').innerText = 'AND THE WINNER IS...';
        $('win-note').innerText = note || '';
        $('win-gif').removeAttribute('src'); $('win-gif').className = 'win-gif';
        const rows = standings.slice().sort((a, b) => b.score - a.score);
        $('win-scores').innerHTML = rows.map((r, i) =>
            `<div class="win-row${winners.includes(r.name) ? ' top' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>$${r.score}</b></div>`).join('');
        musicOn = true; $('win-music-btn').innerText = '🔊 MUSIC ON';

        $('winner-modal').style.display = 'flex';
        active = true; last = performance.now(); raf = requestAnimationFrame(frame);
        SDAudio.winDrumroll();
        later(reveal, REVEAL_AFTER_MS);
    }

    function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

    function stop() {
        active = false; cancelAnimationFrame(raf);
        timers.forEach(clearTimeout); timers = [];
        confetti = []; rockets = []; sparks = [];
        fireworksOn = false; confettiTrickle = false;
        window.removeEventListener('resize', resize);
        SDAudio.stopWinMusic();
    }

    return { show, stop, preload, toggleMusic };
})();
