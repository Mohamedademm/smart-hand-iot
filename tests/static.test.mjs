import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../web-app/${p}`, import.meta.url), 'utf8');

test('le squelette (canvas) est en miroir comme la vidéo (défaut B3 de Boss)', () => {
  const css = read('css/style.css');
  assert.match(css, /\.video-frame\.is-mirrored video,\s*\.video-frame\.is-mirrored canvas\s*\{\s*transform:\s*scaleX\(-1\)/);
});

test('la boucle de détection est protégée par un jeton de génération (défaut B1)', () => {
  const app = read('js/app.js');
  assert.match(app, /function frame\(gen\)\s*\{\s*if \(!running \|\| gen !== loopGen\) return;/);
  assert.match(app, /loopGen \+= 1/);
});

test('aucune republication si aucune image récente (défaut B2)', () => {
  const app = read('js/app.js');
  assert.match(app, /performance\.now\(\) - lastFrameAt < 500/);
});

test('index.html : aucun style en ligne et CSP présente', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.match(html, /Content-Security-Policy/);
});

test('le calibrage est branché : seuils appliqués à l\'analyse, pas de publication pendant le calibrage', () => {
  const app = read('js/app.js');
  assert.match(app, /analyzeHand\(pts, thresholds \?\? \{\}\)/);
  assert.ok(app.includes('if (link && !busy()) link.publishGesture'));
  assert.ok(app.includes('!busy() && stab.present'));
  const html = read('index.html');
  for (const id of ['calib-panel', 'btn-calib-start', 'btn-calib-reset', 'calib-message', 'calib-progress']) assert.match(html, new RegExp(`id="${id}"`));
});

test('publication automatique : tests avant déploiement, déclenchée par web-app/, droits limités', () => {
  const wf = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  assert.match(wf, /branches: \[main\]/);
  assert.match(wf, /'web-app\/\*\*'/);
  assert.match(wf, /permissions:\s*\n\s*contents: write/);
  assert.ok(wf.indexOf('npm test') < wf.indexOf('git push'));
  assert.doesNotMatch(wf, /pull_request_target/);
});

test("le test de précision est branché : aucune publication MQTT pendant le test, panneau présent", () => {
  const app = read("js/app.js");
  assert.ok(app.includes('const busy = () => calibrator.active || accTest.active;'));
  assert.ok(app.includes('if (accTest.active) stepAccuracy('));
  const html = read("index.html");
  for (const id of ["acc-panel", "btn-acc-start", "btn-acc-cancel", "btn-acc-copy", "acc-result", "acc-message", "acc-progress"]) assert.match(html, new RegExp("id=\"" + id + "\""));
});

test('la pose est transmise au contrat et au firmware (bad_pose des deux côtés)', () => {
  assert.ok(read('js/app.js').includes('link.publishGesture(g.count, { pose: stablePose })'));
  assert.ok(read('js/mqtt.js').includes('pose: opts.pose'));
  const ino = readFileSync(new URL('../esp32/sketch.ino', import.meta.url), 'utf8');
  assert.ok(ino.includes('reject("bad_pose"') && ino.includes('POSE_NAMES'));
  assert.ok(readFileSync(new URL('../documentation/CONTRAT-MQTT.md', import.meta.url), 'utf8').includes('bad_pose'));
});

test('vercel.json publie web-app/ sans build (sinon 404 à la racine du dépôt)', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(v.outputDirectory, 'web-app');
  assert.equal(v.buildCommand, null);
  assert.ok(readFileSync(new URL('../web-app/index.html', import.meta.url), 'utf8').length > 1000);
});

test('page Pierre-Feuille-Ciseaux : CSP, aucun style en ligne, ids utilisés par le script, liens dans les deux sens', () => {
  const html = read('rps.html');
  const js = read('js/rpsApp.js');
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(read('css/rps.css'), /@import|url\(\s*['"]?https?:/);
  for (const id of new Set([...js.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map((m) => m[1]))) assert.match(html, new RegExp('id="' + id + '"'), 'id manquant : ' + id);
  for (const m of ['ROCK', 'PAPER', 'SCISSORS']) assert.match(html, new RegExp('id="m-' + m + '"'));
  assert.match(html, /name="mode"[^>]*value="impossible"/);
  assert.match(html, /href="index\.html"/);
  assert.match(read('index.html'), /href="rps\.html"/);
  assert.doesNotMatch(js, /innerHTML|eval\(|publish|mqtt/i, "la page jeu ne parle MQTT que via rps/esp32.js et n'injecte pas de HTML");
  assert.match(js, /chk-esp32/);
  assert.match(html, /<input id="chk-esp32" type="checkbox">/, "envoi à l'ESP32 désactivé par défaut (case non cochée)");
});

test('partage et accessibilité : balises Open Graph, langue, titre, lien d’évitement sur les deux pages', () => {
  for (const p of ['index.html', 'rps.html']) {
    const h = read(p);
    assert.match(h, /<html lang="fr"/);
    assert.match(h, /property="og:title"/);
    assert.match(h, /property="og:description"/);
    assert.match(h, /<title>[^<]{5,}<\/title>/);
    assert.match(h, /class="skip-link"/);
    assert.match(h, /<main[^>]*id="main"/);
  }
});

test('vague 3 : robot vivant et partage branchés, ids présents, aucune donnée envoyée', () => {
  const js = read('js/rpsApp.js'); const html = read('rps.html');
  for (const id of ['btn-share-copy', 'btn-share-image', 'share-status', 'board-list', 'board-empty']) assert.match(html, new RegExp('id="' + id + '"'));
  for (const f of ['pickLine', 'thinkDelay', 'eyeOffset', 'summaryText', 'drawShareCard', 'addToBoard']) assert.ok(js.includes(f), f);
  assert.doesNotMatch(read('js/rps/share.js') + read('js/rps/robot.js'), /fetch\(|XMLHttpRequest|mqtt|localStorage|document\./);
});

test('D1 : le robot s’engage avant le clic (empreinte armée hors de la manche, boutons inactifs sinon)', () => {
  const js = read('js/rpsApp.js');
  const pr = js.slice(js.indexOf('async function playRound'), js.indexOf('async function reveal'));
  assert.doesNotMatch(pr, /commitMove|armRobot\(\)/, 'playRound ne doit pas engager le coup avant la lecture du joueur');
  assert.match(pr, /!robotReady\(\)/);
  assert.ok(pr.indexOf('getPlayerMove()') > -1 && js.includes('armRobot();'), 'armé à la création de la partie');
  assert.match(js.slice(js.indexOf('async function armRobot'), js.indexOf('const robotReady')), /commitMove/);
});

test('D2 : sans main, onglet masqué ou caméra arrêtée, la manche est annulée et le jeu se met en pause', () => {
  const js = read('js/rpsApp.js');
  assert.match(js, /return CANCELLED/);
  assert.match(js, /document\.hidden \|\| !cameraActive/);
  assert.match(js, /playerMove === CANCELLED/);
  assert.match(js, /visibilitychange/);
  assert.doesNotMatch(js, /Aucune main vue : placez-la/);
});

test('vercel.json : en-têtes de sécurité, caméra limitée à la page elle-même', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const h = Object.fromEntries(v.headers[0].headers.map((x) => [x.key, x.value]));
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  assert.equal(h['X-Frame-Options'], 'DENY');
  assert.equal(h['Referrer-Policy'], 'no-referrer');
  assert.match(h['Permissions-Policy'], /camera=\(self\)/);
  assert.match(h['Permissions-Policy'], /microphone=\(\)/);
});

test('SRI : mqtt.min.js (version épinglée) est chargé avec une empreinte sha384 sur les deux pages', () => {
  for (const p of ['index.html', 'rps.html']) {
    const m = read(p).match(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/mqtt@5\.16\.1\/dist\/mqtt\.min\.js"([^>]*)>/);
    assert.ok(m, p);
    assert.match(m[1], /integrity="sha384-[A-Za-z0-9+/]{64}"/);
    assert.match(m[1], /crossorigin="anonymous"/);
  }
});
