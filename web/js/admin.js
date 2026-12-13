/* ================================================================== *
 * Admin — sending files to GitHub from within the app itself
 *
 * Everything goes over the GitHub API with a token the administrator fills
 * in themselves. No server of ours is involved.
 *
 * About that token, honestly: what sits in localStorage is readable by
 * anyone who can get at this device and by every script running on this
 * page. That is why "remember" is off unless you tick it, why there is a
 * button to forget it, and why we recommend a fine-grained token that is
 * allowed only the two Diana repositories, only contents, pull requests and
 * Actions, with a short expiry date.
 *
 * Since 2.2.2 "remember" never stores the token itself. It stores the token
 * encrypted with a passphrase of at least ten characters (PBKDF2-SHA256,
 * 600,000 rounds, then AES-GCM, all the browser's own Web Crypto), and the
 * panel asks for that passphrase once per page load. Someone who picks up
 * an unlocked phone cannot use the token; while the panel is unlocked the
 * token is in memory, as it always was. A token remembered in plain text by
 * an older version is moved into memory and deleted from storage at once.
 * ================================================================== */
const GH = 'https://api.github.com';

const adm = {
  repo:   recall('adm.repo'),                     // public app repo: workflows, data, site
  src:    recall('adm.src'),                      // private source repo: the KMZ files
  branch: recall('adm.branch') || 'main',
  path:   recall('adm.path') || 'incoming/',
  token:  recall('adm.token'),
};

/* A token remembered in plain text by a version before 2.2.2: keep it for this
   page load, so nothing that is running breaks, but take it off the device
   right now. The panel then asks for a passphrase to remember it encrypted. */
const admOudToken = !!adm.token;
// Resuming an upload after a restart (hervatUpload, further down). Declared up
// here because unlockAdmin() runs while this file is still loading.
let hervatTimer = null;
// While this screen is doing an upload itself, it also makes the pull request
// itself; resuming alongside it would race it for the same one.
let uploadLoopt = false;
const HERVAT_ELKE = 20000, HERVAT_TOT = 3600e3;   // every 20 s, for up to an hour
if(admOudToken){ try{ localStorage.removeItem('diana.adm.token'); }catch{} }

/* Declared up here, not with the rest of the encryption further down:
   unlockAdmin() below runs at load and already needs them. */
const ENC_KEY = 'adm.tokenenc';
const ENC_ROUNDS = 600000;
const PASS_MIN = 10;
const kanVersleutelen = () => !!(window.crypto && crypto.subtle && window.TextEncoder);
const naarB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const vanB64  = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

/* Two repositories, one token. If the source field stays empty, everything is
   one repo — that is the setup from before the move, and it has to keep working
   as long as there are still installations configured that way. */
function bronRepo(){ return adm.src || adm.repo; }

/* The admin screen is not visible unless you go looking for it: ?admin=1 in the
   URL, or five taps on the logo. Not security — a threshold. */
/* Admin never opens inside a frame: not in an embed (?embed=...), and not when
   this page is shown in an iframe of another site, however it got there. */
const adminBlocked = (() => {
  try{
    if(new URLSearchParams(location.search).has('embed')) return true;
    return window.self !== window.top;
  }catch{ return true; }    // reading window.top can throw across origins: that is also a frame
})();
function unlockAdmin(){
  if(adminBlocked) return;
  document.body.classList.add('admin');
  setTimeout(() => { loadMeta(); toonPr().catch(()=>{}); }, 0);
  $('admRepo').value   = adm.repo;
  $('admSrc').value    = adm.src;
  $('admBranch').value = adm.branch;
  $('admPath').value   = adm.path;
  $('admToken').value  = adm.token;
  $('admRemember').checked = !!adm.token || heeftVersleuteld();
  toonTokenSlot();
  if(admOudToken && adm.token && !heeftVersleuteld()){
    // Through data-i18n, so a language change later keeps the right message.
    $('admPassLead').dataset.i18n = 'adm.passmigrate';
    $('admPassLead').textContent = t('adm.passmigrate');
  }
  buildEmbed();
  hervatUpload().catch(()=>{});
}
if(new URLSearchParams(location.search).get('admin') === '1' || recall('adm.repo')) unlockAdmin();
(function(){
  let taps = 0, timer = null;
  document.querySelector('.brand').addEventListener('click', () => {
    clearTimeout(timer); timer = setTimeout(() => taps = 0, 2500);
    if(++taps >= 5){ taps = 0; unlockAdmin(); showStatus('in', t('adm.unlocked'), ''); }
  });
})();

