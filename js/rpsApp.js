// Pierre-Feuille-Ciseaux : branchement page <-> logique (js/rps/game.js). Aucun envoi réseau : tout reste dans le navigateur.
import './noTelemetry.js';
import './pwa.js';
import { createCamera } from './camera.js';
import { createHandDetector } from './handDetection.js';
import { analyzeHand, toIsotropic } from './gestureRecognition.js';
import { loadSettings, saveSettings, SPEEDS } from './rps/settings.js';
import { createEsp32Link } from './rps/esp32.js';
import { pickLine, thinkDelay, eyeOffset } from './rps/robot.js';
import { summaryText, drawShareCard, loadBoard, addToBoard, saveBoard, boardLine } from './rps/share.js';
import { createSound, loadSound, saveSound } from './rps/sound.js';
import { assessFraming, meanLuma } from './quality.js';
import { loadCalibration } from './calibration.js';
import {
  MOVE_LABEL, MODES, randomMove, adaptiveMove, commitMove, verifyCommit, resolveRound, readMove, moveFromFingers, createMatch,
  loadStats, saveStats, updateStats, loadMode, saveMode, emptyStats, isMove,
} from './rps/game.js';

const $ = (id) => document.getElementById(id);
const store = (() => { try { return window.localStorage; } catch { return null; } })();
let settings = store ? loadSettings(store) : { speed: 'normal', target: 3 };
let TARGET = settings.target;
const COUNTDOWN = ['3', '2', '1', 'Hop !'];
const PAUSE_MS = 2400; // pause entre deux manches automatiques
const WINDOW_MS = 900;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const el = {
  banner: $('round-banner'), robot: $('robot'), robotLine: $('robot-line'), roundNo: $('round-no'),
  sp: $('score-player'), sr: $('score-robot'), modeNote: $('mode-note'),
  proofHash: $('proof-hash'), proofReveal: $('proof-reveal'), proofCheck: $('proof-check'), proofText: $('proof-text'), proof: $('proof'),
  video: $('video'), frame: $('video-frame'), camStatus: $('camera-status'), camText: $('camera-status-text'), camAlert: $('camera-alert'),
  btnCam: $('btn-camera'), btnPlayCam: $('btn-play-camera'), end: $('match-end'), endText: $('match-end-text'),
  history: $('rps-history'), historyEmpty: $('history-empty'), placeholder: $('placeholder-text'), errors: $('error-banner'),
};
const buttons = [...document.querySelectorAll('.move-btn')];
const radios = [...document.querySelectorAll('input[name="mode"]')];

let mode = store ? loadMode(store) : 'normal';
let stats = store ? loadStats(store) : emptyStats();
let match = createMatch({ target: TARGET });
let busy = false;
let committed = null; // engagement du robot pour la manche en cours (mode normal)
let collecting = null; // tableau des nombres de doigts pendant la fenêtre de lecture
let loopGen = 0;
let cameraActive = false;
let detectorReady = false;
let auto = false; // enchaînement automatique des manches à la caméra
let autoRunning = false;
let thresholds = store ? loadCalibration(store) : null;
const detector = createHandDetector();
const params = new URLSearchParams(location.search);
const esp32 = createEsp32Link({
  room: /^[0-9a-f]{16}$/.test(params.get('room') ?? '') ? params.get('room') : undefined,
  onState: (s) => {
    const t = { connecting: 'Connexion au broker…', reconnecting: s.message ?? 'Reconnexion…', connected: 'Connecté : les résultats sont envoyés à l’ESP32.', failed: s.message ?? 'Connexion impossible.', disconnected: 'Envoi désactivé.' }[s.state];
    if (t) { $('esp32-status-text').textContent = t; $('esp32-status').dataset.level = { connected: 'ok', failed: 'error', reconnecting: 'warn' }[s.state] ?? 'idle'; }
  },
});
const sound = createSound({ enabled: store ? loadSound(store) : true });
const robotCard = () => $('robot-move-icon').closest('.move-card');
const shake = (on) => { robotCard().dataset.shake = String(on); };

