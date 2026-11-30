'use strict';
/*
 * Tests der Oberfläche im Browser mit dem Simulator (Playwright, Chromium).
 * Start: npm run test:ui   ·  lokal mit installiertem Chrome: PW_CHANNEL=chrome npm run test:ui
 * Jeder Test trägt die Nummer der Anforderung aus docs/ANFORDERUNGEN.md.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const BASE = 'file://' + path.resolve(__dirname, '..', 'index.html');
const URL = BASE + '?demo=1';            /* die meisten Tests laufen im Vorführbetrieb mit Simulator */
let browser;
test.before(async () => { browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--no-sandbox'] }); });
test.after(async () => { await browser.close(); });

/* Jede Prüfung beginnt mit leerem Speicher in einem eigenen Browser-Profil */
async function open(hash) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'de-DE' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL + (hash || ''));
  await page.waitForFunction("typeof S !== 'undefined' && S.dev && S.last && S.runs.length > 0");
  await page.evaluate('S.dev.speed = 60');
  return { ctx, page, errors };
}
const done = async (o) => { assert.deepEqual(o.errors, [], 'keine Fehler in der Browser-Konsole'); await o.ctx.close(); };

test('A-04 Lauf im Simulator: Equilibrieren, Injektion, Ende, Speicherung, Auswertung', async () => {
  const o = await open('#messen'), p = o.page;
  await p.fill('#inName', 'Testlauf'); await p.click('#btnStart');
  await p.waitForFunction("location.hash === '#auswertung'", null, { timeout: 60000 });
  const r = await p.evaluate("({ n: S.runs.length, name: S.runs[0].name, pts: S.runs[0].data.t.length, end: S.runs[0].data.t.at(-1), peaks: S.aRes.peaks.map(q => q.name), hash: S.runs[0].hash.length, phase: S.phase, method: !!S.runs[0].method.gradient })");
  assert.equal(r.n, 2); assert.equal(r.name, 'Testlauf'); assert.equal(r.phase, 'idle');
  assert.ok(r.pts > 8000 && Math.abs(r.end - 14) < 0.05, 'Lauf dauert 14 min bei 10 Hz');
  assert.deepEqual(r.peaks.filter(Boolean), ['Koffein', 'Benzotriazol', 'Carbamazepin', 'Diclofenac']);
  assert.equal(r.hash, 64, 'A-40 Prüfsumme vorhanden'); assert.ok(r.method, 'A-41 Methode am Lauf gespeichert');
  await done(o);
});

test('A-05 Überdruck bricht den Lauf ab und stoppt die Pumpen (im Lauf und beim Equilibrieren)', async () => {
  const o = await open('#messen'), p = o.page;
  await p.click('#btnStart');
  await p.waitForFunction("S.phase === 'run' && S.run.data.t.length > 200", null, { timeout: 30000 });
  await p.evaluate('S.run.method.pmax = 3');                       /* Simulator liefert rund 6 bar */
  await p.waitForFunction("S.runs.length === 2 && S.phase === 'idle'", null, { timeout: 30000 });
  const r = await p.evaluate("({ aborted: S.runs[0].aborted, reason: S.runs[0].reason, flow: S.dev.flowSet })");
  assert.equal(r.aborted, true); assert.equal(r.reason, 'overpressure'); assert.equal(r.flow, 0);
  await p.evaluate("location.hash = '#messen'; S.dev.send('FLOW 1'); S.methods[0].pmax = 3"); await p.waitForFunction('S.last.press > 5', null, { timeout: 20000 });
  await p.click('#btnStart'); await p.waitForFunction("S.phase === 'idle' && S.dev.flowSet === 0", null, { timeout: 20000 });
  assert.equal(await p.evaluate('S.runs.length'), 2, 'beim Equilibrieren abgebrochen: kein neuer Lauf');
  await done(o);
});

test('A-08 Sequenz arbeitet die Probenliste ab und fragt vor jeder Probe', async () => {
  const o = await open('#sequenz'), p = o.page;
  await p.click('#qAdd'); await p.click('#qAdd'); await p.click('#qStart');
  for (let i = 0; i < 2; i++) { await p.waitForSelector('#dlg[open]', { timeout: 60000 }); await p.waitForTimeout(150); await p.click('#dlgYes'); await p.waitForTimeout(300); }
  await p.waitForFunction('!S.seq.running', null, { timeout: 60000 });
  assert.deepEqual(await p.evaluate("S.seq.rows.map(r => r.status)"), ['done', 'done']);
  assert.equal(await p.evaluate('S.runs.length'), 3);
  await done(o);
});

test('A-23 / A-42 Kalibrierung, Quantifizierung, Verfall bei geänderter Methode, Speichern der Auswertung', async () => {
  const o = await open('#kalibrierung'), p = o.page;
  await p.click('#cExample'); await p.waitForFunction('S.runs.length === 4'); await p.click('#cSave');
  await p.evaluate("location.hash = '#auswertung'"); await p.waitForTimeout(200);
  await p.selectOption('#aSel', await p.evaluate("S.runs.find(r => r.type === 'sample').id")); await p.waitForTimeout(300);
  const conc = await p.evaluate("S.aRes.peaks.filter(q => q.name).map(q => concOf(S.aRun, q).v)");
  assert.equal(conc.length, 4); conc.forEach(v => assert.ok(v > 0.3 && v < 5, 'Konzentration plausibel: ' + v));
  await p.locator('button[data-rmpk="0"]').click(); await p.click('#aSave');
  await p.waitForFunction("S.auditLog.some(a => a.action === 'analysis saved')"); await p.waitForTimeout(300); await p.reload();
  await p.waitForFunction("typeof S !== 'undefined' && S.runs.length === 4 && S.aRun"); 
  await p.selectOption('#aSel', await p.evaluate("S.runs.find(r => r.type === 'sample').id")); await p.waitForTimeout(300);
  assert.equal(await p.evaluate('S.aEdits.removed.length'), 1, 'A-42 manuelle Änderung bleibt nach dem Neuladen erhalten');
  await p.evaluate("location.hash = '#methoden'"); await p.waitForTimeout(200);
  await p.fill('#mEditor input[data-f="flow"]', '0.8'); await p.click('#mSave'); await p.waitForTimeout(200);
  assert.equal(await p.evaluate('String(S.methods[0].calibration)'), 'undefined', 'A-23 Kalibrierung verfällt');
  await done(o);
});

