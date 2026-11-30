'use strict';
/*
 * Sicherungspunkte und Vollsicherung (Anforderungen A-85, A-86)
 *
 * Ein Sicherungspunkt hält alle Einstellungen fest: Methoden (mit Kalibrierungen), Aufbauten der Steuerung,
 * Sequenz und die übrigen Einstellungen (Speicher „kv“), dazu die Auswertung jedes vorhandenen Laufs.
 * Rohdaten der Läufe und das Protokoll gehören nicht dazu: Sie werden nie zurückgesetzt.
 * Wiederherstellen legt vorher selbst einen Sicherungspunkt an, ist also seinerseits umkehrbar.
 * Beim ersten Start einer neuen Programmversion entsteht automatisch ein Sicherungspunkt, bevor etwas umgestellt wird.
 * Die Vollsicherung ist eine Datei mit allem, auch den Läufen; beim Einlesen werden Läufe ergänzt, nie gelöscht.
 */
const SNAP_PREFIX = 'snap-', SNAP_AUTO_MAX = 10;
const isMetaKv = e => String(e.id).startsWith(SNAP_PREFIX) || e.id === 'app-version';

async function snapCollect() {
  if (typeof CTL !== 'undefined' && CTL.layouts && CTL.layouts.length) await ctlSave();   /* den angezeigten Aufbau sicher mit erfassen */
  const methods = await Store.all('methods'), kv = (await Store.all('kv')).filter(e => !isMetaKv(e)), runs = await Store.all('runs'), analyses = {};
  runs.forEach(r => { analyses[r.id] = r.analysis || null; });
  return { methods, kv, analyses };
}
async function snapList() { return (await Store.all('kv')).filter(e => String(e.id).startsWith(SNAP_PREFIX)).sort((a, b) => (b.at || '').localeCompare(a.at || '')); }
async function snapCreate(name, auto) {
  const s = { id: SNAP_PREFIX + uid(), kind: 'chromalog-snapshot', name: String(name || '').trim() || dateStr(new Date().toISOString()), auto: !!auto, at: new Date().toISOString(), version: APP_VERSION, data: clone(await snapCollect()) };
  await Store.put('kv', s);
  if (auto) { const old = (await snapList()).filter(q => q.auto).slice(SNAP_AUTO_MAX); for (const q of old) await Store.del('kv', q.id); }
  await logAudit('snapshot created', s.name + ' · ' + APP_VERSION);
  return s;
}
/* Einstellungen durch die des Sicherungspunkts ersetzen; Läufe bleiben, nur ihre Auswertung wird zurückgesetzt */
async function snapApply(data) {
  for (const m of await Store.all('methods')) if (!data.methods.some(q => q.id === m.id)) await Store.del('methods', m.id);
  for (const m of data.methods) await Store.put('methods', m);
  for (const e of (await Store.all('kv')).filter(q => !isMetaKv(q))) if (!data.kv.some(q => q.id === e.id)) await Store.del('kv', e.id);
  for (const e of data.kv.filter(q => !isMetaKv(q))) await Store.put('kv', e);
  const an = data.analyses || {};
  for (const r of await Store.all('runs')) {
    if (!(r.id in an)) continue;                      /* Lauf ist jünger als der Sicherungspunkt: unverändert lassen */
    const a = an[r.id];
    if (JSON.stringify(a || null) === JSON.stringify(r.analysis || null)) continue;
    if (a) r.analysis = a; else delete r.analysis;
    await Store.put('runs', r);
  }
}
const snapBusy = () => S.phase !== 'idle' || S.seq.running;
async function snapRestore(id) {
  const s = (await snapList()).find(q => q.id === id); if (!s) return;
  if (snapBusy()) { toast(t('snap_busy'), true); return; }
  if (!(await confirmDlg(t('snap_restore_q').replace('{n}', s.name).replace('{d}', dateStr(s.at)), t('snap_restore'), t('cancel')))) return;
  await snapCreate(t('snap_auto_before').replace('{n}', s.name), true);
  await snapApply(s.data);
  await logAudit('snapshot restored', s.name + ' · ' + (s.version || '?'));
  location.reload();
}
async function snapDelete(id) {
  const s = (await snapList()).find(q => q.id === id); if (!s) return;
  if (!(await confirmDlg(t('snap_del_q').replace('{n}', s.name), t('snap_del'), t('cancel')))) return;
  await Store.del('kv', id); await logAudit('snapshot deleted', s.name); renderSnaps();
}
async function snapExport(id) {
  const s = (await snapList()).find(q => q.id === id); if (!s) return;
  await saveFile('ChromaLog-Sicherungspunkt_' + fileSafe(s.name) + '.json', JSON.stringify(s, null, 1));
}
/* beim Start: Sicherungspunkt vor dem ersten Start einer neuen Version, bevor Umstellungen laufen */
async function snapOnStart() {
  const lv = await Store.get('kv', 'app-version');
  if ((!lv || lv.v !== APP_VERSION) && (await Store.all('methods')).length)
    await snapCreate(t('snap_auto_update').replace('{a}', lv ? lv.v : '–').replace('{b}', APP_VERSION), true);
  if (!lv || lv.v !== APP_VERSION) await Store.put('kv', { id: 'app-version', v: APP_VERSION, at: new Date().toISOString() });
}
async function backupExport() {
  const kv = (await Store.all('kv')).filter(e => e.id !== 'app-version'), d = { kind: 'chromalog-backup', version: APP_VERSION, at: new Date().toISOString(),
    runs: await Store.all('runs'), methods: await Store.all('methods'), audit: await Store.all('audit'), kv };
  await saveFile('ChromaLog-Vollsicherung_' + d.at.slice(0, 10) + '.json', JSON.stringify(d));
  await logAudit('backup exported', d.runs.length + ' / ' + d.methods.length + ' / ' + kv.filter(e => String(e.id).startsWith(SNAP_PREFIX)).length);
}
async function backupImport(file) {
  let d; try { d = JSON.parse(await file.text()); } catch (e) { toast(t('bak_bad'), true); return; }
  if (d && d.kind === 'chromalog-snapshot' && d.data && Array.isArray(d.data.methods)) {
    if ((await snapList()).some(q => q.id === d.id)) { toast(t('bak_snap_have'), true); return; }
    await Store.put('kv', Object.assign({}, d, { id: String(d.id || '').startsWith(SNAP_PREFIX) ? d.id : SNAP_PREFIX + uid(), auto: false }));
    await logAudit('snapshot imported', d.name || ''); toast(t('bak_snap_ok')); renderSnaps(); return;
  }
  if (!d || d.kind !== 'chromalog-backup' || !Array.isArray(d.runs) || !Array.isArray(d.methods)) { toast(t('bak_bad'), true); return; }
  if (snapBusy()) { toast(t('snap_busy'), true); return; }
  const have = new Set((await Store.all('runs')).map(r => r.id)), add = d.runs.filter(r => r && r.id && !have.has(r.id));
  if (!(await confirmDlg(t('bak_import_q').replace('{d}', dateStr(d.at)).replace('{v}', d.version || '?').replace('{r}', add.length), t('bak_import'), t('cancel')))) return;
  await snapCreate(t('snap_auto_import'), true);
  for (const r of add) await Store.put('runs', r);
  const ha = new Set((await Store.all('audit')).map(e => e.id));
  for (const e of (d.audit || [])) if (e && e.id && !ha.has(e.id)) await Store.put('audit', e);
  const snaps = (d.kv || []).filter(e => String(e.id).startsWith(SNAP_PREFIX)), hs = new Set((await snapList()).map(q => q.id));
  for (const s of snaps) if (!hs.has(s.id)) await Store.put('kv', s);
  await snapApply({ methods: d.methods, kv: (d.kv || []).filter(e => !isMetaKv(e)), analyses: {} });
  await logAudit('backup imported', (d.version || '?') + ' · ' + add.length);
  location.reload();
}
async function renderSnaps() {
  const el = $('#snapTable'); if (!el) return;
  const list = await snapList();
  if (!list.length) { el.innerHTML = '<p class="hint nomargin">' + t('snap_none') + '</p>'; return; }
  el.innerHTML = '<ul class="snaplist">' + list.map(s => {
      const lay = (s.data.kv.find(e => e.id === 'control') || {}).layouts || [];
      return '<li><div><b>' + esc(s.name) + '</b>' + (s.auto ? ' <span class="badge">' + t('snap_auto') + '</span>' : '') + '<div class="hint nomargin">' + dateStr(s.at) + ' · ' + t('snap_ver') + ' ' + esc(s.version || '–') + ' · ' +
        t('snap_sum').replace('{m}', s.data.methods.length).replace('{l}', lay.length).replace('{r}', Object.keys(s.data.analyses || {}).length) + '</div></div><div class="row wrap">' +
        '<button class="btn small" type="button" data-snap-restore="' + s.id + '">' + t('snap_restore') + '</button>' +
        '<button class="btn small" type="button" data-snap-file="' + s.id + '">' + t('snap_file') + '</button>' +
        '<button class="btn small" type="button" data-snap-del="' + s.id + '">' + t('snap_del') + '</button></div></li>';
    }).join('') + '</ul>';
}
function bindSnaps() {
  $('#snapCreate').onclick = async () => { await snapCreate($('#snapName').value, false); $('#snapName').value = ''; toast(t('snap_ok')); renderSnaps(); };
  $('#snapTable').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.snapRestore) snapRestore(b.dataset.snapRestore);
    else if (b.dataset.snapFile) snapExport(b.dataset.snapFile);
    else if (b.dataset.snapDel) snapDelete(b.dataset.snapDel);
  };
  $('#bakExport').onclick = backupExport;
  $('#bakFile').onchange = e => { const f = e.target.files[0]; if (f) backupImport(f); e.target.value = ''; };
}