// ---- affichage ------------------------------------------------------------------------
const say = (text, level = 'idle') => { el.banner.textContent = text; el.banner.dataset.level = level; };
const mood = (m) => { el.robot.dataset.mood = m; };
const lastLine = {};
const robotSays = (t) => { el.robotLine.textContent = `« ${t} »`; };
const robotSaysKind = (kind) => { const t = pickLine(kind, lastLine[kind] ?? null); lastLine[kind] = t; robotSays(t); };
const lookAt = (x, y) => { const { dx, dy } = reduced ? { dx: 0, dy: 0 } : eyeOffset(x, y); for (const e of document.querySelectorAll('.robot-eye')) e.setAttribute('transform', `translate(${dx} ${dy})`); };
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

function showMove(who, move, { result = null, text } = {}) {
  const icon = $(`${who}-move-icon`); const use = $(`${who}-move-use`); const q = $(`${who}-move-q`); const label = $(`${who}-move-text`);
  const card = icon.closest('.move-card');
  if (isMove(move)) {
    use.setAttribute('href', `#m-${move}`);
    icon.classList.remove('is-hidden'); q.classList.add('is-hidden');
    label.textContent = text ?? MOVE_LABEL[move];
    card.dataset.revealed = 'true';
    if (!reduced) { card.dataset.pop = 'false'; void card.offsetWidth; card.dataset.pop = 'true'; }
  } else {
    icon.classList.add('is-hidden'); q.classList.remove('is-hidden');
    label.textContent = text ?? (who === 'robot' ? 'Le robot attend' : 'Votre coup');
    card.dataset.revealed = 'false'; card.dataset.pop = 'false';
  }
  if (result) card.dataset.result = result; else delete card.dataset.result;
}

function renderScore() {
  const s = match.state;
  el.sp.textContent = String(s.player); el.sr.textContent = String(s.robot);
  $('score-target').textContent = String(TARGET);
  el.roundNo.textContent = s.over ? 'Terminée' : `Manche ${s.rounds.filter((r) => r.counted).length + 1}`;
}

function renderStats() {
  const f = (m) => `${plural(m.won, 'victoire')} sur ${plural(m.played, 'partie')}`;
  $('stat-normal').textContent = f(stats.normal);
  $('stat-adaptive').textContent = f(stats.adaptive);
  $('stat-impossible').textContent = f(stats.impossible);
  $('stat-streak').textContent = String(stats.bestStreak);
}

function renderMode() {
  radios.forEach((r) => { r.checked = r.value === mode; });
  el.modeNote.textContent = mode === 'impossible'
    ? 'Le robot joue après vous et choisit le coup qui vous bat. Vous ne pouvez pas gagner : c’est le but de ce mode.'
    : mode === 'adaptive'
      ? 'Le robot s’engage avant vous, mais il observe vos coups passés. Variez votre jeu pour le battre.'
      : 'Le robot a déjà choisi son coup (empreinte affichée dans « Preuve d’équité »). Vos chances : un tiers chacun.';
  el.proofText.textContent = mode === 'impossible'
    ? 'Mode impossible : aucune preuve d’équité, le robot triche volontairement en jouant après vous.'
    : 'Mode ' + (mode === 'adaptive' ? 'adaptatif' : 'normal') + ' : à chaque manche, le robot affiche l’empreinte SHA-256 de son coup avant que vous jouiez. Après le coup, la page la recalcule pour vérifier qu’il n’a pas changé d’avis.';
  mood(mode === 'impossible' ? 'cheat' : 'idle');
  if (mode === 'impossible') robotSays('Vous ne me battrez pas.'); else robotSaysKind('ready');
}

function resetProof() {
  el.proofHash.textContent = '–'; el.proofReveal.textContent = '–'; el.proofCheck.textContent = '–'; delete el.proofCheck.dataset.ok;
}

function setBusy(b) {
  busy = b;
  buttons.forEach((x) => { x.disabled = b || match.state.over; });
  radios.forEach((r) => { r.disabled = b; });
  $('set-speed').disabled = b; $('set-target').disabled = b;
  el.btnPlayCam.disabled = !cameraActive || !detectorReady;
}