test('A-44 Messbericht enthält alle Teile und kennzeichnet simulierte Daten', async () => {
  const o = await open('#auswertung'), p = o.page;
  await p.waitForFunction("S.aRun && S.aHash !== 'unknown'"); await p.click('#aReport'); await p.waitForSelector('#report h1');
  const txt = await p.textContent('#report');
  for (const w of ['Messbericht', 'Simulierte Daten', 'Methode', 'Chromatogramm', 'Ergebnis', 'Kalibrierung', 'Prüfsumme Rohdaten', 'stimmt', 'Software-Version', 'Unterschrift']) assert.ok(txt.includes(w), 'Bericht enthält „' + w + '“');
  assert.ok((await p.getAttribute('#report img', 'src')).startsWith('data:image/png'), 'Chromatogramm ist als Bild enthalten');
  await done(o);
});

test('A-47 Veränderte Rohdaten werden beim Import und beim Öffnen erkannt', async () => {
  const o = await open('#laeufe'), p = o.page;
  const run = await p.evaluate('JSON.parse(JSON.stringify(S.runs[0]))');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chromalog-'));
  const good = path.join(dir, 'ok.json'), bad = path.join(dir, 'veraendert.json');
  fs.writeFileSync(good, JSON.stringify(run));
  run.data.uv[4000] += 25; run.name = 'manipuliert'; fs.writeFileSync(bad, JSON.stringify(run));
  await p.setInputFiles('#runFile', good); await p.waitForFunction("S.runs.length === 2 && S.auditLog.some(a => a.action === 'run imported')"); await p.waitForTimeout(300);
  assert.equal(await p.evaluate('!!S.runs[0].hashMismatch'), false, 'unveränderte Datei wird angenommen');
  await p.setInputFiles('#runFile', bad); await p.waitForFunction('S.runs.length === 3 && S.runs[0].hashMismatch === true', null, { timeout: 10000 });
  assert.equal(await p.evaluate('S.runs[0].hashMismatch'), true, 'veränderte Datei wird markiert');
  await p.evaluate("openAnalysis(S.runs[0].id)"); await p.waitForFunction("S.aHash === 'bad'");
  await p.evaluate("openAnalysis(S.runs[1].id)"); await p.waitForFunction("S.aHash === 'ok'");
  /* Veränderung im Speicher ohne Import */
  await p.evaluate("S.runs[2].data.uv[10] += 1; openAnalysis(S.runs[2].id)"); await p.waitForFunction("S.aHash === 'bad'");
  assert.ok(await p.evaluate("S.auditLog.some(a => a.action.startsWith('checksum mismatch'))"), 'steht im Protokoll');
  await done(o);
});

test('A-58 Fließbild: verschieben, verbinden, Bauteil anlegen, Leitung löschen, bleibt erhalten', async () => {
  const o = await open('#steuerung'), p = o.page;
  await p.waitForSelector('#flowInner .node'); await p.click('#ctlEdit');
  const before = await p.evaluate("({ links: ctlL().links.length, parts: ctlL().parts.length, y: ctlL().parts.find(q => q.key === 'anteilb').y, zoom: CTL.zoom })");
  assert.equal(before.zoom, 1, 'am großen Bildschirm ohne Verkleinerung');
  const bb = await p.locator('#flowInner .node:has-text("Anteil B")').boundingBox();
  await p.mouse.move(bb.x + 60, bb.y + 30); await p.mouse.down(); await p.mouse.move(bb.x + 60, bb.y + 150, { steps: 5 }); await p.mouse.up();
  assert.equal(await p.evaluate("document.querySelector('#partDlg').open"), false, 'Ziehen öffnet keine Einstellungen');
  await p.click('#toolLink');
  await p.locator('#flowInner .node:has-text("Anteil B")').click(); await p.locator('#flowInner .node:has-text("Pumpe (Fluss gesamt)")').click();
  await p.click('#ctlAdd'); await p.locator('#libDlg button[data-lib="leak"]').click(); await p.locator('#partDlg button[data-x="ok"]').click();
  const a = await p.evaluate("({ links: ctlL().links.length, parts: ctlL().parts.length, y: ctlL().parts.find(q => q.key === 'anteilb').y, cfg: S.console.filter(l => l.includes('CFG leck')).pop() })");
  assert.equal(a.links, before.links + 1); assert.equal(a.parts, before.parts + 1); assert.equal(a.y, before.y + 120); assert.equal(a.cfg, '> CFG leck LIMIT 13 ALL 0');
  const freeLine = `(() => { const r = document.querySelector('#flowSvg').getBoundingClientRect();
    for (const h of document.querySelectorAll('#flowSvg path.hit')) { const q = h.getPointAtLength(h.getTotalLength() / 2), x = r.x + q.x, y = r.y + q.y; if (document.elementFromPoint(x, y) === h) return [x, y]; }
    return null; })()`;
  assert.equal(await p.evaluate(freeLine), null, 'Leitungen sind nur mit dem Werkzeug „Löschen“ antippbar');
  await p.click('#toolDel'); const pt = await p.evaluate(freeLine); assert.ok(pt, 'eine frei liegende Leitung gefunden');
  await p.mouse.click(pt[0], pt[1]);
  assert.equal(await p.evaluate('ctlL().links.length'), before.links, 'Antippen der Leitung löscht sie');
  await p.reload(); await p.waitForFunction("typeof CTL !== 'undefined' && CTL.layouts.length");
  assert.equal(await p.evaluate('ctlL().parts.length'), before.parts + 1, 'Aufbau bleibt nach dem Neuladen erhalten');
  await done(o);
});

