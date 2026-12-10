// Sunrise Detox Jeopardy - Host Edition. Game logic.
// Needs: js/questions.js (ALL_GAMES) and js/audio.js (SDAudio) loaded first.

// ---------------------------------------------------------------
// DISPLAY MODE (saved on this device)
//   tv     = question on screen, answer HIDDEN until the question is settled
//   mobile = host phone, answer key visible the whole time
// ---------------------------------------------------------------
const MODE_KEY = 'sdj-mode';
let mode = 'mobile';
try { if (localStorage.getItem(MODE_KEY) === 'tv') mode = 'tv'; } catch (e) {}
const TIMER_SECONDS = 30;   // matches the length of the theme music

function setMode(m) {
    mode = m;
    try { localStorage.setItem(MODE_KEY, m); } catch (e) {}
    document.body.classList.toggle('tv-mode', m === 'tv');
    document.body.classList.toggle('show-key', m !== 'tv');      // Survey Showdown: faint answer key for the host
    $('mode-tv').classList.toggle('opt-on', m === 'tv');
    $('mode-mobile').classList.toggle('opt-on', m === 'mobile');
    $('mode-hint').innerText = m === 'tv'
        ? 'Big screen: the answer stays hidden and is shown after the question is settled.'
        : 'Host phone: the answer key is always visible to you.';
    $('fd-mode-tv').classList.toggle('opt-on', m === 'tv');
    $('fd-mode-mobile').classList.toggle('opt-on', m === 'mobile');
    $('fd-mode-hint').innerText = m === 'tv'
        ? 'Big screen: answers stay hidden until you reveal them. Tap KEY to peek.'
        : 'Host phone: the answer key shows faintly on every hidden answer.';
}

// Little pictures of how each game looks on a TV vs a host phone (used on the choose and setup screens).
function previewHTML(game, dev) {
    const tv = dev === 'tv';
    let inner;
    if (game === 'jeo') {
        const cols = tv ? 5 : 3, hues = [210, 150, 275, 335, 25];
        let cells = '';
        for (let c = 0; c < cols; c++) cells += `<b class="pv-h" style="--h:${hues[c]}"></b>`;
        for (let n = 0; n < cols * (tv ? 3 : 4); n++) cells += '<b class="pv-t"></b>';
        inner = `<span class="pv-jeo" style="--cols:${cols}">${cells}</span>` + (tv ? '' : '<span class="pv-key"><i></i><i></i></span>');
    } else {
        let slots = '';
        for (let n = 1; n <= 6; n++) slots += `<b class="pv-s"><u>${n}</u>${tv ? '' : '<i></i>'}</b>`;
        inner = `<span class="pv-fd"><em class="pv-q"></em><span class="pv-slots">${slots}</span></span>`;
    }
    return `<span class="pv-dev ${tv ? 'pv-tv' : 'pv-phone'}"><span class="pv-scr">${inner}</span></span>`;
}
document.querySelectorAll('.mode-card').forEach(b => {
    b.innerHTML = previewHTML(b.dataset.game, b.dataset.dev) + `<span class="mc-label">${b.dataset.dev === 'tv' ? 'TV' : 'MOBILE'}</span>`;
});
document.querySelectorAll('.card-art').forEach(a => { a.innerHTML = previewHTML(a.dataset.game, 'tv'); });

// ---------------------------------------------------------------
// STATE
// ---------------------------------------------------------------
let gameState = {
    numTeams: 2,
    currentTeam: 0,
    teamNames: ["TEAM 1", "TEAM 2", "TEAM 3", "TEAM 4"],
    scores: [0, 0, 0, 0],
    correctCount: 0,
    answeredTotal: 0,
    totalQuestions: 25,
    dailyDoubles: [],
    currentCell: null,
    currentValue: 0
};

let boardHue = 210;
const uniformThemes = ['#dc2626', '#ea580c', '#ca8a04', '#65a30d', '#16a34a', '#0d9488', '#0284c7', '#2563eb', '#4f46e5', '#7c3aed', '#c026d3', '#e11d48'];