function addHistory(round, n) {
  el.historyEmpty.classList.add('is-hidden');
  const li = document.createElement('li');
  li.dataset.outcome = round.outcome;
  const left = document.createElement('span'); const right = document.createElement('span');
  const p = round.playerMove ? MOVE_LABEL[round.playerMove] : 'illisible';
  const r = round.robotMove ? MOVE_LABEL[round.robotMove] : '–';
  left.textContent = `${n}. Vous : ${p} · Robot : ${r}`;
  right.textContent = { player: 'Vous gagnez', robot: 'Robot gagne', draw: 'Égalité', void: 'Rejouée' }[round.outcome];
  li.append(left, right);
  el.history.prepend(li);
}

// ---- une manche -----------------------------------------------------------------------
// Le robot s'engage AVANT que vous puissiez jouer : l'empreinte est affichée dès la fin de la manche précédente,
// et les boutons restent inactifs tant qu'elle n'est pas là (correctif D1 du verdict de Boss).
let armToken = 0;
const CANCELLED = Symbol('manche annulée');
async function armRobot({ thinking = false } = {}) {
  const token = ++armToken; const m = mode;
  committed = null; resetProof(); showMove('robot', null); showMove('player', null);
  if (m === 'impossible') { mood('cheat'); robotSaysKind('cheat'); return; }
  if (thinking) { mood('think'); await wait(reduced ? 0 : thinkDelay()); }
  const c = await commitMove(m === 'adaptive' ? adaptiveMove(match.state.rounds.map((r) => r.playerMove)) : randomMove());
  if (token !== armToken || m !== mode) return; // le mode ou la partie a changé entre-temps
  committed = c; el.proofHash.textContent = c.hash; mood('idle'); robotSaysKind('committed');
}
const robotReady = () => mode === 'impossible' || committed !== null;

async function playRound(getPlayerMove) {
  if (busy || match.state.over || !robotReady()) return;
  setBusy(true);
  try {
    showMove('player', null);
    const playerMove = await getPlayerMove();
    if (playerMove === CANCELLED) { say('Manche annulée : aucune main vue. Elle sera rejouée.', 'draw'); return; }
    await reveal(playerMove);
    if (!match.state.over) { await wait(reduced ? 0 : 1200); await armRobot({ thinking: true }); }
  } catch (e) {
    say('Une erreur est survenue. Réessayez la manche.', 'lose');
    console.error('[rps]', e);
  } finally {
    setBusy(false);
  }
}

async function reveal(playerMove) {
  lookAt(NaN, NaN);
  const res = resolveRound({ mode, playerMove, committedMove: committed?.move });
  showMove('player', playerMove, { text: playerMove ? MOVE_LABEL[playerMove] : 'Illisible' });
  if (mode !== 'impossible' && committed) {
    el.proofReveal.textContent = `${committed.move} · clé ${committed.nonce}`;
    const ok = await verifyCommit(committed);
    el.proofCheck.textContent = ok ? 'Vérifié : le coup n’a pas changé.' : 'ÉCHEC : l’empreinte ne correspond pas.';
    el.proofCheck.dataset.ok = String(ok);
  } else {
    el.proofReveal.textContent = res.robotMove ? `${res.robotMove} (joué après vous)` : 'forfait';
    el.proofCheck.textContent = 'Non applicable : le robot triche dans ce mode.';
  }
  const robotResult = res.outcome === 'robot' ? 'win' : res.outcome === 'player' ? 'lose' : null;
  showMove('robot', res.robotMove, { result: robotResult });
  const card = $('player-move-icon').closest('.move-card');
  if (res.outcome === 'player') card.dataset.result = 'win'; else if (res.outcome === 'robot') card.dataset.result = 'lose';

  const s = match.record(res, playerMove);
  esp32.sendResult(res.outcome, [s.player, s.robot], s.over);
  const n = s.rounds.length;
  addHistory(s.rounds[n - 1], n);
  renderScore();

  sound.play({ player: 'win', robot: 'lose', draw: 'draw', void: 'draw' }[res.outcome]); sound.buzz(res.outcome === 'player' ? [60, 40, 60] : 120);
  if (res.outcome === 'player') { say('Vous gagnez la manche !', 'win'); mood('lose'); robotSaysKind('playerWins'); }
  else if (res.outcome === 'robot') {
    say(mode === 'impossible' ? `Le robot gagne : ${res.reason}.` : 'Le robot gagne la manche.', 'lose'); mood('win');
    robotSaysKind(mode === 'impossible' ? 'robotWinsCheat' : 'robotWins');
  } else {
    say(res.outcome === 'void' ? 'Geste illisible : manche rejouée.' : 'Égalité : manche rejouée.', 'draw'); mood(mode === 'impossible' ? 'cheat' : 'idle');
    robotSaysKind('draw');
  }
  if (s.over) endMatch(s);
}