test('A-75 Fließbild am Handy: Symbole, Werkzeuge per Fingertipp, Leitungskette, passive Symbole, Aufräumen', async () => {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 820 }, locale: 'de-DE', hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(String(e)));
  await p.goto(URL + '#steuerung'); await p.waitForFunction("typeof S !== 'undefined' && S.dev && S.last"); await p.waitForSelector('#flowInner .node.sym svg');
  assert.ok(await p.evaluate('CTL.zoom < 1 && CTL.zoom >= 0.55'), 'breiter Aufbau wird verkleinert, bleibt aber lesbar');
  assert.equal(await p.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, 'Seite läuft nicht seitlich über');
  const node = n => p.locator('#flowInner .node:has-text("' + n + '")');
  await p.tap('#ctlEdit'); await p.tap('#toolLink');
  const l0 = await p.evaluate('ctlL().links.length');
  await node('Autozero').tap(); await node('UV-LED').tap(); await node('Temperaturfühler').tap();
  assert.equal(await p.evaluate('ctlL().links.length'), l0 + 2, 'drei Tipps ergeben eine Kette aus zwei Leitungen');
  await node('UV-LED').tap();
  assert.equal(await p.evaluate('ctlL().links.length'), l0 + 2, 'eine vorhandene Leitung wird nicht doppelt gezogen');
  /* passives Symbol: kein Dialog, keine Anmeldung beim Gerät, nicht im Reiter „Messen“ */
  await p.evaluate('S.console.length = 0'); await p.tap('#ctlAdd'); await p.locator('#libDlg button[data-lib="tee"]').tap();
  assert.equal(await p.evaluate("document.querySelector('#partDlg').open"), false);
  const tee = await p.evaluate("({ kind: ctlL().parts.at(-1).kind, cfg: S.console.some(l => l.includes('CFG')), mess: [...document.querySelectorAll('#mParts .nn')].some(e => e.textContent.includes('T-Stück')), tool: CTL.tool })");
  assert.deepEqual(tee, { kind: 'symbol', cfg: false, mess: false, tool: 'move' });
  /* Werkzeug „Verschieben“: Antippen öffnet die Einstellungen, dort lässt sich das Symbol wählen */
  await node('T-Stück').tap(); await p.waitForSelector('#partDlg[open]');
  await p.locator('#partDlg button[data-icon="waste"]').tap(); await p.fill('#pf_name', 'Auslass'); await p.locator('#partDlg button[data-x="ok"]').tap();
  assert.deepEqual(await p.evaluate("({ icon: ctlL().parts.at(-1).icon, name: ctlL().parts.at(-1).name })"), { icon: 'waste', name: 'Auslass' });
  /* Aufräumen: passt in die Bildschirmbreite, nichts liegt übereinander */
  await p.tap('#ctlTidy');
  const t = await p.evaluate("({ xs: ctlL().parts.map(q => q.x + ',' + q.y), maxX: Math.max(...ctlL().parts.map(q => q.x)) + 120, width: document.querySelector('#flow').clientWidth, zoom: CTL.zoom })");
  assert.equal(new Set(t.xs).size, t.xs.length, 'kein Symbol liegt auf einem anderen'); assert.ok(t.maxX * t.zoom <= t.width + 1, 'passt ohne seitliches Schieben: ' + JSON.stringify(t));
  /* Werkzeug „Löschen“ */
  const n0 = await p.evaluate('ctlL().parts.length'); await p.tap('#toolDel'); await node('Auslass').tap(); await p.waitForSelector('#dlg[open]'); await p.tap('#dlgYes');
  await p.waitForFunction('ctlL().parts.length === ' + (n0 - 1));
  /* außerhalb von „Bearbeiten“ öffnet ein Tipp das Bedienfenster */
  await p.tap('#ctlEdit'); await node('UV-LED').tap(); await p.waitForSelector('#opDlg[open]'); await p.locator('#opBody button:has-text("An")').tap();
  assert.equal(await p.evaluate('CTL.values.led'), '1'); assert.ok(await p.evaluate("document.querySelector('#flowInner .node.sym.active .nn').textContent.length > 0"), 'eingeschaltetes Bauteil ist farbig');
  assert.deepEqual(errors, []); await ctx.close();
});

test('A-59 / A-60 / A-63 / A-65 / A-74 Bedienfenster, Ablauf, „Alles stopp“, Sperre im Methodenlauf, Lecksensor, Neuanmeldung', async () => {
  const o = await open('#steuerung'), p = o.page;
  await p.waitForSelector('#flowInner .node'); await p.evaluate('S.dev.speed = 1');
  /* A-74: Bauteil im Fließbild anklicken öffnet das Bedienfenster */
  assert.equal(await p.evaluate("document.querySelectorAll('#flowInner .node button').length"), 0, 'im Fließbild selbst gibt es keine Bedienknöpfe');
  await p.locator('#flowInner .node:has-text("Säulenheizung")').click(); await p.waitForSelector('#opDlg[open]');
  assert.ok(await p.evaluate("document.querySelector('#flowInner .node.sel .nn').textContent.includes('Säulenheizung')"), 'gewähltes Bauteil ist markiert');
  await p.fill('#opBody input[data-role="value"]', '45'); await p.locator('#opBody button:has-text("An")').click();
  assert.equal(await p.evaluate('CTL.values.heizung'), 45);
  await p.waitForFunction("document.querySelector('#opBody [data-live]').textContent !== '–'", null, { timeout: 10000 });
  await p.click('#opClose'); await p.waitForFunction("!document.querySelector('#opDlg').open && !document.querySelector('#flowInner .node.sel')");
  assert.ok(await p.evaluate("document.querySelector('#flowInner .node[data-id=\"' + ctlL().parts.find(q => q.key === 'heizung').id + '\"] .state').textContent.includes('45')"), 'Kachel zeigt den neuen Sollwert');
  await p.locator('#flowInner .node:has-text("Drucksensor")').click(); assert.equal(await p.evaluate("document.querySelector('#opDlg').open"), false, 'reine Anzeigen öffnen kein Fenster');
  await p.click('#prStart'); await p.waitForFunction('CTL.run && CTL.run.idx >= 3', null, { timeout: 20000 });
  await p.click('#ctlStopAll');
  let r = await p.evaluate("({ run: CTL.run, flow: S.dev.flowSet, heat: CTL.values.heizung, valve: CTL.values.inj, audit: S.auditLog.some(a => a.action === 'stop all') })");
  assert.equal(r.run, null); assert.equal(r.flow, 0); assert.equal(r.heat, '0'); assert.equal(r.valve, 'LOAD'); assert.ok(r.audit);
  /* Sperre: während eines Methodenlaufs sendet die Steuerung nichts */
  await p.evaluate("location.hash = '#messen'"); await p.click('#btnStart'); await p.waitForFunction("S.phase !== 'idle'");
  assert.equal(await p.evaluate("ctlSend(ctlL().parts.find(q => q.key === 'fluss'), 0.2)"), false, 'A-60 von der Methode gefahrenes Bauteil ist gesperrt');
  assert.equal(await p.evaluate("ctlSend(ctlL().parts.find(q => q.key === 'heizung'), 40)"), true, 'A-60 andere Bauteile bleiben im Lauf bedienbar');
  assert.ok(await p.evaluate("document.querySelector('#mParts .node.locked .nn').textContent.includes('Pumpe')"), 'gesperrte Kachel ist im Reiter Messen gekennzeichnet');
  await p.evaluate('ctlStopAll()'); await p.waitForFunction("S.phase === 'idle'");
  assert.equal(await p.evaluate('S.dev.flowSet'), 0, 'A-60 „Alles stopp“ bricht auch den Methodenlauf ab');
  /* A-63: Meldung des Lecksensors vom Gerät löst „Alles stopp“ in der App aus */
  await p.evaluate("S.dev.send('FLOW 1'); CTL.values.heizung = 40; onLine('E,STOP,leck')");
  const e = await p.evaluate("({ flow: S.dev.flowSet, heat: CTL.values.heizung, audit: S.auditLog.some(a => a.action === 'stop all' && a.detail.includes('leck')) })");
  assert.equal(e.flow, 0); assert.equal(e.heat, '0'); assert.ok(e.audit, 'steht mit dem Namen des Sensors im Protokoll');
  /* A-65: nach dem Neustart des Arduino werden die Bauteile neu angemeldet */
  await p.evaluate("window.sent = []; const send = S.dev.send.bind(S.dev); S.dev.send = c => { window.sent.push(c); send(c); }; onLine('READY ChromaLog-Uno 0.2')");
  const sent = await p.evaluate('window.sent');
  assert.ok(sent.indexOf('CLEAR') >= 0 && sent.indexOf('CFG heizung HEATER 8/12') > sent.indexOf('CLEAR') && sent.includes('WATCHDOG 10'), 'CLEAR, CFG und WATCHDOG nach READY: ' + sent.join(' | '));
  await done(o);
});