let timerInterval = null;
let timeLeft = 30;
let failedSteals = [];
let originalAnsweringTeam = 0;

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------
// NAVIGATION
// ---------------------------------------------------------------
$('activate-app-btn').onclick = () => {
    SDAudio.unlock();
    $('splash-screen').style.opacity = '0';
    setTimeout(() => {
        $('splash-screen').style.display = 'none';
        const intro = $('intro-overlay');
        intro.style.display = 'flex';
        intro.classList.add('run-sunrise-sky');
        $('intro-sun').classList.add('run-sunrise-sun');
        SDAudio.intro();
        setTimeout(() => { $('intro-text').style.opacity = '1'; }, 2000);
    }, 1000);
};

// Fade to black, switch screens while it is dark, fade back in (same feel as ENTER EXPERIENCE).
let fading = false;
function fadeTo(change) {
    if (fading) return;
    fading = true;
    const c = $('fade-curtain');
    c.classList.add('on');
    setTimeout(() => {
        change();
        requestAnimationFrame(() => requestAnimationFrame(() => {
            c.classList.remove('on');
            setTimeout(() => { fading = false; }, 550);
        }));
    }, 550);
}

$('intro-btn').onclick = () => {
    SDAudio.select();
    fadeTo(() => {
        $('intro-overlay').style.display = 'none';
        showScreen('choose-screen');
    });
};

// Which game is being played: 'jeopardy' or 'feud' (Survey Showdown).
let currentGame = 'jeopardy';

function chooseGame(which) {
    SDAudio.unlock();
    SDAudio.select();
    currentGame = which;
    fadeTo(() => { if (which === 'feud') FD.open(); else showScreen('team-select-screen'); });
}

function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.style.display = 'none');
    $('game-container').style.display = 'none';
    $('fd-container').style.display = 'none';
    if (id) $(id).style.display = 'flex';
}

function goBackToSplash() {
    showScreen('');
    $('splash-screen').style.display = 'flex';
    $('splash-screen').style.opacity = '1';
}

function backToMenu() {
    SDAudio.stopAll();
    showScreen('menu-screen');
}

// Win screen button: back to the list of games (same teams), no reload and no intro animation.
function playAnotherGame() {
    if (currentGame === 'feud') { $('winner-modal').style.display = 'none'; FD.backToSetup(); return; }
    SDWin.stop();
    stopTimer();
    $('winner-modal').style.display = 'none';
    $('question-modal').style.display = 'none';
    SDAudio.stopAll();
    SDAudio.select();
    showScreen('menu-screen');
}

// Pick how many teams (the name boxes below follow), then CONTINUE to the topic list.
function setTeams(n, quiet) {
    if (!quiet) SDAudio.click();
    gameState.numTeams = n;
    [2, 3, 4].forEach(k => $('tc-' + k).classList.toggle('opt-on', k === n));
    for (let i = 0; i < 4; i++) $('jeo-name-' + i).style.display = i < n ? '' : 'none';
}
function continueTeams() {
    SDAudio.select();
    renderGameList();
    fadeTo(() => showScreen('menu-screen'));
}
setTeams(2, true);

function renderGameList() {
    const list = $('game-list');
    list.innerHTML = '';
    Object.keys(ALL_GAMES).forEach(key => {
        const btn = document.createElement('button');
        btn.className = 'menu-btn';
        btn.innerHTML = ALL_GAMES[key].title;
        btn.onclick = () => { SDAudio.gameStart(); fadeTo(() => startJeopardy(key)); };
        list.appendChild(btn);
    });
}

// ---------------------------------------------------------------
// CORE GAME
// ---------------------------------------------------------------
function startJeopardy(gameKey) {
    SDWin.preload();
    const game = ALL_GAMES[gameKey];
    $('current-game-title').innerText = game.title.toUpperCase();
    $('menu-screen').style.display = 'none';
    $('game-container').style.display = 'flex';

    // One color per game, picked at random. Tiles, question screens and the active team all use it.
    boardHue = Math.floor(Math.random() * 360);
    document.documentElement.style.setProperty('--bh', boardHue);

    gameState.scores = [0, 0, 0, 0];
    gameState.teamNames = [0, 1, 2, 3].map(i => ($('jeo-name-' + i).value || '').trim().toUpperCase() || ('TEAM ' + (i + 1)));
    gameState.currentTeam = 0;
    gameState.correctCount = 0;
    gameState.answeredTotal = 0;

    const ddCount = gameState.numTeams === 4 ? 2 : 1;
    gameState.dailyDoubles = [];
    while (gameState.dailyDoubles.length < ddCount) {
        const r = Math.floor(Math.random() * 25);
        if (!gameState.dailyDoubles.includes(r)) gameState.dailyDoubles.push(r);
    }

    setupScoreboard();
    setupBoard(game.data);
    updateUI();
}