function endMatch(s) {
  stats = updateStats(stats, { mode, winner: s.winner });
  if (store) saveStats(store, stats);
  renderStats();
  el.end.classList.remove('is-hidden');
  el.end.dataset.winner = s.winner;
  el.endText.textContent = s.winner === 'player'
    ? `Victoire ${s.player} à ${s.robot} en ${MODES[mode].toLowerCase()}. Bravo !`
    : `Le robot gagne ${s.robot} à ${s.player} en ${MODES[mode].toLowerCase()}.`;
  say(s.winner === 'player' ? 'Partie gagnée !' : 'Partie perdue.', s.winner === 'player' ? 'win' : 'lose');
  robotSaysKind(s.winner === 'player' ? 'matchLost' : 'matchWon');
  lastEnd = { mode, winner: s.winner, score: [s.player, s.robot], streak: stats.streak };
  if (s.winner === 'player') { board = addToBoard(board, lastEnd); if (store) saveBoard(store, board); }
  renderBoard(); $('share-status').textContent = '';
  $('btn-new-match').focus();
}

let board = store ? loadBoard(store) : [];
let lastEnd = null;
function renderBoard() {
  $('board-list').replaceChildren(...board.map((e, i) => { const li = document.createElement('li'); li.textContent = boardLine(e, i).slice(boardLine(e, i).indexOf('. ') + 2); return li; }));
  $('board-empty').classList.toggle('is-hidden', board.length > 0);
}
$('btn-share-copy').addEventListener('click', async () => {
  if (!lastEnd) return;
  const t = summaryText(lastEnd);
  try { await navigator.clipboard.writeText(t); $('share-status').textContent = 'Résumé copié : ' + t; }
  catch { $('share-status').textContent = 'Copie impossible ici. Résumé : ' + t; }
});
$('btn-share-image').addEventListener('click', () => {
  if (!lastEnd) return;
  const c = document.createElement('canvas'); c.width = 600; c.height = 315;
  drawShareCard(c.getContext('2d'), lastEnd);
  c.toBlob((blob) => {
    if (!blob) { $('share-status').textContent = 'Image indisponible sur ce navigateur.'; return; }
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = 'pierre-feuille-ciseaux.png'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('share-status').textContent = 'Image enregistrée dans vos téléchargements.';
  }, 'image/png');
});
renderBoard();

function newMatch() {
  match = createMatch({ target: TARGET });
  el.end.classList.add('is-hidden'); delete el.end.dataset.winner;
  el.history.replaceChildren(); el.historyEmpty.classList.remove('is-hidden');
  renderScore(); renderMode(); armRobot();
  say('Choisissez un coup ou lancez la manche avec la caméra.');
  setBusy(false);
  if (auto && cameraActive && detectorReady) autoLoop();
}

// ---- coup choisi au bouton ou au clavier ---------------------------------------------
const byButton = (move) => playRound(async () => { say('Hop !', 'count'); sound.play('go'); await wait(reduced ? 0 : 250); return move; });
buttons.forEach((b) => b.addEventListener('click', () => byButton(b.dataset.move)));
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (/^(input|textarea|select)$/i.test(e.target?.tagName ?? '')) return;
  const move = { p: 'ROCK', f: 'PAPER', c: 'SCISSORS' }[e.key.toLowerCase()];
  if (move) { e.preventDefault(); byButton(move); }
});