test('A-67 Methodenlauf fährt die Bauteile mit Rolle (Pumpe A/B, Injektionsventil)', async () => {
  const o = await open('#steuerung'), p = o.page;
  await p.waitForSelector('#flowInner .node');
  await p.evaluate(`(() => { const L = ctlL(); const mk = (lib, key, role) => { const q = ctlMake(lib, 40, 600); q.key = key; q.role = role; L.parts.push(q); };
    mk('syringe', 'pa', 'pumpA'); mk('syringe', 'pb', 'pumpB'); mk('hahn3', 'iv', 'inj'); ctlConfigure(true);
    window.sent = []; const send = S.dev.send.bind(S.dev); S.dev.send = c => { window.sent.push(c); send(c); }; })()`);
  await p.evaluate("location.hash = '#messen'"); await p.click('#btnStart');
  await p.waitForFunction("S.phase === 'run' && S.run.data.t.at(-1) > 5", null, { timeout: 60000 });
  const c = await p.evaluate('window.sent');
  assert.ok(c.includes('SET pa 0.95') && c.includes('SET pb 0.05'), 'Start mit 5 % B: A 0,95 und B 0,05 ml/min');
  assert.ok(c.indexOf('SET iv 20') >= 0 && c.indexOf('SET iv 110') > c.indexOf('SET iv 20'), 'Ventil: erst Laden (20), dann Injizieren (110)');
  const last = c.filter(l => l.startsWith('SET pb')).pop(); assert.ok(parseFloat(last.split(' ').pop()) > 0.3, 'Anteil B steigt im Gradienten: ' + last);
  const sum = parseFloat(c.filter(l => l.startsWith('SET pa')).pop().split(' ').pop()) + parseFloat(last.split(' ').pop()); assert.ok(Math.abs(sum - 1) < 0.002, 'A + B ergeben den Gesamtfluss: ' + sum);
  assert.ok(!c.some(l => l.startsWith('PCTB') || l.startsWith('FLOW')), 'keine unveränderten Methodenbefehle mehr');
  await p.click('#btnAbort'); await done(o);
});

test('A-73 Bauteile des Aufbaus erscheinen im Reiter „Messen“ und lassen sich dort bedienen', async () => {
  const o = await open('#messen'), p = o.page;
  await p.waitForSelector('#mParts .node');
  const active = "ctlL().parts.filter(q => q.kind !== 'symbol').length";
  assert.equal(await p.evaluate("document.querySelectorAll('#mParts .node').length"), await p.evaluate(active), 'alle Bauteile des Aufbaus, ohne die Symbole ohne Funktion');
  assert.equal(await p.evaluate("document.querySelector('#manCard').hidden"), true, 'feste Handsteuerung ist dann ausgeblendet');
  await p.locator('#mParts .node:has-text("Säulenheizung") button:has-text("An")').click();
  await p.locator('#mParts .node:has-text("Injektionsventil") button:has-text("Injizieren")').click();
  await p.waitForFunction("S.last.valve === 'INJECT' && CTL.meas.heizung > 22.2", null, { timeout: 20000 });
  assert.equal(await p.evaluate('CTL.values.heizung'), 40);
  assert.ok(await p.evaluate("[...document.querySelectorAll('#mParts .node')].find(n => n.textContent.includes('Drucksensor')).querySelector('[data-live]').textContent !== '–'"), 'Messwerte laufen mit');
  /* Bauteil ausblenden, anderer Aufbau, leerer Aufbau */
  await p.evaluate("ctlL().parts.find(q => q.key === 'heizung').onMess = false; ctlRenderNodes()");
  assert.equal(await p.evaluate("document.querySelectorAll('#mParts .node').length"), await p.evaluate(active + ' - 1'), 'ausgeblendetes Bauteil fehlt');
  await p.evaluate("location.hash = '#steuerung'"); await p.selectOption('#ctlSel', { label: 'Stufe 1 – UV-Detektor' }); await p.evaluate("location.hash = '#messen'");
  assert.equal(await p.evaluate("document.querySelectorAll('#mParts .node').length"), 8, 'Reiter Messen folgt dem gewählten Aufbau (Stufe 1 mit Messbereich)');
  await p.evaluate("ctlL().parts.length = 0; ctlRenderNodes()");
  assert.equal(await p.evaluate("document.querySelector('#mpCard').hidden && !document.querySelector('#manCard').hidden"), true, 'ohne Bauteile erscheint wieder die Handsteuerung');
  await p.click('#mpStop', { force: true }).catch(() => {});
  await done(o);
});