function setupScoreboard() {
    const container = $('scoreboard');
    container.innerHTML = '';
    for (let i = 0; i < gameState.numTeams; i++) {
        const div = document.createElement('div');
        div.id = `team-box-${i}`;
        div.className = `team-scoreboard ${i === gameState.currentTeam ? 'active' : ''}`;
        div.innerHTML = `
            <div class="flex justify-center w-full mb-1 px-1">
                <button id="turn-btn-${i}" onclick="setCurrentTeam(${i})" class="w-full transition-colors"></button>
            </div>
            <input type="text" id="name-input-${i}" class="team-name-input" value="${gameState.teamNames[i]}" onchange="updateTeamName(${i}, this.value)">
            <div class="team-score-wrapper">
                <span class="money-symbol">$</span>
                <input type="number" id="score-input-${i}" class="team-score-input" value="${gameState.scores[i]}" onchange="updateScore(${i}, this.value)">
            </div>
        `;
        container.appendChild(div);
    }
}

function updateTeamName(index, val) { gameState.teamNames[index] = val; }

function updateScore(index, val) {
    gameState.scores[index] = Math.max(0, parseInt(val) || 0);
    updateUI();
}

function setCurrentTeam(index) {
    $(`team-box-${gameState.currentTeam}`).classList.remove('active');
    gameState.currentTeam = index;
    originalAnsweringTeam = index;
    gameState.correctCount = 0;
    $(`team-box-${gameState.currentTeam}`).classList.add('active');
    updateUI();
}

function setupBoard(data) {
    const board = $('jeopardy-board');
    board.innerHTML = '';
    const categories = Object.keys(data);

    const hueOf = () => boardHue;      // one color for the whole board
    categories.forEach((cat, ci) => {
        const cell = document.createElement('div');
        cell.className = 'category-cell';
        cell.style.setProperty('--h', hueOf(ci));
        cell.style.setProperty('--w', (ci * 0.3) + 's');
        cell.innerText = cat;
        board.appendChild(cell);
    });

    let qIdx = 0;
    [100, 200, 300, 400, 500].forEach(val => {
        categories.forEach((cat, ci) => {
            const qData = data[cat][val];
            const cell = document.createElement('div');
            cell.className = 'question-cell';
            cell.style.setProperty('--h', hueOf(ci));
            cell.style.setProperty('--w', ((ci + val / 100) * 0.3) + 's');   // shine sweeps across the board as a diagonal wave
            cell.innerText = `$${val}`;
            const currentIdx = qIdx;
            cell.onclick = () => handleTileSelection(cat, val, qData, cell, currentIdx);
            board.appendChild(cell);
            qIdx++;
        });
    });
}

function handleTileSelection(cat, val, data, cell, idx) {
    gameState.currentCell = cell;
    gameState.currentValue = val;

    if (gameState.dailyDoubles.includes(idx)) {
        SDAudio.dailyDouble();
        // Wager: at least $5, at most the team's score or $1000, whichever is higher.
        const maxWager = Math.max(1000, gameState.scores[gameState.currentTeam]);
        const wagerInput = $('dd-wager-input');
        wagerInput.min = 5;
        wagerInput.max = maxWager;
        wagerInput.value = Math.min(100, maxWager);
        wagerInput.style.outline = '';
        $('dd-wager-label').innerText = `Enter Wager (max $${maxWager}):`;
        $('daily-double-modal').style.display = 'flex';
        $('submit-wager-btn').onclick = () => {
            const wager = parseInt(wagerInput.value);
            if (isNaN(wager) || wager < 5 || wager > maxWager) {
                wagerInput.style.outline = '4px solid #ef4444';   // invalid: stay on this screen
                return;
            }
            gameState.currentValue = wager;
            $('daily-double-modal').style.display = 'none';
            SDAudio.stopAll();
            openQuestion(cat, wager, data);
        };
    } else {
        SDAudio.tile();
        openQuestion(cat, val, data);
    }
}