const kaal = v => v.trim().replace(/^https?:\/\/github\.com\//,'').replace(/\.git$/,'').replace(/\/$/,'');
['admRepo','admSrc','admBranch','admPath'].forEach(id => $(id).addEventListener('input', () => {
  adm.repo   = kaal($('admRepo').value);
  adm.src    = kaal($('admSrc').value);
  adm.branch = $('admBranch').value.trim() || 'main';
  adm.path   = $('admPath').value.trim() || 'incoming/';
  remember('adm.repo', adm.repo); remember('adm.src', adm.src);
  remember('adm.branch', adm.branch); remember('adm.path', adm.path);
  buildEmbed();
}));
/* ---------- the remembered token, encrypted ---------- */

function heeftVersleuteld(){ return !!recall(ENC_KEY); }
function wisVersleuteld(){ try{ localStorage.removeItem('diana.' + ENC_KEY); }catch{} }

async function sleutelUit(wachtzin, zout, rondes){
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(wachtzin),
    'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt:zout, iterations:rondes, hash:'SHA-256'},
    basis, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
async function versleutelToken(token, wachtzin){
  const zout = crypto.getRandomValues(new Uint8Array(16));
  const iv   = crypto.getRandomValues(new Uint8Array(12));
  const sleutel = await sleutelUit(wachtzin, zout, ENC_ROUNDS);
  const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, sleutel, new TextEncoder().encode(token));
  return JSON.stringify({v:1, kdf:'PBKDF2-SHA256', n:ENC_ROUNDS,
                         salt:naarB64(zout), iv:naarB64(iv), ct:naarB64(ct)});
}
/* A wrong passphrase makes AES-GCM refuse; that throws, and is the only answer. */
async function ontsleutelToken(json, wachtzin){
  const o = JSON.parse(json);
  const sleutel = await sleutelUit(wachtzin, vanB64(o.salt), o.n || ENC_ROUNDS);
  const pt = await crypto.subtle.decrypt({name:'AES-GCM', iv:vanB64(o.iv)}, sleutel, vanB64(o.ct));
  return new TextDecoder().decode(pt);
}

/* Which of the two boxes under the token field is showing:
     unlock: an encrypted token is stored and not yet in memory
     pass:   "remember" is ticked but nothing encrypted is stored yet */
function toonTokenSlot(){
  const slot = heeftVersleuteld() && !adm.token;
  const kiezen = $('admRemember').checked && !heeftVersleuteld();
  $('admUnlockBox').hidden = !slot;
  $('admPassBox').hidden = !kiezen;
  $('admToken').disabled = slot;
}

/* What unlocking gives back is exactly the state a typed-in token gives:
   the same calls unlockAdmin() makes run once more, now with a token. */
function naOntgrendelen(){
  toonTokenSlot();
  $('admSend').disabled = !magVersturen();
  toonPr().catch(()=>{});
  hervatUpload().catch(()=>{});
}

$('admToken').addEventListener('input', () => {
  adm.token = $('admToken').value.trim();
  // A changed token makes the stored copy stale: it has to be saved again.
  if(heeftVersleuteld()){ wisVersleuteld(); }
  toonTokenSlot();
});
$('admRemember').addEventListener('change', e => {
  if(e.target.checked && !kanVersleutelen()){
    e.target.checked = false;
    showStatus('out', t('adm.nocrypto'), '');
  }
  if(!e.target.checked){
    wisVersleuteld();
    try{ localStorage.removeItem('diana.adm.token'); }catch{}
    $('admPass1').value = $('admPass2').value = '';
    $('admPassFb').textContent = '';
  }
  toonTokenSlot();
});
$('admPassSave').onclick = async () => {
  const fb = $('admPassFb');
  const p1 = $('admPass1').value, p2 = $('admPass2').value;
  const zet = (tekst, cls) => { fb.textContent = tekst; fb.className = 'fb' + (cls ? ' ' + cls : ''); };
  if(!adm.token) return zet(t('adm.passneedtoken'), 'bad');
  if(p1.length < PASS_MIN) return zet(t('adm.passshort'), 'bad');
  if(p1 !== p2) return zet(t('adm.passmismatch'), 'bad');
  $('admPassSave').disabled = true;
  zet(t('adm.passbusy'));
  try{
    remember(ENC_KEY, await versleutelToken(adm.token, p1));
    try{ localStorage.removeItem('diana.adm.token'); }catch{}
    $('admPass1').value = $('admPass2').value = '';
    $('admPassLead').dataset.i18n = 'adm.passlead';
    $('admPassLead').textContent = t('adm.passlead');
    zet('', '');
    showStatus('in', t('adm.passsaved'), '');
    toonTokenSlot();
  }catch(err){
    zet('✗ ' + err.message, 'bad');
  }finally{
    $('admPassSave').disabled = false;
  }
};
async function ontgrendel(){
  const fb = $('admUnlockFb');
  const wachtzin = $('admPassIn').value;
  if(!wachtzin) return;
  $('admUnlockBtn').disabled = true;
  fb.textContent = t('adm.passbusy'); fb.className = 'fb';
  try{
    adm.token = await ontsleutelToken(recall(ENC_KEY), wachtzin);
    $('admToken').value = adm.token;
    $('admPassIn').value = '';
    fb.textContent = ''; fb.className = 'fb';
    naOntgrendelen();
  }catch{
    fb.textContent = t('adm.unlockbad'); fb.className = 'fb bad';
  }finally{
    $('admUnlockBtn').disabled = false;
  }
}
$('admUnlockBtn').onclick = ontgrendel;
$('admPassIn').addEventListener('keydown', e => { if(e.key === 'Enter') ontgrendel(); });
$('admForget').onclick = () => {
  wisVersleuteld();
  $('admRemember').checked = false;
  $('admPassIn').value = ''; $('admUnlockFb').textContent = '';
  toonTokenSlot();
  $('admToken').focus();
};

async function gh(path, opts){
  const r = await fetch(GH + path, {
    ...opts,
    headers: {
      'Accept':'application/vnd.github+json',
      'X-GitHub-Api-Version':'2022-11-28',
      'Authorization':'Bearer ' + adm.token,
      ...(opts && opts.body ? {'Content-Type':'application/json'} : {}),
      ...(opts && opts.headers || {}),
    }
  });
  const text = await r.text();
  let data = null; try{ data = text ? JSON.parse(text) : null; }catch{}
  if(!r.ok){
    const msg = (data && data.message) || `HTTP ${r.status}`;
    throw new Error(msg);
  }
  return data;
}

/* Same call, but the file itself instead of the JSON description of it. Only for
   small text files: the contents API refuses anything over one megabyte. */
async function ghRuw(path){
  const r = await fetch(GH + path, {headers:{
    'Accept':'application/vnd.github.raw',
    'X-GitHub-Api-Version':'2022-11-28',
    'Authorization':'Bearer ' + adm.token,
  }});
  if(!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

$('admTest').onclick = async () => {
  const fb = $('admFb');
  if(!adm.repo || !adm.token){ fb.textContent = t('adm.needboth'); fb.className='fb bad'; return; }
  fb.textContent = t('adm.testing'); fb.className = 'fb';
  try{
    // Check both repositories, not just the first: a token that is allowed the
    // public repo but not the private one otherwise only fails halfway through
    // a twenty-megabyte upload.
    const uit = [];
    let alles = true;
    for(const naam of [adm.repo, ...(adm.src && adm.src !== adm.repo ? [adm.src] : [])]){
      const repo = await gh(`/repos/${naam}`);
      const ref  = await gh(`/repos/${naam}/git/ref/heads/${adm.branch}`);
      const can  = repo.permissions && (repo.permissions.push || repo.permissions.admin);
      if(!can) alles = false;
      uit.push(`${can ? '✓' : '⚠'} ${escH(repo.full_name)} · ${escH(adm.branch)} @ ${escH(String(ref.object.sha).slice(0,7))}`);
    }
    fb.innerHTML = uit.join('<br>') + (alles ? '' : `<br>⚠ ${t('adm.noperm')}`);
    fb.className = 'fb ' + (alles ? 'good' : 'bad');
    vulProgrammas();
    $('admSend').disabled = !magVersturen();
  }catch(err){
    fb.textContent = '✗ ' + err.message; fb.className = 'fb bad';
    $('admSend').disabled = true;
  }
};

/* Which country a KMZ belongs to cannot be read from the file: the ONFF export
 * carries its reference numbers in folder names, and there is no reason another
 * country's export does the same. So it is asked, and asked deliberately — no
 * preselection, because a wrong answer here would put a German release in the
 * Belgian folder and overwrite it. Nothing is sent until a country is chosen.
 *
 * The list is every WWFF programme there is, with the ones Diana already has
 * boundaries for at the top: those are the ones being re-uploaded most. */
function vulProgrammas(){
  const sel = $('admProgram'); if(!sel) return;
  const keep = sel.value;
  const have = new Set((countries || []).map(c => c.program));
  const mine = (wwffPrograms || []).filter(p => have.has(p.program));
  const rest = (wwffPrograms || []).filter(p => !have.has(p.program));
  const opt = p => `<option value="${escH(p.program)}">${escH(p.program)} — ${escH(p.country)}</option>`;
  sel.innerHTML = `<option value="">${t('adm.countrypick')}</option>`
    + (mine.length ? `<optgroup label="${t('adm.countryhas')}">${mine.map(opt).join('')}</optgroup>` : '')
    + (rest.length ? `<optgroup label="${t('adm.countrynew')}">${rest.map(opt).join('')}</optgroup>` : '');
  sel.value = keep;
}

/* ---------- is this file what it has been said to be? ----------
 *
 * A KMZ carries no country marker, so the panel asks — and took the answer on
 * trust. Pick the wrong country and a German release goes into the Danish
 * folder; the conversion then finds nothing, writes nothing, and you learn
 * that from a failed build twenty-five megabytes later.
 *
 * So the file is read here first, before any of it leaves the device. A KMZ is
 * a zip with a KML in it and the reference numbers are plain text in there, so
 * this is a matter of unpacking one entry and reading along until the question
 * is settled. Certainty only runs one way: finding numbers of ANOTHER
 * programme proves the file is not this country's, and only that case closes
 * the send button. Finding nothing, an unreadable zip, a browser without
 * DecompressionStream — all of those are said out loud and left to the
 * person. A check that cannot be trusted to be right must not be trusted to
 * say no.
 */
const ZIP_EOCD = 0x06054b50, ZIP_CD = 0x02014b50, ZIP_LOCAL = 0x04034b50;
const SCAN_MAX   = 120e6;   // a KML is large; it is not unbounded
const SCAN_GENOEG = 20;     // hits past which there is nothing left to doubt

/* Where the KML sits inside the KMZ: start, length, and whether it is
   deflated. Read out of the zip's own index rather than guessed at — a KMZ
   may hold images as well, and the first entry is not always the map. */
async function kmzEntry(file){
  const staartLen = Math.min(file.size, 66000);   // max zip comment + the record
  const staart = new DataView(await file.slice(file.size - staartLen).arrayBuffer());
  let eocd = -1;
  for(let i = staart.byteLength - 22; i >= 0; i--){
    if(staart.getUint32(i, true) === ZIP_EOCD){ eocd = i; break; }
  }
  if(eocd < 0) return null;
  const cdLen = staart.getUint32(eocd + 12, true);
  const cdOff = staart.getUint32(eocd + 16, true);
  if(cdOff === 0xffffffff || cdLen === 0xffffffff) return null;   // zip64: not ours to guess at
  const cd = new DataView(await file.slice(cdOff, cdOff + cdLen).arrayBuffer());
  const tekst = new TextDecoder();
  let p = 0, beste = null;
  while(p + 46 <= cd.byteLength && cd.getUint32(p, true) === ZIP_CD){
    const nLen = cd.getUint16(p + 28, true);
    const eLen = cd.getUint16(p + 30, true);
    const cLen = cd.getUint16(p + 32, true);
    const naam = tekst.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nLen));
    if(/\.kml$/i.test(naam) && (!beste || /(^|\/)doc\.kml$/i.test(naam))){
      beste = {naam, method: cd.getUint16(p + 10, true),
               comp: cd.getUint32(p + 20, true), local: cd.getUint32(p + 42, true)};
    }
    p += 46 + nLen + eLen + cLen;
  }
  if(!beste) return null;
  // The local header repeats the name and the extra field, and not always at
  // the same lengths as the index says. The data begins after both.
  const kop = new DataView(await file.slice(beste.local, beste.local + 30).arrayBuffer());
  if(kop.getUint32(0, true) !== ZIP_LOCAL) return null;
  beste.start = beste.local + 30 + kop.getUint16(26, true) + kop.getUint16(28, true);
  return beste;
}

/* A loose .kml (since 2.2.9).
 *
 * The conversion on GitHub only picks up .kmz: per country it takes the newest
 * KMZ and nothing else. A .kml sent as it was went into the waiting room,
 * raised a pull request, and was then passed over without a word: the
 * Portuguese release did exactly that. A KMZ is nothing more than a zip with
 * the KML in it, so the panel makes one here, on the device, before anything
 * is sent: one entry, doc.kml, deflated where the browser can, stored where it
 * cannot. The KMZ is then read back and its KML compared with the original
 * (length and CRC) before it counts; if that fails, the panel says automatic
 * conversion did not work and asks for a .kmz, and nothing is sent. The check
 * below then reads the KMZ like any other. Any other kind of file is refused
 * outright.
 */
const KML_RE = /\.kml$/i, KMZ_RE = /\.kmz$/i;
const CRC_TABEL = (() => {
  const tab = new Uint32Array(256);
  for(let n = 0; n < 256; n++){
    let c = n;
    for(let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tab[n] = c >>> 0;
  }
  return tab;
})();
function crc32(bytes){
  let c = 0xFFFFFFFF;
  for(let i = 0; i < bytes.length; i++) c = CRC_TABEL[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* The zip around one KML, as a File. data is the KML as it goes in (raw or
   deflated), methode 0 or 8, lengte and crc those of the raw KML. */
function bouwKmz(naamBron, gewijzigd, data, methode, lengte, crc){
  const naam = new TextEncoder().encode('doc.kml');
  const d = new Date(gewijzigd || Date.now());
  const tijd  = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const datum = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

  const lokaal = new DataView(new ArrayBuffer(30 + naam.length));
  lokaal.setUint32(0, ZIP_LOCAL, true);   lokaal.setUint16(4, 20, true);
  lokaal.setUint16(6, 0, true);           lokaal.setUint16(8, methode, true);
  lokaal.setUint16(10, tijd, true);       lokaal.setUint16(12, datum, true);
  lokaal.setUint32(14, crc, true);        lokaal.setUint32(18, data.length, true);
  lokaal.setUint32(22, lengte, true);     lokaal.setUint16(26, naam.length, true);
  lokaal.setUint16(28, 0, true);
  new Uint8Array(lokaal.buffer).set(naam, 30);

  const centraal = new DataView(new ArrayBuffer(46 + naam.length));
  centraal.setUint32(0, ZIP_CD, true);     centraal.setUint16(4, 20, true);
  centraal.setUint16(6, 20, true);         centraal.setUint16(8, 0, true);
  centraal.setUint16(10, methode, true);   centraal.setUint16(12, tijd, true);
  centraal.setUint16(14, datum, true);     centraal.setUint32(16, crc, true);
  centraal.setUint32(20, data.length, true); centraal.setUint32(24, lengte, true);
  centraal.setUint16(28, naam.length, true); // extra, comment, disk, attributes: 0
  centraal.setUint32(42, 0, true);         // the local header sits at the very start
  new Uint8Array(centraal.buffer).set(naam, 46);

  const eind = new DataView(new ArrayBuffer(22));
  eind.setUint32(0, ZIP_EOCD, true);
  eind.setUint16(8, 1, true); eind.setUint16(10, 1, true);
  eind.setUint32(12, centraal.byteLength, true);
  eind.setUint32(16, lokaal.byteLength + data.length, true);

  return new File([lokaal.buffer, data, centraal.buffer, eind.buffer],
                  naamBron.replace(KML_RE, '.kmz'), {type: 'application/vnd.google-earth.kmz'});
}

/* Reads the KMZ that was just made back, through the same zip reader the check
   uses, and takes the KML out again: it has to be exactly as long as the one
   chosen, with the same CRC. Only then is it sent. Where the browser cannot
   inflate, a deflated entry is only checked for its structure. */
async function kmzKlopt(kmz, lengte, crc){
  try{
    const e = await kmzEntry(kmz);
    if(!e || (e.method !== 0 && e.method !== 8) || e.comp <= 0) return false;
    let stroom = kmz.slice(e.start, e.start + e.comp).stream();
    if(e.method === 8){
      if(typeof DecompressionStream !== 'function') return true;
      stroom = stroom.pipeThrough(new DecompressionStream('deflate-raw'));
    }
    const bytes = new Uint8Array(await new Response(stroom).arrayBuffer());
    return bytes.length === lengte && crc32(bytes) === crc;
  }catch{ return false; }
}

/* Throws when no sound KMZ could be made: the caller then says so and asks for
   a .kmz instead. Deflated first; if that does not read back right, stored. */
async function kmlNaarKmz(file){
  const ruw = new Uint8Array(await file.arrayBuffer());
  if(!ruw.length) throw new Error('empty');
  const crc = crc32(ruw);
  if(typeof CompressionStream === 'function'){
    try{
      const stroom = new Blob([ruw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const ingepakt = new Uint8Array(await new Response(stroom).arrayBuffer());
      if(ingepakt.length < ruw.length){
        const kmz = bouwKmz(file.name, file.lastModified, ingepakt, 8, ruw.length, crc);
        if(await kmzKlopt(kmz, ruw.length, crc)) return kmz;
      }
    }catch{}
  }
  const kmz = bouwKmz(file.name, file.lastModified, ruw, 0, ruw.length, crc);
  if(await kmzKlopt(kmz, ruw.length, crc)) return kmz;
  throw new Error('kmz not sound');
}

/* What will actually be sent for the chosen file: the file itself for a .kmz,
   the KMZ made from it for a .kml (made once per choice), null for anything
   else. */
let keuzeOmgezet = {bron: null, belofte: null};
function teVersturen(){
  const f = $('admFile').files[0];
  if(!f) return Promise.resolve(null);
  if(KMZ_RE.test(f.name)) return Promise.resolve(f);
  if(!KML_RE.test(f.name)) return Promise.resolve(null);
  if(keuzeOmgezet.bron !== f) keuzeOmgezet = {bron: f, belofte: kmlNaarKmz(f)};
  return keuzeOmgezet.belofte;
}

async function keurBestand(file, prog){
  if(!/^[A-Z0-9]{1,3}FF$/.test(prog)) return {staat:'onbekend'};
  let entry = null;
  try{ entry = await kmzEntry(file); }catch{ entry = null; }
  if(!entry || (entry.method !== 0 && entry.method !== 8)) return {staat:'onbekend'};
  if(entry.method === 8 && typeof DecompressionStream !== 'function') return {staat:'onbekend'};
  if(typeof TextDecoderStream !== 'function') return {staat:'onbekend'};

  const mijne = new RegExp(prog + '-\\d{4}', 'g');
  const ieder = /\b[A-Z0-9]{1,3}FF-\d{3,5}\b/g;
  const vreemd = new Map();
  let raak = 0, gelezen = 0, staart = '', lezer = null;
  try{
    let stroom = file.slice(entry.start, entry.start + entry.comp).stream();
    if(entry.method === 8) stroom = stroom.pipeThrough(new DecompressionStream('deflate-raw'));
    lezer = stroom.pipeThrough(new TextDecoderStream('utf-8')).getReader();
    for(;;){
      const {value, done} = await lezer.read();
      if(done) break;
      gelezen += value.length;
      // Carry the last few characters over into the next chunk: a reference
      // cut in half by a chunk boundary is precisely the one you would miss.
      // The overlap has to be longer than a reference for that to work, which
      // means one sitting entirely inside it is seen twice. That costs a count
      // that can be one too high, and buys not missing one at all.
      const ruw = staart + value;
      staart = ruw.slice(-16);
      const stuk = ruw.toUpperCase();
      raak += (stuk.match(mijne) || []).length;
      if(!raak){
        for(const m of stuk.matchAll(ieder)){
          const p = m[0].split('-')[0];
          if(p !== prog) vreemd.set(p, (vreemd.get(p) || 0) + 1);
        }
      }
      if(raak >= SCAN_GENOEG || gelezen > SCAN_MAX) break;
    }
  }catch{
    return {staat:'onbekend'};
  }finally{
    if(lezer) lezer.cancel().catch(()=>{});
  }
  if(raak) return {staat:'goed', raak};
  if(gelezen > SCAN_MAX) return {staat:'onbekend'};
  if(vreemd.size){
    const top = [...vreemd.entries()].sort((a, b) => b[1] - a[1])[0];
    return {staat:'ander', ander: top[0], raak: top[1]};
  }
  return {staat:'leeg'};
}

/* t() leaves the placeholders to the caller, and every caller until now had
   one of each. These messages name the programme twice over ("this is not a
   DLFF file … send the DLFF release"), and String.replace only ever replaces
   the first one. */
const vulIn = (tekst, waarden) =>
  Object.keys(waarden).reduce((s, k) => s.split('{' + k + '}').join(waarden[k]), tekst);

/* Only a file proven to belong to another country closes the button —
   and the button also stays shut while the reading is still going on, because
   "check the connection" re-opens it from its own handler and would otherwise
   hand you a send button in the middle of a verdict. */
let keurOk = true, keurLoopt = false, keurBezig = 0;

async function keurEnToon(){
  const fb = $('admCheck');
  const file = $('admFile').files[0];
  const prog = $('admProgram').value;
  keurOk = true;
  keurLoopt = false;
  if(!fb) return;
  if(file && !KMZ_RE.test(file.name) && !KML_RE.test(file.name)){
    // Not a map file at all: say so before anything else, country or not.
    ++keurBezig;
    keurOk = false;
    fb.hidden = false;
    fb.className = 'fb bad';
    fb.textContent = vulIn(t('adm.badtype'), {name: file.name});
    $('admSend').disabled = true;
    return;
  }
  if(!file || !prog){
    fb.hidden = true;
    $('admSend').disabled = !magVersturen();
    return;
  }
  keurLoopt = true;
  // A second choice while the first is still being read must win, however the
  // two finish: the answer belongs to the file that is selected now.
  const beurt = ++keurBezig;
  fb.hidden = false;
  fb.className = 'fb';
  fb.textContent = t('adm.checking');
  $('admSend').disabled = true;
  let echt = file, voor = '';
  if(KML_RE.test(file.name)){
    try{ echt = await teVersturen(); }catch{ echt = null; }
    if(beurt !== keurBezig) return;
    if(!echt){
      keurLoopt = false; keurOk = false;
      fb.className = 'fb bad';
      fb.textContent = t('adm.kmlfail');
      $('admSend').disabled = true;
      return;
    }
    voor = vulIn(t('adm.kmlwrapped'), {name: echt.name}) + ' ';
  }
  const uit = await keurBestand(echt, prog);
  if(beurt !== keurBezig) return;
  keurLoopt = false;

  if(uit.staat === 'goed'){
    fb.className = 'fb good';
    fb.textContent = voor + vulIn(t('adm.checkok'),
      {prog, n: uit.raak >= SCAN_GENOEG ? SCAN_GENOEG + '+' : uit.raak});
  }else if(uit.staat === 'ander'){
    keurOk = false;
    fb.className = 'fb bad';
    fb.textContent = voor + vulIn(t('adm.checkwrong'), {prog, other: uit.ander});
  }else if(uit.staat === 'leeg'){
    fb.className = 'fb warn';
    fb.textContent = voor + vulIn(t('adm.checknone'), {prog});
  }else{
    fb.className = 'fb';
    fb.textContent = voor + t('adm.checkfail');
  }
  $('admSend').disabled = !magVersturen();
}

function magVersturen(){
  return !!($('admFile').files.length && $('admProgram').value && adm.repo && adm.token
            && keurOk && !keurLoopt);
}
$('admFile').addEventListener('change', () => { keurEnToon(); });
$('admProgram').addEventListener('change', () => { keurEnToon(); });

/* Large files to base64 in chunks — done in one go, the call stack overflows. */
function toBase64(buf){
  const bytes = new Uint8Array(buf);
  let bin = '';
  const CH = 0x8000;
  for(let i=0;i<bytes.length;i+=CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i+CH));
  return btoa(bin);
}

const STEPS = ['adm.s1','adm.s2','adm.s3','adm.s4','adm.s5','adm.s6','adm.s7','adm.s8','adm.s9'];
function drawSteps(at, err, toelichting){
  $('admSteps').hidden = false;
  $('admSteps').innerHTML = STEPS.map((k,i) => {
    const cls = err && i===at ? 'err' : i < at ? 'done' : i === at ? 'now' : '';
    const mk  = err && i===at ? '✗' : i < at ? '✓' : i === at ? '…' : '·';
    const bij = (!err && i === at && toelichting) ? ` <span class="hint">— ${escH(toelichting)}</span>` : '';
    return `<div class="step ${cls}"><span class="mk">${mk}</span><span>${t(k)}${bij}</span></div>`;
  }).join('') + (err ? `<div class="step err"><span class="mk">!</span><span>${escH(err)}</span></div>` : '');
}

/* The upload in short:
 *
 *   1-6  the KMZ lands in incoming/ on main of the SOURCE repo. A waiting room,
 *        not a source: the nightly build never looks in there, so a file that
 *        ends up here can never get published of its own accord.
 *   7    start the conversion in the APP repo, with a branch name as the order.
 *   8    wait until that branch exists — that is the sign the build is done.
 *   9    turn it into a pull request.
 *
 * Why the app opens that pull request and not the workflow: a pull request
 * created with the built-in GITHUB_TOKEN starts no workflows. The preview would
 * then never be built. With the administrator's token it is.
 */
const WACHT_MAX = 40;      // 40 × 6 s = four minutes before we give up
const WACHT_MS  = 6000;

function bewaarBezig(gegevens){ remember('adm.bezig', gegevens ? JSON.stringify(gegevens) : ''); }
function huidigBezig(){ try{ return JSON.parse(recall('adm.bezig') || 'null'); }catch{ return null; } }

const slaap = ms => new Promise(r => setTimeout(r, ms));

/* Waits until the build has put its branch down. The workflow commits empty if
   it has to, precisely so that this branch always appears — otherwise "no
   changes" would be indistinguishable here from "build failed". */
async function wachtOpBranch(branch, vanaf){
  for(let poging = vanaf || 0; poging < WACHT_MAX; poging++){
    try{
      await gh(`/repos/${adm.repo}/git/ref/heads/${branch}`);
      return true;
    }catch{}
    drawSteps(7, null, `${t('adm.building')} (${poging + 1}/${WACHT_MAX})`);
    await slaap(WACHT_MS);
  }
  return false;
}

async function opentPr(branch, bestand, program){
  let rapport = '';
  try{
    rapport = await ghRuw(`/repos/${adm.repo}/contents/report.md?ref=${encodeURIComponent(branch)}`);
  }catch{}
  return gh(`/repos/${adm.repo}/pulls`, {
    method:'POST', body: JSON.stringify({
      title:`Nieuwe ${program || 'ONFF'}-release: ${bestand}`, head: branch, base: adm.branch,
      body:`Omgezet uit \`incoming/${program ? program + '/' : ''}${bestand}\` in de bron-repo, `
         + `gestart vanuit het beheerscherm van Diana.\n\n`
         + `Kijk naar de preview vóór je merget. Publiceer je, dan verhuist het bronbestand naar `
         + `\`source/${program ? program + '/' : ''}\`.\n\n`
         + (rapport ? `---\n\n${rapport}` : '')})});
}

$('admSend').onclick = async () => {
  const prog = $('admProgram').value;
  let file = null;
  const gekozen = $('admFile').files[0];
  if(gekozen && !KMZ_RE.test(gekozen.name) && !KML_RE.test(gekozen.name)){
    // Normally the button is already shut for this; say it here too, before
    // anything is sent, should it ever be pressed anyway.
    showStatus('out', t('adm.failed'), vulIn(t('adm.badtype'), {name: gekozen.name}));
    return;
  }
  try{ file = await teVersturen(); }catch{ file = null; }   // a .kml goes out as .kmz
  if(!file || !prog) return;
  $('admSend').disabled = true;
  uploadLoopt = true;
  const bron   = bronRepo();
  // A folder per country, in the waiting room and in source/ alike. That is
  // what keeps a new German release from landing on top of the Belgian one.
  const path   = (adm.path.replace(/^\/|\/$/g,'') + '/' + prog + '/' + file.name).replace(/^\//,'');
  const stamp  = new Date().toISOString().slice(0,16).replace(/[-:T]/g,'');
  const branch = `diana-data-${stamp}`;
  let step = 0;
  try{
    drawSteps(step);                                            // 1 fetch the base
    const ref = await gh(`/repos/${bron}/git/ref/heads/${adm.branch}`);
    const baseSha = ref.object.sha;

    drawSteps(++step);                                          // 2 read the file in
    const b64 = toBase64(await file.arrayBuffer());

    drawSteps(++step);                                          // 3 blob
    const blob = await gh(`/repos/${bron}/git/blobs`, {
      method:'POST', body: JSON.stringify({content:b64, encoding:'base64'})});

    drawSteps(++step);                                          // 4 tree
    const baseCommit = await gh(`/repos/${bron}/git/commits/${baseSha}`);
    const tree = await gh(`/repos/${bron}/git/trees`, {
      method:'POST', body: JSON.stringify({base_tree: baseCommit.tree.sha,
        tree:[{path, mode:'100644', type:'blob', sha: blob.sha}]})});

    drawSteps(++step);                                          // 5 commit
    const commit = await gh(`/repos/${bron}/git/commits`, {
      method:'POST', body: JSON.stringify({
        message:`bron: ${file.name} in de wachtruimte gezet via Diana`,
        tree: tree.sha, parents:[baseSha]})});

    drawSteps(++step);                                          // 6 update the waiting room
    await gh(`/repos/${bron}/git/refs/heads/${adm.branch}`, {
      method:'PATCH', body: JSON.stringify({sha: commit.sha})});

    drawSteps(++step);                                          // 7 start the conversion
    await gh(`/repos/${adm.repo}/actions/workflows/build-data.yml/dispatches`, {
      method:'POST', body: JSON.stringify({ref: adm.branch, inputs:{branch}})});
    // From here on there is work under way that outlives the app. Anyone who
    // closes the app while the build is running finds it again on the next
    // opening via hervatUpload().
    bewaarBezig({branch, file: file.name, program: prog, at: new Date().toISOString()});
    // This upload is now the one to follow. The previous pull request, if the
    // app still remembered one, would otherwise stand in its way after a
    // restart (see hervatUpload). It stays on GitHub, and the cleanup list
    // still shows its file.
    bewaarPr(null); stopPrPoll();
    toonPr().catch(()=>{});

    drawSteps(++step);                                          // 8 wait for the branch
    const er = await wachtOpBranch(branch);
    if(!er){ drawSteps(7, t('adm.buildslow')); showStatus('out', t('adm.failed'), t('adm.buildslow')); return; }

    drawSteps(++step);                                          // 9 pull request
    const pr = await opentPr(branch, file.name, prog);

    drawSteps(STEPS.length);
    bewaarBezig(null);
    $('admSteps').innerHTML += `<div class="step done"><span class="mk">→</span>
      <a href="${escH(pr.html_url)}" target="_blank" rel="noopener">${t('adm.openpr')} #${escH(pr.number)}</a></div>`;
    showStatus('in', t('adm.done'), `#${pr.number} · ${file.name}`);
    bewaarPr(pr, file.name, prog);
    toonPr().catch(()=>{});
  }catch(err){
    drawSteps(step, err.message);
    showStatus('out', t('adm.failed'), err.message);
  }finally{
    uploadLoopt = false;
    $('admSend').disabled = false;
  }
};

/* If you closed the app while the conversion was running, this picks up the
   thread again: the branch does exist by now, only the pull request was never
   made out of it. */

async function hervatUpload(){
  const bezig = huidigBezig();
  if(!bezig || !adm.repo || !adm.token || uploadLoopt) return;
  // Only a pull request for this very branch means the work is done. Until
  // 2.2.9 any remembered pull request counted, also an older one, and then
  // the upload under way was thrown away: after a restart its follow-up was
  // simply gone, while the build on GitHub ran on.
  const oud = huidigePr();
  if(oud && oud.branch === bezig.branch){ bewaarBezig(null); return; }
  try{
    // Maybe there is already a pull request for this branch — then just pick it up.
    const bestaand = await gh(`/repos/${adm.repo}/pulls?state=open&head=${adm.repo.split('/')[0]}:${encodeURIComponent(bezig.branch)}`);
    if(bestaand && bestaand.length){
      bewaarPr(bestaand[0], bezig.file, bezig.program); bewaarBezig(null);
      showStatus('in', t('adm.resumed'), `#${bestaand[0].number}`);
      toonPr().catch(()=>{});
      return;
    }
    await gh(`/repos/${adm.repo}/git/ref/heads/${bezig.branch}`);   // does the branch exist yet?
    const pr = await opentPr(bezig.branch, bezig.file, bezig.program);
    bewaarPr(pr, bezig.file, bezig.program); bewaarBezig(null);
    showStatus('in', t('adm.resumed'), `#${pr.number}`);
    toonPr().catch(()=>{});
  }catch{
    // Branch does not exist yet: the build is probably still running. Try
    // again in a while for as long as this screen is open, and show that it
    // is under way (toonPr), instead of nothing at all.
    toonPr().catch(()=>{});
    if(!hervatTimer && bezigLeeftijd(bezig) < HERVAT_TOT){
      hervatTimer = setTimeout(() => { hervatTimer = null; hervatUpload().catch(()=>{}); }, HERVAT_ELKE);
    }
  }
}
function bezigLeeftijd(bezig){
  const t0 = Date.parse(bezig && bezig.at);
  return isNaN(t0) ? Infinity : Date.now() - t0;
}

/* The follow-up card while a conversion runs and there is no pull request
   yet: that state used to show nothing, which looked like a lost upload. */
function toonLopend(bezig){
  const card = $('admPrCard');
  card.hidden = false; stopPrPoll();
  const oud = bezigLeeftijd(bezig) >= HERVAT_TOT;
  const vergrendeld = !adm.token && heeftVersleuteld();
  $('admPrHead').textContent = vergrendeld ? t('adm.prlocked')
    : vulIn(t(oud ? 'adm.runstale' : 'adm.running'), {file: bezig.file || '?', prog: bezig.program || '?'});
  $('admPrHead').className = 'fb' + (oud && !vergrendeld ? ' warn' : '');
  $('admPrChecks').innerHTML = (oud || vergrendeld) ? ''
    : `<div class="step now"><span class="mk">…</span><span>${escH(t('adm.prwaiting'))}</span></div>`;
  $('admPrPreview').innerHTML = oud && !vergrendeld
    ? `<button class="btn ghost" id="admRunForget">${escH(t('adm.runforget'))}</button>` : '';
  if(oud && !vergrendeld){
    $('admRunForget').onclick = () => { bewaarBezig(null); toonPr().catch(()=>{}); };
  }
  $('admPrReport').hidden = true;
  $('admPrMerge').disabled = true; $('admPrClose').disabled = true;
}

/* ================================================================== *
 * Following up the outstanding upload — without going to github.com
 *
 * After an upload the pull request is the only thing still standing between
 * you and the live site. Everything you need for that is here: are the
 * workflows still running, where is the preview, what does the diff report
 * say, and the two buttons that finish it off. The pull request is kept in
 * localStorage, so you are allowed to close the app in between.
 * ================================================================== */
let prPoll = null;

/* Where a pull request's source file sits in the waiting room. Older records
   have no country on them; those are from the flat layout and are still moved
   correctly by their bare filename. */
function bronPad(opgeslagen){
  if(!opgeslagen || !opgeslagen.file) return '';
  return opgeslagen.program ? `${opgeslagen.program}/${opgeslagen.file}` : opgeslagen.file;
}

function bewaarPr(pr, bestand, program){
  const gegevens = pr ? JSON.stringify({
    number: pr.number, branch: pr.head.ref, url: pr.html_url,
    file: bestand || '', program: program || '', at: new Date().toISOString()
  }) : '';
  remember('adm.pr', gegevens);
}
function huidigePr(){
  try{ return JSON.parse(recall('adm.pr') || 'null'); }catch{ return null; }
}
function stopPrPoll(){ if(prPoll){ clearInterval(prPoll); prPoll = null; } }

/* Coming back to the app is a refresh in itself.
 *
 * A phone does not sit and wait: you switch to GitHub, or WhatsApp, or the
 * screen just locks, and the browser suspends its own timers the moment the
 * tab goes into the background — the 15 s poll above included. Nothing in the
 * page can keep a timer running while it is not the one on screen; the only
 * moment that is guaranteed to run again is the tap that brings it back. So
 * that tap is treated as a refresh: this fires whenever the page becomes
 * visible again and re-runs toonPr(), which also renders the waiting-room
 * cleanup list underneath it (its very first line) — the one place that had
 * no polling of its own at all and so went stale for exactly as long as you
 * were looking elsewhere. Harmless when the admin screen was never opened:
 * toonPr() itself does nothing without a repo and a token. */
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible' && document.body.classList.contains('admin')){
    toonPr().catch(()=>{});
    hervatUpload().catch(()=>{});
  }
});

function previewUrl(nummer){
  // pages.yml always publishes previews on this same pattern. Mind the
  // exception: a repo named exactly <owner>.github.io sits at the root of the
  // domain and not in a subfolder. Without this rule the preview link becomes
  // .../diana-onff.github.io/preview/pr-3/ and that is a 404. The same rule
  // lives in build/paginabasis.sh — change one, change both.
  const [eigenaar, repo] = (adm.repo || '').split('/');
  if(!eigenaar || !repo) return null;
  const e = eigenaar.toLowerCase();
  const basis = repo.toLowerCase() === `${e}.github.io`
    ? `https://${e}.github.io`
    : `https://${e}.github.io/${repo}`;
  return `${basis}/preview/pr-${nummer}/`;
}

async function toonPr(){
  // Independent of everything below: whatever is still sitting in the waiting
  // room, tracked pull request or not, gets its own chance to be cleaned up.
  renderCleanup().catch(()=>{});

  const opgeslagen = huidigePr();
  const card = $('admPrCard');
  const lopend = huidigBezig();
  if(lopend && adm.repo && (!opgeslagen || opgeslagen.branch !== lopend.branch)
     && (adm.token || heeftVersleuteld())){
    toonLopend(lopend);
    return;
  }
  if(opgeslagen && adm.repo && !adm.token && heeftVersleuteld()){
    // Locked: the pull request is still there, it only waits for the passphrase.
    card.hidden = false; stopPrPoll();
    $('admPrHead').textContent = t('adm.prlocked'); $('admPrHead').className = 'fb';
    $('admPrChecks').innerHTML = ''; $('admPrPreview').innerHTML = '';
    $('admPrReport').hidden = true;
    $('admPrMerge').disabled = true; $('admPrClose').disabled = true;
    return;
  }
  if(!opgeslagen || !adm.repo || !adm.token){ card.hidden = true; stopPrPoll(); return; }
  card.hidden = false;
  $('admPrClose').disabled = false;

  let pr;
  try{
    pr = await gh(`/repos/${adm.repo}/pulls/${opgeslagen.number}`);
  }catch{
    $('admPrHead').textContent = t('adm.prgone');
    $('admPrHead').className = 'fb bad';
    bewaarPr(null); stopPrPoll();
    return;
  }

  // Already merged or closed while the app was shut: then there is nothing left
  // to follow up and the card disappears by itself.
  if(pr.state !== 'open'){
    // Handled outside the app — on github.com, or on another device. In that
    // case the source file has not moved from its place yet; that happens here
    // after all, so the waiting room doesn't quietly stay full.
    let bijschrift = '';
    let verplaatst = true;
    try{
      if(await verplaatsBron(bronPad(opgeslagen), !!pr.merged)){
        bijschrift = ' · ' + t(pr.merged ? 'adm.promoted' : 'adm.discarded');
      }
    }catch{
      verplaatst = false;
      bijschrift = ' · ' + t('adm.promotefail');
    }
    $('admPrHead').textContent = (pr.merged ? t('adm.prmerged') : t('adm.prclosed')) + bijschrift;
    $('admPrHead').className = 'fb ' + (verplaatst ? 'good' : 'bad');
    $('admPrMerge').disabled = true;
    stopPrPoll();
    if(verplaatst){
      // Nothing left to retry — the bookkeeping can go.
      $('admPrChecks').innerHTML = '';
      bewaarPr(null); bewaarBezig(null);
    } else {
      // The file is still in incoming/. Keep the record so a refresh — this
      // button, or the cleanup list below — tries the move again instead of
      // forcing a trip to github.com.
      $('admPrChecks').innerHTML =
        `<button class="btn ghost" id="admPrRetryMove">${t('adm.retry')}</button>`;
      $('admPrRetryMove').onclick = () => toonPr().catch(()=>{});
    }
    return;
  }

  const sha = pr.head.sha;
  let runs = [];
  try{
    const r = await gh(`/repos/${adm.repo}/actions/runs?head_sha=${sha}&per_page=20`);
    runs = r.workflow_runs || [];
  }catch{}

  // Per workflow only the newest run: a second push to the same branch leaves
  // the old run standing, and that says nothing about the current state anymore.
  const nieuwste = new Map();
  for(const run of runs) if(!nieuwste.has(run.name)) nieuwste.set(run.name, run);
  const lijst = [...nieuwste.values()];

  const bezig    = lijst.some(r => r.status !== 'completed');
  const mislukt  = lijst.some(r => r.status === 'completed' && r.conclusion !== 'success' && r.conclusion !== 'skipped');
  const klaar    = lijst.length > 0 && !bezig && !mislukt;

  $('admPrHead').innerHTML =
    `#${escH(pr.number)} · <a href="${escH(pr.html_url)}" target="_blank" rel="noopener">${escH(pr.title)}</a>`;
  $('admPrHead').className = 'fb';

  $('admPrChecks').innerHTML = lijst.length
    ? lijst.map(r => {
        const cls = r.status !== 'completed' ? 'now'
                  : (r.conclusion === 'success' || r.conclusion === 'skipped') ? 'done' : 'err';
        const mk  = r.status !== 'completed' ? '…'
                  : (r.conclusion === 'success' || r.conclusion === 'skipped') ? '✓' : '✗';
        return `<div class="step ${cls}"><span class="mk">${mk}</span><span>${escH(r.name)}</span></div>`;
      }).join('')
    : `<div class="step now"><span class="mk">…</span><span>${t('adm.prwaiting')}</span></div>`;

  const url = previewUrl(pr.number);
  $('admPrPreview').innerHTML = (klaar && url)
    ? `<a href="${escH(url)}" target="_blank" rel="noopener">🗺️ ${t('adm.prpreview')}</a>`
    : `<span class="hint">${bezig ? t('adm.prwaiting') : mislukt ? t('adm.prfailed') : ''}</span>`;

  // The diff report. For an upload out of the waiting room it sits in the body
  // of the pull request itself; for a pull request someone opened by hand, the
  // workflow sticks it underneath as a comment. Show both.
  const schoon = s => s
    .replace('<!-- diana-datarapport -->','')
    .replace(/<\/?(details|summary|sub)>/g,'')
    .replace(/\*\*/g,'')
    .trim();
  try{
    const box = $('admPrReport');
    let tekst = '';
    const opmerkingen = await gh(`/repos/${adm.repo}/issues/${pr.number}/comments`);
    const rapport = (opmerkingen || []).filter(c => (c.body||'').startsWith('<!-- diana-datarapport -->')).pop();
    if(rapport) tekst = schoon(rapport.body);
    else if(pr.body && pr.body.includes('---')) tekst = schoon(pr.body.split('---').slice(1).join('---'));
    box.hidden = false;
    box.textContent = tekst || t('adm.prnoreport');
  }catch{}

  // Publishing is only allowed once everything is green. Merging while the build
  // is still running is exactly the mistake the preview exists to prevent.
  $('admPrMerge').disabled = !klaar;

  // Poll while there is still something to wait for — not only while a run is
  // actually `bezig`. Right after a push there is a real gap, seconds to
  // sometimes closer to a minute, before GitHub's Actions API lists a run for
  // it at all: `lijst` is empty then, `bezig` is `false` (nothing to be busy
  // WITH), and this used to just sit there showing "in afwachting" forever —
  // "verversen" was the only way out. `!klaar && !mislukt` also covers that gap;
  // once a run finally appears the ordinary `bezig` case takes over as before.
  stopPrPoll();
  if(!klaar && !mislukt) prPoll = setInterval(() => { toonPr().catch(()=>{}); }, 15000);
}

$('admPrRefresh').onclick = () => toonPr().catch(err => showStatus('out', err.message, ''));

/* ---------- clearing out the waiting room ----------
 *
 * After your decision the source file still has to move: on publish from
 * incoming/ to source/, on reject into the bin. That happens here, in the app,
 * with your own token — and not in a workflow. That saves a second write token
 * in the public repo, and that token is exactly the thing you would rather not
 * have sitting there.
 *
 * The file itself does not travel along: git already knows it by its hash, so we
 * only write a new tree pointing at that same hash. Moving twenty megabytes thus
 * costs a mere handful of small calls.
 *
 * The price of this choice: close the app right after publishing and the file
 * stays put in incoming/. Annoying, not dangerous — the nightly build never
 * looks there. The next upload or clean-up puts it right.
 */
async function verplaatsBron(pad, naarSource){
  if(!pad) return false;
  const bron = bronRepo();
  // `pad` is relative to the waiting room and usually starts with the country
  // folder ("ONFF/ONFF 20260101.kmz"). Publishing therefore lands it in
  // source/ONFF/, beside the previous release of that same country and nowhere
  // near anyone else's. A bare filename — the old, Belgium-only layout — still
  // works and still ends up directly in source/.
  const rel   = String(pad).replace(/^\/+/, '');
  const vanaf = `${adm.path.replace(/^\/|\/$/g,'')}/${rel}`;
  const naar  = `source/${rel}`;

  const ref  = await gh(`/repos/${bron}/git/ref/heads/${adm.branch}`);
  const base = ref.object.sha;
  const baseCommit = await gh(`/repos/${bron}/git/commits/${base}`);
  const boom = await gh(`/repos/${bron}/git/trees/${baseCommit.tree.sha}?recursive=1`);
  const item = (boom.tree || []).find(x => x.path === vanaf);
  if(!item) return false;                      // already cleared out, nothing to do

  const wijzigingen = [{path: vanaf, mode:'100644', type:'blob', sha: null}];
  if(naarSource) wijzigingen.unshift({path: naar, mode:'100644', type:'blob', sha: item.sha});

  const tree = await gh(`/repos/${bron}/git/trees`, {
    method:'POST', body: JSON.stringify({base_tree: baseCommit.tree.sha, tree: wijzigingen})});
  const commit = await gh(`/repos/${bron}/git/commits`, {
    method:'POST', body: JSON.stringify({
      message: naarSource
        ? `bron: ${rel} goedgekeurd en naar source/ verplaatst`
        : `bron: ${rel} afgewezen en uit de wachtruimte verwijderd`,
      tree: tree.sha, parents:[base]})});
  await gh(`/repos/${bron}/git/refs/heads/${adm.branch}`, {
    method:'PATCH', body: JSON.stringify({sha: commit.sha})});
  return true;
}

/* ---------- cleaning up the waiting room by hand ----------
 *
 * Independent of any pull request the app happens to be tracking: a merge or
 * a close done on github.com, a move that failed halfway, a second device —
 * all of those leave incoming/ as the only place that still remembers what
 * is unfinished. This lists it directly from the source repo and lets you
 * finish the job without one of those specific situations having to apply.
 */
async function lijstWachtruimte(){
  const bron = bronRepo();
  const pad  = adm.path.replace(/^\/|\/$/g,'');
  if(!bron || !adm.token || !pad) return [];
  try{
    // One tree call rather than one per country folder: the waiting room holds
    // a folder per country now, and a listing that only looked at the top level
    // would report it empty while files sat in it.
    const ref  = await gh(`/repos/${bron}/git/ref/heads/${adm.branch}`);
    const commit = await gh(`/repos/${bron}/git/commits/${ref.object.sha}`);
    const boom = await gh(`/repos/${bron}/git/trees/${commit.tree.sha}?recursive=1`);
    return (boom.tree || [])
      .filter(x => x.type === 'blob' && x.path.startsWith(pad + '/') && /\.kmz$/i.test(x.path))
      .map(x => ({ path: x.path.slice(pad.length + 1), name: x.path.split('/').pop() }));
  }catch{
    return [];   // no incoming/ yet, or nothing readable — same as "nothing to clean up"
  }
}

async function renderCleanup(){
  const card = $('admCleanupCard');
  if(!bronRepo() || !adm.token){ card.hidden = true; return; }
  const bestanden = await lijstWachtruimte();
  card.hidden = false;
  $('admCleanupList').innerHTML = bestanden.length ? bestanden.map(b => `
    <div style="margin:10px 0;padding:10px;border:1px solid var(--line);border-radius:10px">
      <div style="font-weight:650;margin-bottom:8px;word-break:break-all">${escH(b.path)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn ghost" data-promote="${escH(b.path)}">${t('adm.cleanuppromote')}</button>
        <button class="btn ghost" data-discard="${escH(b.path)}">${t('adm.cleanupdiscard')}</button>
      </div>
    </div>`).join('') : `<p class="hint">${t('adm.cleanupempty')}</p>`;
}

$('admCleanupList').addEventListener('click', async (e) => {
  const knop = e.target.closest('[data-promote], [data-discard]');
  if(!knop) return;
  const naarSource = knop.hasAttribute('data-promote');
  const bestand = knop.getAttribute(naarSource ? 'data-promote' : 'data-discard');
  if(!naarSource && !confirm(t('adm.cleanupconfirm'))) return;
  knop.closest('div[style]').querySelectorAll('button').forEach(b => b.disabled = true);
  try{
    await verplaatsBron(bestand, naarSource);
    showStatus('in', t(naarSource ? 'adm.promoted' : 'adm.discarded'), bestand);
  }catch(err){
    showStatus('out', t('adm.failed'), err.message);
  }finally{
    renderCleanup().catch(()=>{});
  }
});

$('admCleanupRefresh').onclick = () => renderCleanup().catch(err => showStatus('out', err.message, ''));

$('admPrMerge').onclick = async () => {
  const opgeslagen = huidigePr();
  if(!opgeslagen) return;
  $('admPrMerge').disabled = true;
  try{
    await gh(`/repos/${adm.repo}/pulls/${opgeslagen.number}/merge`, {
      method:'PUT',
      body: JSON.stringify({merge_method:'merge',
        commit_title:`Nieuwe bronrelease samengevoegd via Diana (#${opgeslagen.number})`})});
    // Cleaning up the branch is allowed to fail — the merge is what counts.
    try{ await gh(`/repos/${adm.repo}/git/refs/heads/${opgeslagen.branch}`, {method:'DELETE'}); }catch{}

    // Only now is the source file promoted. The order is deliberate: first the
    // data is live, only then does the file get to be called a source. The other
    // way round, a failed merge would leave a KMZ in source/ that was never
    // published.
    let bijschrift = `#${opgeslagen.number}`;
    try{
      if(await verplaatsBron(bronPad(opgeslagen), true)) bijschrift += ` · ${t('adm.promoted')}`;
      showStatus('in', t('adm.prmerged'), bijschrift);
      bewaarPr(null); bewaarBezig(null); stopPrPoll();
      $('admPrCard').hidden = true;
    }catch(err){
      // The merge is done and cannot be undone — only the move failed. Leave
      // the bookkeeping in place: a refresh now finds an already-merged pull
      // request and simply tries the move again, exactly as if the merge had
      // happened outside the app.
      showStatus('out', t('adm.promotefail'), err.message);
      toonPr().catch(()=>{});
    }
  }catch(err){
    showStatus('out', t('adm.failed'), err.message);
    $('admPrMerge').disabled = false;
  }
};

$('admPrClose').onclick = async () => {
  const opgeslagen = huidigePr();
  if(!opgeslagen) return;
  if(!confirm(t('adm.prconfirm'))) return;
  try{
    await gh(`/repos/${adm.repo}/pulls/${opgeslagen.number}`, {
      method:'PATCH', body: JSON.stringify({state:'closed'})});
    try{ await gh(`/repos/${adm.repo}/git/refs/heads/${opgeslagen.branch}`, {method:'DELETE'}); }catch{}

    // Rejecting also means: the source file must not be left lying around.
    // Otherwise it is still there a month later and nobody remembers why.
    let bijschrift = `#${opgeslagen.number}`;
    try{
      if(await verplaatsBron(bronPad(opgeslagen), false)) bijschrift += ` · ${t('adm.discarded')}`;
      showStatus('in', t('adm.prclosed'), bijschrift);
      bewaarPr(null); bewaarBezig(null); stopPrPoll();
      $('admPrCard').hidden = true;
    }catch(err){
      // Closed, but the discard itself failed. Same recovery as a failed
      // promotion: keep the record, let a refresh try again.
      showStatus('out', t('adm.promotefail'), err.message);
      toonPr().catch(()=>{});
    }
  }catch(err){
    showStatus('out', t('adm.failed'), err.message);
  }
};

/* ---------- embed code ---------- */
function buildEmbed(){
  const base = location.origin + location.pathname.replace(/[^/]*$/,'');
  const q = ['embed=1'];
  const prov = $('embProv').value.trim(); if(prov) q.push('prov=' + encodeURIComponent(prov));
  const lg   = $('embLang').value.trim(); if(lg)   q.push('lang=' + encodeURIComponent(lg));
  const pg   = $('embProg').value.trim().toUpperCase(); if(pg) q.push('prog=' + encodeURIComponent(pg));
  // Spots are on in every embed by default; only switching them off needs a word.
  if(!$('embSpots').checked) q.push('spots=0');
  if($('embWorld').checked) q.push('world=1');
  $('embCode').textContent =
`<iframe src="${base}?${q.join('&')}"
        width="100%" height="600" style="border:0"
        loading="lazy" allow="geolocation"></iframe>`;
}
['embProv','embLang','embProg'].forEach(id => $(id).addEventListener('input', buildEmbed));
$('embSpots').addEventListener('change', buildEmbed);
$('embWorld').addEventListener('change', buildEmbed);
$('embCopy').onclick = async () => {
  try{ await navigator.clipboard.writeText($('embCode').textContent);
       showStatus('in', t('adm.copied'), ''); }
  catch{ showStatus('out', t('adm.copyfail'), ''); }
};