/* Nachgebildete Capacitor-Brücke: prüft, dass die App die Plugins so anspricht, wie deren Schnittstelle es vorsieht.
   Das ersetzt keinen Test auf einem echten Handy. */
const FAKE_CAPACITOR = `window.fake = { calls: [], read: null, notify: null, files: [] };
window.Capacitor = { isNativePlatform: () => true,
  nativePromise: (plugin, method, o) => { fake.calls.push(plugin + '.' + method + ' ' + JSON.stringify(o));
    if (method === 'requestSerialPermissions') return fake.noDevice ? Promise.reject('NO_DEVICE_ERROR') : Promise.resolve({ granted: true });
    if (method === 'requestDevice') return Promise.resolve({ deviceId: 'AA:BB', name: 'HMSoft' });
    if (method === 'getServices') return Promise.resolve({ services: [{ uuid: '0000FFE0-0000-1000-8000-00805F9B34FB' }] });
    if (method === 'writeFile') { if (o.directory === 'DOCUMENTS' && fake.noDocuments) return Promise.reject('denied'); fake.files.push(o); return Promise.resolve({ uri: 'file:///cache/' + o.path }); }
    return Promise.resolve({}); },
  nativeCallback: (plugin, method, o, cb) => { fake.calls.push(plugin + '.' + method + ' ' + JSON.stringify(o));
    if (method === 'registerReadCallback') fake.read = cb; if (method === 'addListener' && o.eventName.startsWith('notification|')) fake.notify = cb; } };`;
async function openNative() {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'de-DE' }); await ctx.addInitScript(FAKE_CAPACITOR);
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(URL + '#system'); await page.waitForFunction("typeof S !== 'undefined' && S.dev && S.last");
  return { ctx, page, errors };
}

test('A-06 Android-App: USB über das Serial-Plugin (nachgebildete Brücke)', async () => {
  const o = await openNative(), p = o.page;
  assert.ok(await p.evaluate("fake.calls.some(c => c.startsWith('KeepAwake.keepAwake'))"), 'Bildschirm bleibt an');
  await p.selectOption('#selTr', 'usb'); await p.click('#btnConnect'); await p.waitForFunction("S.dev && S.dev.kind === 'usb'");
  let c = await p.evaluate('fake.calls');
  assert.ok(c.some(q => q.startsWith('Serial.openConnection') && q.includes('"baudRate":115200') && q.includes('"dtr":true')), 'öffnet mit 115200 Baud und DTR');
  await p.evaluate("fake.read({ data: 'READY ChromaLog-Uno 0.2\\nD,5.0,0.0125' }); fake.read({ data: '00,,,23.10,,,\\nV,heizung,31.5\\n' })");
  const r = await p.evaluate("({ uv: S.last.uv, temp: S.last.temp, heat: CTL.meas.heizung })");
  assert.equal(r.uv, 12.5); assert.equal(r.temp, 23.1); assert.equal(r.heat, 31.5);
  c = await p.evaluate("fake.calls.filter(q => q.startsWith('Serial.write')).map(q => JSON.parse(q.slice(13)).data)");
  assert.ok(c.includes('CLEAR\n') && c.includes('CFG heizung HEATER 8/12\n') && c.includes('WATCHDOG 10\n'), 'nach READY: CLEAR, CFG, WATCHDOG mit Zeilenende');
  await p.evaluate("fake.read(null, 'CONNECTION_ERROR')"); await p.waitForFunction('S.dev === null');
  await p.evaluate('fake.noDevice = true'); await p.click('#btnConnect'); await p.waitForFunction("document.querySelector('#connHint').textContent.includes('OTG')");
  assert.deepEqual(o.errors, []); await o.ctx.close();
});

test('A-07 Android-App: Bluetooth über das BLE-Plugin, Dateien speichern (nachgebildete Brücke)', async () => {
  const o = await openNative(), p = o.page;
  await p.selectOption('#selTr', 'ble'); await p.click('#btnConnect'); await p.waitForFunction("S.dev && S.dev.kind === 'ble'");
  const svc = '0000ffe0-0000-1000-8000-00805f9b34fb', chr = '0000ffe1-0000-1000-8000-00805f9b34fb';
  let c = await p.evaluate('fake.calls');
  assert.ok(c.some(q => q.startsWith('BluetoothLe.startNotifications') && q.includes(svc) && q.includes(chr)), 'HM-10-Profil wird an den gemeldeten Diensten erkannt');
  await p.evaluate("fake.notify({ value: '442c372e302c302e3030352c2c2c32312e30' }); fake.notify({ value: '2c 2c 2c 0a' })");          /* "D,7.0,0.005,,,21.0" + ",,,\n" */
  assert.equal(await p.evaluate('S.last.uv'), 5); assert.equal(await p.evaluate('S.last.temp'), 21);
  await p.evaluate("cmd('SET heizung 40 und noch etwas Text')");
  await p.waitForFunction("fake.calls.filter(q => q.startsWith('BluetoothLe.writeWithoutResponse')).length >= 2");
  const w = await p.evaluate("fake.calls.filter(q => q.startsWith('BluetoothLe.writeWithoutResponse')).map(q => JSON.parse(q.slice(q.indexOf(' ') + 1)).value)");
  const text = Buffer.from(w.join(''), 'hex').toString();
  assert.ok(text.endsWith('SET heizung 40 und noch etwas Text\n'), 'Befehl kommt vollständig an: ' + text); assert.ok(w.every(h => h.length <= 40), 'höchstens 20 Byte je Paket');
  /* Dateien: erst Dokumente, sonst Teilen */
  assert.equal(await p.evaluate("saveFile('lauf.csv', 'a,b')"), true);
  assert.deepEqual(await p.evaluate('fake.files.map(f => f.directory + ":" + f.path)'), ['DOCUMENTS:ChromaLog/lauf.csv']);
  await p.evaluate('fake.noDocuments = true'); assert.equal(await p.evaluate("saveFile('lauf2.csv', 'a,b')"), true);
  assert.ok(await p.evaluate("fake.calls.some(q => q.startsWith('Share.share') && q.includes('file:///cache/lauf2.csv'))"), 'Ausweg über „Teilen“');
  assert.deepEqual(o.errors, []); await o.ctx.close();
});