function openQuestion(cat, val, data) {
    // the question screen takes the color of the column it came from
    const qh = gameState.currentCell ? gameState.currentCell.style.getPropertyValue('--h') : '';
    $('question-modal').style.setProperty('--qh', qh || boardHue);
    $('modal-category').innerText = cat;
    $('modal-points').innerText = `$${val}`;
    $('modal-question-text').innerText = data.q;
    $('modal-answer-text').innerText = data.a;

    $('standard-actions').style.display = 'block';
    $('award-actions').style.display = 'none';
    $('steal-actions').style.display = 'none';
    $('steal-resolution').style.display = 'none';

    failedSteals = [];
    originalAnsweringTeam = gameState.currentTeam;

    $('continue-actions').style.display = 'none';
    $('action-area').style.display = 'block';
    $('timer-row').style.display = 'flex';

    // TV mode: answer hidden until the question is settled. Mobile: host sees it.
    $('answer-block').style.display = mode === 'tv' ? 'none' : 'block';
    $('answer-label').innerText = 'Host Answer Key:';

    timeLeft = TIMER_SECONDS;
    $('modal-timer').innerText = timeLeft;
    $('timer-btn').innerText = 'PAUSE';
    $('question-modal').style.display = 'flex';
    startTimer();
    SDAudio.startTheme();
}

// Question is settled (someone got it, or nobody did). TV mode shows the
// answer first, then waits for CONTINUE; mobile mode just moves on.
function endQuestion() {
    stopTimer();
    SDAudio.stopTheme();
    if (mode === 'tv') {
        $('answer-label').innerText = 'Answer:';
        $('answer-block').style.display = 'block';
        $('action-area').style.display = 'none';
        $('timer-row').style.display = 'none';
        $('continue-actions').style.display = 'block';
    } else {
        closeModal();
        checkGameOver();
    }
}

function continueAfterAnswer() {
    closeModal();
    checkGameOver();
}

// ---------------------------------------------------------------
// TIMER
// ---------------------------------------------------------------
function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    $('timer-btn').innerText = 'PAUSE';
    timerInterval = setInterval(() => {
        timeLeft--;
        if (timeLeft <= 0) {
            timeLeft = 0;
            stopTimer();
            SDAudio.timesUp();
        }
        $('modal-timer').innerText = timeLeft;
    }, 1000);
}

function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    $('timer-btn').innerText = timeLeft > 0 ? 'RESUME' : '0.0';
}

function toggleTimer() {
    if (timerInterval) { stopTimer(); SDAudio.pauseTheme(); SDAudio.pause(); }
    else if (timeLeft > 0) { startTimer(); SDAudio.resumeTheme(); SDAudio.resume(); }
}

// ---------------------------------------------------------------
// HOST ACTIONS
// ---------------------------------------------------------------
function handleCorrectAction() {
    if (timeLeft <= 0) showAwardSelection();
    else processCorrectForTeam(gameState.currentTeam);
}

function showAwardSelection() {
    stopTimer();
    SDAudio.stopTheme();
    $('standard-actions').style.display = 'none';
    const container = $('award-team-buttons');
    container.innerHTML = '';
    for (let i = 0; i < gameState.numTeams; i++) {
        const btn = document.createElement('button');
        btn.className = `game-btn ${i === gameState.currentTeam ? 'bg-blue-600' : 'bg-gray-600'}`;
        btn.innerText = gameState.teamNames[i];
        btn.onclick = () => processCorrectForTeam(i);
        container.appendChild(btn);
    }
    $('award-actions').style.display = 'flex';
}

function cancelAwardSelection() {
    $('award-actions').style.display = 'none';
    $('standard-actions').style.display = 'block';
}

function processCorrectForTeam(teamIndex) {
    SDAudio.stopTheme();
    SDAudio.correct();
    gameState.scores[teamIndex] += gameState.currentValue;

    if (originalAnsweringTeam === teamIndex) gameState.correctCount++;
    else gameState.correctCount = 2;

    markCellAnswered();

    if (gameState.correctCount >= 2) {
        nextTurn();
    } else {
        document.querySelectorAll('.team-scoreboard').forEach(el => el.classList.remove('active'));
        $(`team-box-${gameState.currentTeam}`).classList.add('active');
        updateUI();
    }

    endQuestion();
}