// ---- coup lu par la caméra ----------------------------------------------------------
const camera = createCamera({
  videoEl: el.video,
  onState: (s) => {
    cameraActive = s.state === 'active';
    el.frame.dataset.state = cameraActive ? 'active' : 'idle';
    el.btnCam.textContent = cameraActive ? 'Arrêter la caméra' : 'Démarrer la caméra';
    el.camAlert.textContent = s.message ?? '';
    el.camText.textContent = { idle: 'Caméra arrêtée.', requesting: 'Autorisation de la caméra demandée…', active: 'Caméra active.' }[s.state] ?? 'Caméra indisponible : jouez avec les boutons.';
    el.placeholder.textContent = cameraActive ? '' : 'Caméra arrêtée. Jouez avec les boutons ou démarrez la caméra.';
    if (!cameraActive) { loopGen += 1; auto = false; detectorReady = false; setAutoUi(); }
    setBusy(busy);
  },
});

el.btnCam.addEventListener('click', async () => {
  if (cameraActive) { camera.stop(); return; }
  const ok = await camera.start();
  if (!ok) return;
  el.camText.textContent = 'Caméra active. Chargement de la détection de la main…';
  try {
    await detector.init(); detectorReady = true;
    el.camText.textContent = 'Caméra active : la partie démarre toute seule. Montrez votre main au « Hop ! ».';
    startAuto();
  }
  catch (e) { el.camText.textContent = 'Détection de la main indisponible (réseau ?). Jouez avec les boutons.'; detectorReady = false; setBusy(busy); console.error('[rps]', e); }
});

let recording = false;
// Luminosité : image réduite 16 x 12 échantillonnée toutes les 600 ms.
const lumaCanvas = document.createElement('canvas'); lumaCanvas.width = 16; lumaCanvas.height = 12;
let lumaAt = 0; let lumaValue = null;
function sampleLuma() {
  const now = performance.now();
  if (now - lumaAt < 600) return lumaValue;
  lumaAt = now;
  try { const c = lumaCanvas.getContext('2d', { willReadFrequently: true }); c.drawImage(el.video, 0, 0, 16, 12); lumaValue = meanLuma(c.getImageData(0, 0, 16, 12).data); } catch { lumaValue = null; }
  return lumaValue;
}
// Détection en continu pendant le décompte (aperçu en direct) ; seules les images après « Hop ! » servent à lire le coup.
function startWindow() {
  const gen = ++loopGen; collecting = []; recording = false;
  const step = () => {
    if (gen !== loopGen || !collecting) return;
    const f = () => {
      if (gen !== loopGen || !collecting) return;
      let count = null; let seen = false; let lm = null;
      if (el.video.readyState >= 2 && detector.state === 'ready') {
        const res = detector.detect(el.video, performance.now());
        seen = res.detected; lm = res.detected ? res.landmarks : null;
        if (res.detected) {
          try {
            const pts = res.worldLandmarks ?? toIsotropic(res.landmarks, el.video.videoWidth, el.video.videoHeight);
            count = moveFromFingers(analyzeHand(pts, thresholds ?? {}).fingers);
          } catch { count = null; }
        }
        if (recording) collecting.push(count);
        lookAt(lm ? 1 - lm[0].x : NaN, lm ? lm[0].y : NaN);
        const m = (liveMove(count));
        const q = assessFraming({ landmarks: lm, luma: sampleLuma(), aspect: (el.video.videoWidth || 4) / (el.video.videoHeight || 3) });
        el.camText.textContent = q.ok ? 'Caméra active. Cadrage correct.' : q.message;
        $('player-move-text').textContent = !seen ? 'Je ne vois pas votre main' : m ? 'Je vois : ' + MOVE_LABEL[m] : 'Je vois votre main…';
      }
      step();
    };
    if (el.video.requestVideoFrameCallback) el.video.requestVideoFrameCallback(f); else requestAnimationFrame(f);
  };
  step();
}
const liveMove = (move) => move;