/* ---------- Betrieb mit dem echten Gerät (ohne Vorführbetrieb) ---------- */
/* Nachgebildeter serieller Anschluss: prüft den Weg über Web Serial, den Browser und Linux-Programm benutzen. */
const FAKE_SERIAL = `(() => { const enc = new TextEncoder();
  window.fakePort = { written: [], opened: null,
    open(o) { this.opened = o; let ctl; this.readable = new ReadableStream({ start(c) { ctl = c; } }); this.push = txt => ctl.enqueue(enc.encode(txt));
      const self = this; this.writable = new WritableStream({ write(chunk) { self.written.push(new TextDecoder().decode(chunk)); } }); return Promise.resolve(); },
    close() { return Promise.resolve(); } };
  Object.defineProperty(navigator, 'serial', { configurable: true, value: { getPorts: () => Promise.resolve(localStorage.getItem('fakeGranted') ? [fakePort] : []), requestPort: o => { (window.fakeAsked = window.fakeAsked || []).push(o); return window.fakeCancel ? Promise.reject(new DOMException('No port selected', 'NotFoundError')) : Promise.resolve(fakePort); } } }); })();`;

test('A-78 Start ohne Simulation: kein Simulator, keine Beispieldaten, Aufbau und Methode für das Gerät', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(String(e)));
  await p.goto(BASE + '#messen'); await p.waitForFunction("typeof CTL !== 'undefined' && CTL.layouts.length && !document.querySelector('#connCard').hidden");
  const st = await p.evaluate("({ dev: S.dev, runs: S.runs.length, layout: ctlL().name, method: S.methods[0].name, banner: document.querySelector('#simBanner').hidden, tr: document.querySelector('#selTr').value, pill: document.querySelector('#pillConn').textContent })");
  assert.deepEqual(st, { dev: null, runs: 0, layout: 'Stufe 1 – UV-Detektor', method: 'Detektortest (10 min, ohne Pumpe)', banner: true, tr: 'usb', pill: 'Kein Gerät' });
  await p.evaluate("location.hash = '#kalibrierung'"); assert.equal(await p.evaluate("!!document.querySelector('#cExample')"), false, 'keine simulierten Beispiel-Standards im echten Betrieb');
  await p.evaluate("location.hash = '#messen'"); await p.click('#btnStart'); assert.equal(await p.evaluate('S.phase'), 'idle', 'ohne Gerät startet kein Lauf');
  /* Simulator nur auf ausdrücklichen Wunsch, dann deutlich gekennzeichnet */
  await p.click('#btnQuickSim'); await p.waitForFunction('S.last && !document.querySelector("#simBanner").hidden');
  assert.ok((await p.textContent('#simBanner')).includes('keine Messung')); assert.equal(await p.evaluate("document.querySelector('#connCard').hidden"), true);
  await p.click('#simOff'); await p.waitForFunction('S.dev === null && document.querySelector("#simBanner").hidden');
  await p.reload(); await p.waitForFunction("typeof CTL !== 'undefined' && CTL.layouts.length && !document.querySelector('#connCard').hidden");
  assert.equal(await p.evaluate('S.dev'), null, 'der Simulator wird nicht von selbst wieder gestartet');
  assert.deepEqual(errors, []); await ctx.close();
});