// ---------------------------------------------------------------
// STEAL LOGIC
// ---------------------------------------------------------------
function processIncorrect() {
    stopTimer();
    SDAudio.stopTheme();
    SDAudio.wrong();
    gameState.scores[gameState.currentTeam] = Math.max(0, gameState.scores[gameState.currentTeam] - gameState.currentValue);
    updateUI();

    failedSteals.push(gameState.currentTeam);
    showStealOptions();
}

function showStealOptions() {
    $('standard-actions').style.display = 'none';
    $('award-actions').style.display = 'none';
    $('steal-resolution').style.display = 'none';

    const container = $('steal-team-buttons');
    container.innerHTML = '';
    let canSteal = false;

    for (let i = 0; i < gameState.numTeams; i++) {
        if (!failedSteals.includes(i)) {
            canSteal = true;
            const btn = document.createElement('button');
            btn.className = 'game-btn bg-blue-600';
            btn.innerText = `${gameState.teamNames[i]} STEALS`;
            btn.onclick = () => initiateSteal(i);
            container.appendChild(btn);
        }
    }

    if (!canSteal) skipSteal();
    else $('steal-actions').style.display = 'flex';
}

function initiateSteal(teamIndex) {
    SDAudio.steal();
    $('steal-actions').style.display = 'none';
    $('steal-resolution-text').innerText = `${gameState.teamNames[teamIndex]} IS STEALING`;
    $('steal-correct-btn').onclick = () => resolveSteal(teamIndex, true);
    $('steal-wrong-btn').onclick = () => resolveSteal(teamIndex, false);
    $('steal-cancel-btn').onclick = () => showStealOptions();
    $('steal-resolution').style.display = 'flex';
}

function resolveSteal(teamIndex, isCorrect) {
    if (isCorrect) {
        SDAudio.correct();
        gameState.scores[teamIndex] += gameState.currentValue;
        markCellAnswered();
        nextTurn();
        endQuestion();
    } else {
        SDAudio.wrong();
        gameState.scores[teamIndex] = Math.max(0, gameState.scores[teamIndex] - gameState.currentValue);
        updateUI();
        failedSteals.push(teamIndex);
        showStealOptions();
    }
}

function skipSteal() {
    markCellAnswered();
    nextTurn();
    endQuestion();
}

function skipQuestion() {
    stopTimer();
    markCellAnswered();
    nextTurn();
    endQuestion();
}

// ---------------------------------------------------------------
// UTILITIES
// ---------------------------------------------------------------
function markCellAnswered() {
    gameState.currentCell.classList.add('answered');
    gameState.answeredTotal++;
}

function nextTurn() {
    $(`team-box-${gameState.currentTeam}`).classList.remove('active');
    gameState.currentTeam = (originalAnsweringTeam + 1) % gameState.numTeams;
    gameState.correctCount = 0;
    $(`team-box-${gameState.currentTeam}`).classList.add('active');
    updateUI();
}

function updateUI() {
    for (let i = 0; i < gameState.numTeams; i++) {
        $(`score-input-${i}`).value = gameState.scores[i];
        $(`name-input-${i}`).value = gameState.teamNames[i];

        const btn = $(`turn-btn-${i}`);
        if (btn) {
            if (i === gameState.currentTeam) {
                btn.innerHTML = '⭐ ACTIVE TURN';
                btn.className = 'text-[9px] font-black py-1 px-1 rounded w-full bg-black bg-opacity-20 text-white cursor-pointer';
            } else {
                btn.innerHTML = 'TAP TO SET TURN';
                btn.className = 'text-[8px] font-bold py-1 px-1 rounded w-full bg-gray-200 text-gray-500 hover:bg-gray-300 cursor-pointer';
            }
        }
    }
    $('streak-info').innerText = `Streak: ${gameState.correctCount}/2`;
}

function closeModal() {
    stopTimer();
    SDAudio.stopTheme();
    $('question-modal').style.display = 'none';
}

function checkGameOver() {
    if (gameState.answeredTotal >= gameState.totalQuestions) {
        const scores = gameState.scores.slice(0, gameState.numTeams);
        const max = Math.max(...scores);
        const winners = gameState.teamNames.slice(0, gameState.numTeams).filter((_, i) => scores[i] === max);
        const standings = gameState.teamNames.slice(0, gameState.numTeams).map((name, i) => ({ name, score: scores[i] }));
        SDWin.show(winners, standings);
    }
}

setMode(mode);
