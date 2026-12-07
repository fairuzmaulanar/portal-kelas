/**
 * Mock runtime Google Apps Script (in-memory) — hanya untuk pengujian lokal backend.
 * Memuat semua file .gs ke satu konteks vm (seperti proyek Apps Script) lalu menyediakan
 * objek global SpreadsheetApp, DriveApp, CacheService, dst.
 */
process.env.TZ = 'Asia/Jakarta';
const vm = require('vm'), fs = require('fs'), path = require('path'), crypto = require('crypto');

function pad(n, l = 2) { return String(n).padStart(l, '0'); }
function formatDate(d, tz, fmt) {
  return fmt.replace('yyyy', d.getFullYear()).replace('MM', pad(d.getMonth() + 1)).replace('dd', pad(d.getDate())).replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes())).replace('ss', pad(d.getSeconds()));
}
function toBytes(x) { if (typeof x === 'string') return Array.from(Buffer.from(x, 'utf8')); return Array.from(x); }
function signed(buf) { return Array.from(buf).map(b => (b > 127 ? b - 256 : b)); }
function makeBlob(bytes, mime, name) {
  let b = toBytes(bytes), n = name || '', m = mime || 'application/octet-stream';
  const o = { getBytes: () => signed(b), getContentType: () => m, getName: () => n, setName(x) { n = x; return o; }, getDataAsString: () => Buffer.from(b.map(v => (v < 0 ? v + 256 : v))).toString('utf8'), _bytes: () => b };
  return o;
}