test('A-79 / A-83 Arduino über USB (nachgebildeter Anschluss): verbinden, Detektor bedienen, Lauf aufzeichnen, automatisch wiederverbinden', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'de-DE' }); await ctx.addInitScript(FAKE_SERIAL);
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(String(e)));
  await p.goto(BASE + '#messen'); await p.waitForFunction("typeof CTL !== 'undefined' && CTL.layouts.length && !document.querySelector('#connCard').hidden");
  /* Auswahl abgebrochen (z. B. weil der Arduino nicht in der Liste stand): Hinweis auf „Alle Anschlüsse zeigen“ */
  await p.evaluate('window.fakeCancel = true'); await p.click('#btnQuickUsb'); await p.waitForFunction("document.querySelector('#connHint2').textContent.includes('ttyACM0')");
  assert.ok(await p.evaluate("fakeAsked[0].filters.some(f => f.usbVendorId === 0x2341) && fakeAsked[0].filters.some(f => f.usbVendorId === 0x1a86)"), 'zuerst nur Arduino und übliche USB-Wandler');
  await p.evaluate('window.fakeCancel = false'); await p.click('#btnQuickAll'); await p.waitForFunction("S.dev && S.dev.kind === 'usb'");
  assert.deepEqual(await p.evaluate('fakeAsked[1]'), {}, '„Alle Anschlüsse zeigen“ fragt ohne Filter');
  assert.equal(await p.evaluate('fakePort.opened.baudRate'), 115200);
  await p.evaluate("fakePort.push('READY ChromaLog-Uno 0.3\\r\\nD,1.000,0.010000,,,22.50,,,\\r\\nV,uv_i,2.1000\\r\\nV,uv_'); fakePort.push('r,2.5000\\r\\n')");
  await p.waitForFunction('S.last && CTL.meas.uv_r === 2.5');
  assert.deepEqual(await p.evaluate("({ uv: S.last.uv, temp: S.last.temp, press: S.last.press, i: CTL.meas.uv_i })"), { uv: 10, temp: 22.5, press: null, i: 2.1 });
  const part = n => p.locator('#mParts .node:has-text("' + n + '")');
  await p.waitForFunction("[...document.querySelectorAll('#mParts .node')].some(n => n.textContent.includes('Messdiode') && n.textContent.includes('2,1000'))");
  await part('UV-LED').locator('button:has-text("An")').click(); await part('Dunkelwert').locator('button').click(); await part('Autozero').locator('button').click();
  await part('Messbereich').locator('button:has-text("0,512 V")').click();
  const w = await p.evaluate('fakePort.written');
  for (const c of ['RATE 1\n', 'CLEAR\n', 'GAIN 1\n', 'WATCHDOG 10\n', 'LED 1\n', 'DARK\n', 'ZERO\n', 'GAIN 8\n']) assert.ok(w.includes(c), 'gesendet: ' + JSON.stringify(c) + ' in ' + JSON.stringify(w));
  assert.ok(!w.some(c => c.startsWith('CFG')), 'der Aufbau „Stufe 1“ meldet nichts an: ' + JSON.stringify(w.filter(c => c.startsWith('CFG'))));
  assert.equal(await p.evaluate("document.querySelector('#simBanner').hidden"), true);
  /* kurzer Lauf mit der Detektortest-Methode; das „Gerät“ liefert einen Messwert je Sekunde */
  await p.evaluate("S.methods[0].runtime = 0.2; let t = 1; window.feed = setInterval(() => { t += 1; fakePort.push('D,' + t.toFixed(3) + ',' + (0.01 + 0.0001 * t).toFixed(6) + ',,,22.50,,,\\r\\n'); }, 40)");
  await p.fill('#inName', 'Wasser'); await p.click('#btnStart'); await p.waitForFunction("location.hash === '#auswertung' && S.runs.length === 1", null, { timeout: 30000 });
  const r = await p.evaluate("({ sim: S.runs[0].simulated, dev: S.runs[0].device, n: S.runs[0].data.t.length, press: S.runs[0].data.press[0], method: S.runs[0].method.name })");
  assert.equal(r.sim, false); assert.equal(r.dev, 'usb'); assert.ok(r.n >= 10, 'Datenpunkte: ' + r.n); assert.equal(r.press, null); assert.equal(r.method, 'Detektortest (10 min, ohne Pumpe)');
  await p.waitForFunction("S.aHash !== 'unknown'"); assert.ok((await p.textContent('#aMeta')).includes('Drift je 10 min'), 'Drift steht bei den Laufdaten');
  await p.click('#aReport'); await p.waitForSelector('#report h1');
  assert.ok(!(await p.textContent('#report')).includes('Simulierte Daten'), 'Bericht einer echten Messung trägt keinen Simulations-Hinweis');
  await p.waitForFunction("fakePort.written.includes('PING\\n')", null, { timeout: 8000 });          /* Lebenszeichen für die Verbindungsüberwachung, alle 2 s */
  /* nach dem Neuladen verbindet sich die App von selbst mit dem freigegebenen Anschluss */
  await p.evaluate("clearInterval(feed); localStorage.setItem('fakeGranted', '1')"); await p.reload();
  await p.waitForFunction("typeof S !== 'undefined' && S.dev && S.dev.kind === 'usb'", null, { timeout: 10000 });
  assert.equal(await p.evaluate("document.querySelector('#connCard').hidden"), true);
  /* A-83: die gewählte Verstärkung bleibt erhalten und wird nach dem Neustart des Arduino erneut gesendet */
  await p.evaluate("fakePort.push('READY ChromaLog-Uno 0.4\\r\\n')"); await p.waitForFunction("fakePort.written.includes('GAIN 8\\n')", null, { timeout: 5000 });
  assert.ok(!(await p.evaluate('fakePort.written')).includes('GAIN 1\n'), 'nicht auf Verstärkung 1 zurückgesetzt');
  assert.deepEqual(errors, []); await ctx.close();
});

test('A-85 / A-86 Sicherungspunkte: anlegen, wiederherstellen, automatisch vor Update; Vollsicherung speichern und einlesen', async () => {
  const o = await open('#system'), p = o.page;
  const ready = () => p.waitForFunction("typeof S !== 'undefined' && S.dev && S.last && S.runs.length > 0 && document.querySelector('#snapTable')");
  assert.ok((await p.textContent('#snapTable')).includes('Noch kein Sicherungspunkt'), 'frisches Profil ohne Sicherungspunkt');
  await p.fill('#snapName', 'Vor dem Versuch'); await p.click('#snapCreate');
  await p.waitForFunction("document.querySelector('#snapTable').textContent.includes('Vor dem Versuch')");
  /* Änderungen: Methode umbenennen, Auswertung eines Laufs ändern, neue Methode anlegen */
  const before = await p.evaluate(async () => {
    const m = S.methods[0], old = m.name; m.name = 'Geändert'; await Store.put('methods', m);
    const r = S.runs[0], sn = r.analysis ? r.analysis.params.sn : null; r.analysis = Object.assign({}, r.analysis || {}, { params: Object.assign({}, (r.analysis || {}).params, { sn: 99 }) }); await Store.put('runs', r);
    await Store.put('methods', { id: 'm-neu', name: 'Neu', gradient: [{ t: 0, b: 0 }, { t: 1, b: 0 }], events: [], compounds: [], runtime: 1, rate: 1, flow: 0 });
    return { old, id: m.id, run: r.id, sn, runs: S.runs.length };
  });
  await p.reload(); await ready(); await p.evaluate("location.hash = '#system'");
  await p.waitForFunction("document.querySelector('#snapTable button[data-snap-restore]')");
  await p.click('#snapTable li:has-text("Vor dem Versuch") button[data-snap-restore]'); await p.waitForSelector('#dlg[open]'); const nav = p.waitForEvent('load', { timeout: 15000 }); await p.click('#dlgYes'); await nav; await ready();
  const after = await p.evaluate(async (b) => {
    const ms = await Store.all('methods'), r = (await Store.all('runs')).find(q => q.id === b.run), snaps = await snapList();
    return { name: ms.find(m => m.id === b.id).name, neu: ms.some(m => m.id === 'm-neu'), sn: r.analysis ? r.analysis.params.sn : null, runs: (await Store.all('runs')).length,
      autos: snaps.filter(s => s.auto).map(s => s.name), audit: S.auditLog.map(e => e.action) };
  }, before);
  assert.equal(after.name, before.old, 'Methodenname zurückgesetzt'); assert.equal(after.neu, false, 'später angelegte Methode entfernt');
  assert.equal(after.sn, before.sn, 'Auswertung des Laufs zurückgesetzt'); assert.equal(after.runs, before.runs, 'kein Lauf gelöscht');
  assert.ok(after.autos.some(n => n.startsWith('Vor Wiederherstellen')), 'vorher automatisch gesichert');
  assert.ok(after.audit.includes('snapshot restored') && after.audit.includes('snapshot created'), 'im Protokoll');
  /* A-85: neue Programmversion → automatischer Sicherungspunkt beim Start */
  await p.evaluate("Store.put('kv', { id: 'app-version', v: '0.0' })"); await p.reload(); await ready();
  assert.ok(await p.evaluate("snapList().then(l => l.some(s => s.auto && s.name === 'Vor Update 0.0 → ' + APP_VERSION))"), 'Sicherungspunkt vor Update');
  /* A-86: Vollsicherung speichern und in ein leeres Profil einlesen */
  await p.evaluate("location.hash = '#system'");
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#bakExport')]);
  const file = path.join(os.tmpdir(), 'chromalog-vollsicherung-test.json'); await dl.saveAs(file);
  const n = await p.evaluate("Store.all('runs').then(r => r.length)");
  await done(o);
  const o2 = await open('#system'), q = o2.page;
  await q.evaluate("S.runs.forEach(r => Store.del('runs', r.id))");
  await q.setInputFiles('#bakFile', file); await q.waitForSelector('#dlg[open]'); const nav2 = q.waitForEvent('load', { timeout: 15000 }); await q.click('#dlgYes'); await nav2; await q.waitForFunction("typeof S !== 'undefined' && S.runs && document.querySelector('#snapTable')");
  const got = await q.evaluate("Promise.all([Store.all('runs'), snapList()]).then(([r, s]) => ({ runs: r.length, snaps: s.length, auto: s.some(x => x.name === 'Vor Einlesen einer Vollsicherung') }))");
  assert.ok(got.runs >= n, 'Läufe aus der Sicherung ergänzt'); assert.ok(got.snaps >= 3 && got.auto, 'Sicherungspunkte übernommen, vorher gesichert');
  fs.unlinkSync(file); await done(o2);
});