const timerBar = $('timer-bar');
function cameraMove() {
  return async () => {
    showMove('robot', 'ROCK', { text: 'Le robot s’apprête…' }); shake(true);
    startWindow();
    for (let i = 0; i < 3; i += 1) { say(COUNTDOWN[i], 'count'); sound.play('tick'); await wait(reduced ? 300 : SPEEDS[settings.speed]); }
    say(COUNTDOWN[3], 'count'); sound.play('go'); shake(false);
    recording = true; await wait(WINDOW_MS);
    const counts = collecting ?? []; collecting = null; recording = false; loopGen += 1;
    // Aucune main vue, onglet masqué ou caméra arrêtée : on annule la manche au lieu de la compter (correctif D2).
    if (!counts.some((c) => c !== null) || document.hidden || !cameraActive) return CANCELLED;
    const read = readMove(counts);
    return read ? read.move : null;
  };
}
function setAutoUi() {
  el.btnPlayCam.textContent = auto ? 'Mettre en pause' : 'Reprendre le jeu automatique';
  el.btnPlayCam.setAttribute('aria-pressed', String(auto));
}
async function autoLoop() {
  if (autoRunning) return;
  autoRunning = true;
  try {
    while (auto && cameraActive && detectorReady) {
      if (match.state.over) break; // « Nouvelle partie » relancera la boucle
      if (!busy) {
        timerBar.dataset.run = 'true';
        await playRound(cameraMove());
        timerBar.dataset.run = 'false';
      }
      if (!auto || match.state.over) break;
      await wait(reduced ? 600 : PAUSE_MS);
    }
  } finally { autoRunning = false; timerBar.dataset.run = 'false'; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && auto) { auto = false; setAutoUi(); say('Jeu en pause : l’onglet est masqué. Reprenez quand vous voulez.', 'idle'); }
});
function startAuto() { auto = true; setAutoUi(); autoLoop(); }
el.btnPlayCam.addEventListener('click', () => { if (auto) { auto = false; setAutoUi(); say('Jeu en pause. Les boutons restent actifs.', 'idle'); } else startAuto(); });

// ---- mode, statistiques, nouvelle partie ----------------------------------------------
radios.forEach((r) => r.addEventListener('change', () => {
  if (!r.checked || busy) return;
  mode = r.value; if (store) saveMode(store, mode);
  newMatch();
  say(mode === 'impossible' ? 'Mode impossible : le robot triche et gagne toujours.' : mode === 'adaptive' ? 'Mode adaptatif : le robot apprend vos habitudes.' : 'Mode normal : le robot joue équitablement.', mode === 'impossible' ? 'lose' : 'idle');
}));
const setSpeed = $('set-speed'); const setTarget = $('set-target');
setSpeed.value = settings.speed; setTarget.value = String(settings.target);
$('timer-bar').dataset.speed = settings.speed;
function applySettings() {
  settings = { speed: setSpeed.value, target: Number(setTarget.value) };
  if (store) saveSettings(store, settings);
  $('timer-bar').dataset.speed = settings.speed;
  if (settings.target !== TARGET) { TARGET = settings.target; newMatch(); }
}
setSpeed.addEventListener('change', applySettings); setTarget.addEventListener('change', applySettings);
$('btn-new-match').addEventListener('click', () => { newMatch(); if (auto && cameraActive && detectorReady) autoLoop(); });
const btnSound = $('btn-sound');
const renderSound = () => { btnSound.textContent = sound.enabled ? 'Son : activé' : 'Son : coupé'; btnSound.setAttribute('aria-pressed', String(sound.enabled)); };
btnSound.addEventListener('click', () => { sound.enabled = !sound.enabled; if (store) saveSound(store, sound.enabled); renderSound(); sound.play('go'); });
renderSound();
$('btn-reset-stats').addEventListener('click', () => { stats = emptyStats(); board = []; if (store) { saveStats(store, stats); saveBoard(store, board); } renderStats(); renderBoard(); });
$('chk-esp32').addEventListener('change', (e) => { if (e.target.checked) { if (!esp32.enable()) e.target.checked = false; } else esp32.disable(); });
window.addEventListener('pagehide', () => { try { camera.stop(); } catch { /* déjà arrêtée */ } });
window.addEventListener('error', (e) => { el.errors.textContent = `Erreur : ${e.message}`; });

renderStats(); newMatch();
if (!store) el.modeNote.textContent += ' (Stockage du navigateur indisponible : statistiques non conservées.)';