function createEnv(opts = {}) {
  const state = { sheets: {}, files: {}, folders: {}, mails: [], fetches: [], props: {}, cache: new Map(), triggers: [], fetchResponse: { code: 200, body: JSON.stringify({ status: true }) }, mailQuota: 100, seq: 0, docs: {} };
  const nid = (p) => p + (++state.seq).toString(36).padStart(26, 'x').toUpperCase();

  class Range {
    constructor(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
    getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) { const v = (this.sh.grid[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); } return out; }
    setValues(vals) { for (let i = 0; i < vals.length; i++) { const gi = this.r - 1 + i; if (!this.sh.grid[gi]) this.sh.grid[gi] = []; for (let j = 0; j < vals[i].length; j++) this.sh.grid[gi][this.c - 1 + j] = vals[i][j]; } return this; }
    clearContent() { for (let i = 0; i < this.nr; i++) { const row = this.sh.grid[this.r - 1 + i]; if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = ''; } return this; }
    setFontWeight() { return this; } setBackground() { return this; } setFontColor() { return this; } setNumberFormat() { return this; }
  }
  class Sheet {
    constructor(name) { this.name = name; this.grid = []; }
    getLastRow() { for (let i = this.grid.length - 1; i >= 0; i--) if ((this.grid[i] || []).some(v => v !== '' && v !== undefined)) return i + 1; return 0; }
    getMaxRows() { return Math.max(this.grid.length, 1000); } getMaxColumns() { return 26; } insertColumnsAfter() { }
    getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
    getDataRange() { const lr = this.getLastRow(); let lc = 0; this.grid.forEach(r => { if (r) lc = Math.max(lc, r.length); }); return new Range(this, 1, 1, lr, lc); }
    setFrozenRows() { }
    deleteRow(n) { this.grid.splice(n - 1, 1); }
  }
  class Spreadsheet {
    constructor(id) { this.id = id; this.sheets = []; }
    getId() { return this.id; } getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
    getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
    insertSheet(n) { const s = new Sheet(n); this.sheets.push(s); return s; }
    getSheets() { return this.sheets; } deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); }
  }
  const SpreadsheetApp = {
    create(n) { const id = nid('SS'); state.sheets[id] = new Spreadsheet(id); const s = state.sheets[id]; s.insertSheet('Sheet1'); return s; },
    openById(id) { if (!state.sheets[id]) throw new Error('Tidak dapat membuka ' + id); return state.sheets[id]; },
    getActiveSpreadsheet() { throw new Error('standalone'); }
  };
  function fileObj(rec) {
    const f = {
      getId: () => rec.id, getName: () => rec.name, getSize: () => rec.bytes.length, getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
      getBlob: () => makeBlob(rec.bytes, rec.mime, rec.name), getAs: (m) => makeBlob(rec.bytes, m, rec.name.replace(/\.\w+$/, '') + '.pdf'), setTrashed(t) { rec.trashed = t; return f; }, moveTo() { return f; }
    };
    return f;
  }
  function folderObj(rec) {
    const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
    const o = {
      getId: () => rec.id, getUrl: () => 'https://drive.google.com/drive/folders/' + rec.id,
      getFoldersByName: (n) => iter(rec.children.filter(c => c.name === n).map(folderObj)),
      createFolder: (n) => { const r = { id: nid('FD'), name: n, children: [] }; state.folders[r.id] = r; rec.children.push(r); return folderObj(r); },
      createFile: (blob) => { const r = { id: nid('FL'), name: blob.getName(), mime: blob.getContentType(), bytes: blob._bytes() }; state.files[r.id] = r; return fileObj(r); }
    };
    return o;
  }
  const DriveApp = {
    createFolder(n) { const r = { id: nid('FD'), name: n, children: [] }; state.folders[r.id] = r; return folderObj(r); },
    getFolderById(id) { if (!state.folders[id]) throw new Error('folder?'); return folderObj(state.folders[id]); },
    getFileById(id) { if (state.files[id]) return fileObj(state.files[id]); if (state.docs[id]) return fileObj(state.docs[id]); if (state.sheets[id]) return { moveTo() { }, getId: () => id }; throw new Error('file?'); }
  };
  const DocumentApp = {
    ParagraphHeading: { HEADING1: 1, HEADING3: 3 },
    create(name) { const id = nid('DC'), txt = []; state.docs[id] = { id, name: name + '.gdoc', mime: 'application/vnd.google-apps.document', bytes: [], txt };
      const body = { appendParagraph(t) { txt.push(t); return { setHeading() { return this; } }; }, appendTable(rows) { rows.forEach(r => txt.push(r.join(' | '))); return {}; } };
      return { getBody: () => body, saveAndClose() { state.docs[id].bytes = Array.from(Buffer.from('%PDF-1.4 ' + txt.join('\n'))); }, getId: () => id }; }
  };
  const Utilities = {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, s) => signed(crypto.createHash('sha256').update(typeof s === 'string' ? s : Buffer.from(s.map(v => v & 255))).digest()),
    computeHmacSha256Signature: (msg, key) => signed(crypto.createHmac('sha256', key).update(msg).digest()),
    base64EncodeWebSafe: (x) => Buffer.from(typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(v => v & 255))).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64DecodeWebSafe: (s) => signed(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
    base64Encode: (x) => Buffer.from(Buffer.from(x.map(v => v & 255))).toString('base64'),
    base64Decode: (s) => signed(Buffer.from(s, 'base64')),
    getUuid: () => crypto.randomUUID(), formatDate, sleep() { }, newBlob: makeBlob
  };
  const CacheService = { getScriptCache: () => ({
    get: (k) => (state.cache.has(k) ? state.cache.get(k) : null), put: (k, v) => { if (String(v).length > 100000) throw new Error('cache terlalu besar'); state.cache.set(k, String(v)); },
    putAll: (m) => Object.keys(m).forEach(k => { if (String(m[k]).length > 100000) throw new Error('cache terlalu besar'); state.cache.set(k, String(m[k])); }),
    getAll: (ks) => { const o = {}; ks.forEach(k => { if (state.cache.has(k)) o[k] = state.cache.get(k); }); return o; }, remove: (k) => state.cache.delete(k)
  }) };
  const PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in state.props ? state.props[k] : null), setProperty: (k, v) => { state.props[k] = String(v); }, deleteProperty: (k) => { delete state.props[k]; } }) };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() { } }) };
  const Session = { getScriptTimeZone: () => 'Asia/Jakarta', getEffectiveUser: () => ({ getEmail: () => opts.email || 'owner@example.com' }) };
  const ScriptApp = {
    getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/TEST/exec' }),
    getProjectTriggers: () => state.triggers.map(t => ({ getHandlerFunction: () => t.h, _t: t })), deleteTrigger(t) { state.triggers = state.triggers.filter(x => x !== t._t); },
    newTrigger: (h) => { const t = { h }; const b = { timeBased: () => b, everyMinutes: () => b, everyDays: () => b, atHour: () => b, create() { state.triggers.push(t); return t; } }; return b; }
  };
  const MailApp = { sendEmail(o) { state.mails.push(o); }, getRemainingDailyQuota: () => state.mailQuota };
  const UrlFetchApp = { fetch(url, o) { state.fetches.push({ url, o }); const r = state.fetchResponse; return { getResponseCode: () => r.code, getContentText: () => r.body }; } };
  const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; }, getContent: () => s }) };
  const HtmlService = { XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' }, createHtmlOutputFromFile: (n) => ({ getContent: () => '' }), createTemplateFromFile: () => { const t = { evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; }, boot: t.boot }) }; return t; } };

  const ctx = vm.createContext({ console, SpreadsheetApp, DriveApp, DocumentApp, Utilities, CacheService, PropertiesService, LockService, Session, ScriptApp, MailApp, UrlFetchApp, ContentService, HtmlService, Date, Math, JSON, Object, Array, String, Number, RegExp, Error, parseInt, parseFloat, isNaN, Buffer });
  const dir = opts.dir || path.join(__dirname, '..', 'gas');
  const code = fs.readdirSync(dir).filter(f => f.endsWith('.gs')).sort((a, b) => (a === 'Kode.gs' ? -1 : b === 'Kode.gs' ? 1 : a.localeCompare(b))).map(f => '/* ' + f + ' */\n' + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  vm.runInContext(code, ctx, { filename: 'gas-bundle.js' });
  const reset = () => vm.runInContext('_ss=null;_dd=null;_cfgCache=null;_auditBuf=[];_adminRoutes=null;', ctx); // tiap eksekusi GAS = global baru
  const call = (action, token, payload) => { reset(); return JSON.parse(JSON.stringify(vm.runInContext('api', ctx)(action, token, payload || {}))); };
  return { ctx, state, call, run: (src) => { reset(); return vm.runInContext(src, ctx); }, createSecondSheet: (id) => { state.sheets[id] = new Spreadsheet(id); return state.sheets[id]; } };
}
module.exports = { createEnv };