test('A-88 Kalibriergerade in der Küvette: Lampe aus beim Wechsel, Nachfrage, Autozero nur am Anfang, Gerade aus der mittleren Extinktion', async () => {
  const o = await open('#sequenz'), p = o.page;
  assert.ok(await p.evaluate("S.methods.some(m => m.id === 'm-kuevette' && m.cuvette)"), 'Methode angelegt');
  await p.click('#qCuvette');
  assert.deepEqual(await p.evaluate("S.seq.rows.map(r => r.type + ':' + (r.conc == null ? '' : r.conc))"), ['blank:', 'standard:0.5', 'standard:1', 'standard:2', 'standard:5', 'standard:10', 'standard:20', 'blank:']);
  await p.uncheck('#qConfirm');                                /* die Nachfrage kommt bei Küvettenläufen trotzdem */
  await p.evaluate("window._cmds = []; const s = S.dev.send.bind(S.dev); S.dev.send = c => { window._cmds.push(c); s(c); }");
  await p.click('#qStart');
  for (let i = 0; i < 8; i++) {
    await p.waitForSelector('#dlg[open]', { timeout: 60000 });
    const txt = await p.textContent('#dlg');
    if (i === 0) assert.ok(txt.includes('Wasser') && txt.includes('Autozero'), 'erste Frage: Wasser einsetzen');
    else { assert.ok(txt.includes('Probe gewechselt'), 'fragt nach Probenwechsel'); assert.equal(await p.evaluate('S.dev.led'), false, 'Lampe aus beim Wechsel'); }
    await p.waitForTimeout(100); await p.click('#dlgYes'); await p.waitForTimeout(200);
  }
  await p.waitForFunction('!S.seq.running', null, { timeout: 60000 });
  const r = await p.evaluate("({ st: S.seq.rows.map(r => r.status), zeros: _cmds.filter(c => c === 'ZERO').length, leds: _cmds.filter(c => /^LED/.test(c)), led: S.dev.led, lv: S.runs.filter(q => q.method.cuvette).map(q => [q.type, q.conc, q.analysis.level.mean, q.data.t.length]) })");
  assert.ok(r.st.every(x => x === 'done'), 'alle acht Läufe fertig');
  assert.equal(r.zeros, 1, 'Autozero nur einmal');
  assert.equal(r.led, false, 'Lampe am Ende aus');
  assert.ok(r.leds.includes('LED 1') && r.leds.includes('LED 0'));
  r.lv.forEach(x => assert.ok(x[3] >= 50 && x[3] <= 70, '30 s bei 2 Hz: ' + x[3]));
  const std = r.lv.filter(x => x[0] === 'standard').sort((a, b) => a[1] - b[1]);
  assert.ok(std[5][2] > 50 && std[5][2] < 75, '20 mg/l ≈ 62 mAU: ' + std[5][2]);
  await p.evaluate("location.hash = '#kalibrierung'"); await p.waitForTimeout(200);
  await p.selectOption('#cSel', 'm-kuevette'); await p.waitForTimeout(300);
  const c = await p.evaluate("S.cal.res.compounds['Koffein']");
  assert.equal(c.n, 8, 'sechs Standards und zweimal Wasser als 0 mg/l');
  assert.ok(Math.abs(c.slope - 3.1) < 0.3 && c.r2 > 0.99, 'Steigung ' + c.slope + ', R² ' + c.r2);
  assert.ok(c.lod > 0 && c.loq > c.lod, 'Nachweis- und Bestimmungsgrenze');
  assert.ok((await p.textContent('#cTable')).includes('Bestimmungsgrenze'));
  await p.click('#cSave'); await p.waitForTimeout(200);
  await p.evaluate("location.hash = '#auswertung'"); await p.waitForTimeout(200);
  await p.selectOption('#aSel', await p.evaluate("S.runs.find(q => q.method.cuvette && q.conc === 5).id")); await p.waitForTimeout(300);
  const meta = await p.textContent('#aMeta');
  assert.ok(meta.includes('Mittlere Extinktion'), 'Laufdaten zeigen die mittlere Extinktion');
  const v = await p.evaluate('cuvConc(S.aRun).v'); assert.ok(Math.abs(v - 5) < 0.6, 'Rückrechnung 5 mg/l: ' + v);
  await done(o);
});
