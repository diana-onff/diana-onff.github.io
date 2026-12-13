/* ------------------------------------------------------------------ *
 * Spots — WWFF Spotline. Step 4 of the plan.
 * Spotline's static JSON files, refreshed every 30 s as they themselves
 * recommend, paused as soon as the tab is not visible.
 * ------------------------------------------------------------------ */
const SPOTS_URL  = 'https://spots.wwff.co/static/spots.json';
const AGENDA_URL = 'https://spots.wwff.co/static/agendas_active.json';
const AGENDA_ALL = 'https://spots.wwff.co/static/agendas.json';
const REFRESH_MS = 30000;

let spots = [], agenda = [], spotsAt = null, spotsError = null;
// 'all' (worldwide) or a programme code such as 'ONFF' or 'PAFF' (one
// country). There used to be a separate 'onff' value as well, which did
// exactly what the code 'ONFF' already did — a special case for the one
// country Diana happened to start with. It is gone: the first button in the
// filter now carries a real programme code, the one that goes with your
// callsign unless you pick another. Anything saved under the old value is
// read as 'ONFF' below.
// Worldwide is the factory setting; anyone who once chose something else gets
// that back on every subsequent start — see Settings → Spots filter.
// The key was deliberately renamed from 'arcs' to 'arcs2': the lines should be
// on by default, and anyone who once switched them off back when the button
// worked the other way round would otherwise be stuck with a choice they never
// meant to make.
let showArcs = recall('arcs2') !== '0';
let showSpots = recall('spots') !== '0', spotFilter = recall('spotFilter2') || 'all', spotTab = 'spots', spotTimer = null, here = null;
if(spotFilter === 'onff') spotFilter = 'ONFF';        // from before the filter spoke programme codes

// Bring the menu switches in line right after reading the preferences.
// applyVisibility() does this too, but it bails out as long as the map layers
// are not there — and precisely when the style fails to load you don't want a
// menu claiming the opposite.
syncSwitch('spots', showSpots);
syncSwitch('arcs',  showArcs);
// The same for the country / Worldwide buttons (here and in Settings), from
// the saved choice, straight away. They used to wait for populateSpotCountries(),
// which only runs once all data is in: on a slow connection the buttons showed
// the page's own starting state (ONFF) for several seconds while the filter
// itself was on Worldwide. Since 2.2.4.
syncSpotFilterUI();
let agendaSkipped = 0;

function startSpots(){
  if(spotTimer) return;
  fetchSpots();
  spotTimer = setInterval(()=>{ if(!document.hidden) fetchSpots(); }, REFRESH_MS);
}
async function fetchSpots(){
  try{
    // Spotline makes three files available; we use all three of them.
    const [s,a,all] = await Promise.all([
      fetch(SPOTS_URL,{cache:'no-store'}).then(r=>r.json()),
      fetch(AGENDA_URL,{cache:'no-store'}).then(r=>r.json()).catch(()=>[]),
      fetch(AGENDA_ALL,{cache:'no-store'}).then(r=>r.json()).catch(()=>[])
    ]);
    spots = Array.isArray(s) ? s : [];
    // Activations under way first, then the announced ones still to come.
    const active = Array.isArray(a) ? a : [];
    const later  = (Array.isArray(all) ? all : []).filter(x =>
      !active.some(y => String(y.id) === String(x.id)));
    agenda = active.concat(later);
    spotsAt = new Date(); spotsError = null;
  }catch(err){
    // A TypeError with no status code almost always means: blocked by CORS.
    spotsError = (err instanceof TypeError)
      ? 'Spotline weigert de rechtstreekse verbinding (CORS). Hiervoor is de proxy uit het plan nodig.'
      : ('Spots ophalen mislukt: ' + err.message);
  }
  paintSpots(); renderSpots();
}

/* Coming back to the app deserves its own refresh, not a wait for whichever
   moment the 30 s timer above happens to land on next. That timer already
   skips a tick while the tab is hidden — sensible, no point spending battery
   and data on a screen nobody is looking at — but that leaves the spots list,
   and the arc lines drawn from your position, up to nearly 30 s stale the
   moment you look again. And on a phone specifically this is also the moment
   GPS itself gets going again: watchPosition, like every other timer, is
   suspended while a tab is backgrounded, so `here` may be exactly as old as
   the spots are. One refresh, on the way back in, catches both. */
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible' && showSpots) fetchSpots();
});

function spotVisible(ref){
  if(spotFilter === 'all') return true;
  return refProgram(ref) === spotFilter;         // one specific country
}
const visibleSpots = () => spots
  .filter(s => s.latitude && s.longitude)
  .filter(s => spotVisible(s.reference))
  .filter(s => ageMin(s) < 60);

function ageMin(s){ return (Date.now()/1000 - (s.spot_time||0)) / 60; }
function agoText(s){
  const m = Math.max(0, Math.round(ageMin(s)));
  return m < 1 ? t('spot.justnow') : t('spot.minago').replace('{n}', m);
}

/* Where am I? GPS if it is available, otherwise the locator from the settings.
   Without either of the two we draw no arc lines — there is no starting point. */
function myPos(){
  if(here) return [here.lon, here.lat];
  const ll = gridToLatLon(cfg.grid);
  return ll || null;
}

/* Great-circle arc between two points, as a series of intermediate points.
   Straight lines on a Mercator map are not real bearings; over 2000 km the
   difference is visible. Splits cleanly at the date line. */
function greatCircle(from, to, steps){
  const rad = Math.PI/180, deg = 180/Math.PI;
  const [lon1,lat1] = from.map(v=>v*rad), [lon2,lat2] = to.map(v=>v*rad);
  const d = 2*Math.asin(Math.sqrt(
    Math.sin((lat2-lat1)/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin((lon2-lon1)/2)**2));
  if(!isFinite(d) || d === 0) return [[from, to]];
  const n = steps || Math.max(16, Math.min(128, Math.round(d*deg)));
  const pts = [];
  for(let i=0;i<=n;i++){
    const f = i/n;
    const A = Math.sin((1-f)*d)/Math.sin(d), B = Math.sin(f*d)/Math.sin(d);
    const x = A*Math.cos(lat1)*Math.cos(lon1) + B*Math.cos(lat2)*Math.cos(lon2);
    const y = A*Math.cos(lat1)*Math.sin(lon1) + B*Math.cos(lat2)*Math.sin(lon2);
    const z = A*Math.sin(lat1) + B*Math.sin(lat2);
    pts.push([Math.atan2(y,x)*deg, Math.atan2(z, Math.sqrt(x*x+y*y))*deg]);
  }
  // Cut the line into pieces at the date line, otherwise it stretches right across the map.
  const parts = [[]];
  for(let i=0;i<pts.length;i++){
    if(i && Math.abs(pts[i][0] - pts[i-1][0]) > 180) parts.push([]);
    parts[parts.length-1].push(pts[i]);
  }
  return parts.filter(pp => pp.length > 1);
}

/* An agenda item has no coordinates in the Spotline file. For the country
   whose boundaries are loaded we know the centre of the actual reference
   polygon; for everywhere else we fall back to the same worldwide point file
   the map's own dots use for other countries (data/wwff-world.geojson,
   loaded as worldPoints in map.js). Only when a reference is in neither do we
   leave it off the map rather than making a position up. */
function refPosition(ref){
  if(!ref) return null;
  const key = String(ref).toUpperCase();
  if(zones){
    const f = zones.features.find(x => x.properties.ref === key);
    if(f){
      const b = bboxOf(f.geometry);
      return [(b[0]+b[2])/2, (b[1]+b[3])/2];
    }
  }
  if(typeof worldPoints !== 'undefined' && worldPoints){
    const wf = worldPoints.features.find(x => (x.properties.ref||'').toUpperCase() === key);
    if(wf && wf.geometry && wf.geometry.type === 'Point') return wf.geometry.coordinates;
  }
  return null;
}

/* The little icon: a green disc with an antenna on it, as a map image. After a
   style switch images are gone, so this gets called again. */
function addSpotIcon(){
  if(map.hasImage('diana-spot')) return;
  const S = 48, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  // White ring around the outside: that is the difference between "a green dot
  // among the other dots" and "this is an active spot". Inside it a bright green
  // instead of the dark ink green, which sank away on a light map.
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(S/2, S/2, S/2 - 1, 0, Math.PI*2); g.fill();
  g.fillStyle = '#16a34a';
  g.beginPath(); g.arc(S/2, S/2, S/2 - 4.5, 0, Math.PI*2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(S/2, S*0.72); g.lineTo(S/2, S*0.34); g.stroke();       // mast
  g.beginPath(); g.moveTo(S*0.34, S*0.44); g.lineTo(S*0.66, S*0.44); g.stroke(); // dipole
  g.lineWidth = 2.4;
  g.beginPath(); g.arc(S/2, S*0.34, S*0.16, Math.PI*1.15, Math.PI*1.85); g.stroke(); // radiation
  g.beginPath(); g.arc(S/2, S*0.34, S*0.26, Math.PI*1.2, Math.PI*1.8); g.stroke();
  map.addImage('diana-spot', {width:S, height:S, data:g.getImageData(0,0,S,S).data});
}

let pulsePhase = 0, pulseTimer = null;

function paintSpots(){
  // zones is the one thing here that genuinely has nothing to fall back to —
  // an agenda item's position comes from it, and there is no data to draw
  // without it either way. The style being "done loading" is a different
  // question entirely, and used to be asked here too; see the comment above
  // spotSources() for why that cost every position update that landed during
  // a busy style, which on a phone is most of them.
  if(!zones){ redrawOverlays(); return; }
  addSpotIcon();

  const mine = myPos();
  const live = visibleSpots();

  // ---- spots under way ----
  const spotFC = {type:'FeatureCollection', features: live.map(s => ({
    type:'Feature',
    properties:{ id:s.id, call:s.activator||'?', ref:s.reference||'',
                 khz:s.frequency_khz||'', mode:s.mode||'', stale: ageMin(s) > 30 },
    geometry:{type:'Point', coordinates:[s.longitude, s.latitude]}
  }))};

  // ---- announced activations, only the ones we can place ----
  const nowUTC = new Date().toISOString().slice(0,19).replace('T',' ');
  const agendaPlaced = [];
  agendaSkipped = 0;
  for(const a of agenda){
    if(!spotVisible(a.reference)) continue;
    if(a.utc_end && a.utc_end < nowUTC) continue;
    const pos = refPosition(a.reference);
    if(!pos){ agendaSkipped++; continue; }
    agendaPlaced.push({...a, _pos:pos});
  }
  const agFC = {type:'FeatureCollection', features: agendaPlaced.map(a => ({
    type:'Feature',
    properties:{ call:a.activator_call||'?', ref:a.reference||'',
                 band:a.band||'', when:(a.utc_start||'').slice(5,16) },
    geometry:{type:'Point', coordinates:a._pos}
  }))};

  // ---- arc lines from your own position ----
  const arcs = (kind, items) => ({type:'FeatureCollection', features: mine ? items.flatMap(it => {
    const to = kind === 'spot' ? [it.longitude, it.latitude] : it._pos;
    if(!to || (Math.abs(to[0]-mine[0]) < 1e-6 && Math.abs(to[1]-mine[1]) < 1e-6)) return [];
    return greatCircle(mine, to).map(line => ({
      type:'Feature', properties:{}, geometry:{type:'LineString', coordinates:line}
    }));
  }) : []});

  // The labels get a source of their own with the same data (the -txt ones).
  // Text needs the map's fonts, and a source whose fonts do not arrive (a
  // slow or broken connection) draws nothing at all, dots and icons
  // included. Apart, a missing font costs at most the label. Since 2.2.4.
  const sources = {
    'spots':      spotFC,
    'spots-txt':  spotFC,
    'agenda-pts': agFC,
    'agenda-txt': agFC,
    'spot-arcs':  arcs('spot', live),
    'agenda-arcs':arcs('agenda', agendaPlaced),
  };

  // Every source that already exists gets today's data right now, whatever the
  // style is busy doing. This used to wait behind the same "is the style done
  // loading" check that guards creating a brand new source below — reasonable
  // for a source you are about to add for the first time, wrong for one that
  // is already sitting there. fixApply() calls map.easeTo() to the new
  // position and THEN calls paintSpots(), on every single GPS tick — so the
  // style was, more often than not, still busy loading the screenful of tiles
  // that pan had just asked for. A setData() on a source that is already part
  // of the style needs none of that: it was already proven safe against a
  // style that reports itself not-loaded. Bailing out here anyway is exactly
  // how the arc lines came to be drawn from wherever you stood a fix or two
  // ago — the marker moved on with the very next easeTo, the lines waited for
  // a style that was already busy with something else, and by the time it
  // freed up, nothing asked again until the next spots refresh or a reload.
  let missing = false;
  for(const [id, data] of Object.entries(sources)){
    const src = map.getSource(id);
    if(src) src.setData(data);
    else missing = true;
  }

  // Everything is already on the map: the near-instant path every tick takes
  // once the first paintSpots() (or the one after a style switch) has run.
  if(!missing && map.getLayer('spot-arcs-line')){
    startPulse();
    applyVisibility();
    return;
  }

  // Something still needs to be created — the very first time, or again after
  // a style switch wiped every custom source and layer out from under us.
  // Adding a source or a layer is the one part of this that genuinely does
  // need the style to be done loading (see paintNoPoly/paintFixAcc for the
  // same wait, on the same grounds). pendingSpotSources always holds the
  // freshest data: if another position or spots update lands while this is
  // still waiting, it overwrites the snapshot in flight rather than starting
  // a second, parallel wait alongside this one.
  pendingSpotSources = sources;
  if(!spotsCreatePending) createSpotLayers();
}

let spotsCreatePending = false, pendingSpotSources = null;

function createSpotLayers(tries){
  if(styleSwitching || !map.isStyleLoaded()){
    spotsCreatePending = true;
    tries = tries || 0;
    if(tries > 100){ spotsCreatePending = false; return; }   // ~8 s, then we give up
    setTimeout(() => createSpotLayers(tries + 1), 80);
    return;
  }
  spotsCreatePending = false;
  const sources = pendingSpotSources;
  pendingSpotSources = null;
  if(!sources) return;   // nothing waiting after all — paintSpots() already caught up

  for(const [id, data] of Object.entries(sources)){
    if(!map.getSource(id)) map.addSource(id, {type:'geojson', data});
  }

  if(!map.getLayer('spot-arcs-line')){
    // Two kinds of line, deliberately different in weight. A planned activation
    // is an appointment you act on: dashes, solid enough to see. A live spot is
    // here now and gone again in a moment: dots, light, so that twenty at once
    // don't smear over the map underneath.
    map.addLayer({ id:'agenda-arcs-line', type:'line', source:'agenda-arcs',
      layout:{'line-cap':'butt'},
      paint:{'line-color':'#e8873a','line-width':2.4,'line-opacity':0.9,'line-dasharray':[2,1.5]}});
    // Round ends on a dash of almost nothing: that is how you draw a real dotted
    // line in MapLibre instead of short dashes.
    map.addLayer({ id:'spot-arcs-line', type:'line', source:'spot-arcs',
      layout:{'line-cap':'round'},
      paint:{'line-color':'#16a34a','line-width':2.2,'line-opacity':0.95,'line-dasharray':[0.1,1.9]}});

    map.addLayer({ id:'agenda-dot', type:'circle', source:'agenda-pts',
      paint:{'circle-radius':7,'circle-color':'#fff','circle-opacity':1,
             'circle-stroke-color':'#e8873a','circle-stroke-width':2.2}});

    // The blinking "radiation" underneath the little icon.
    map.addLayer({ id:'spots-pulse', type:'circle', source:'spots',
      filter:['!',['get','stale']],
      paint:{'circle-radius':12,'circle-color':'#22c55e','circle-opacity':0.5,'circle-blur':0.35}});

    map.addLayer({ id:'spots-icon', type:'symbol', source:'spots',
      layout:{'icon-image':'diana-spot','icon-allow-overlap':true,
              'icon-size':['interpolate',['linear'],['zoom'],4,0.42,10,0.66]},
      paint:{'icon-opacity':['case',['get','stale'],0.45,1]}});

    if(map.getStyle().glyphs){
      map.addLayer({ id:'agenda-label', type:'symbol', source:'agenda-txt',
        layout:{'text-field':['format',['get','call'],{'font-scale':1.2},
                              '\n',{}, ['get','when'],{'font-scale':0.85}],
                'text-font':['Noto Sans Regular'],'text-size':13,'text-line-height':1.15,
                'text-offset':[0,1.3],'text-anchor':'top','text-padding':4},
        paint:{'text-color':'#7c3510','text-halo-color':'#fff','text-halo-width':2.6,
               'text-halo-blur':0.2}});
      map.addLayer({ id:'spots-call', type:'symbol', source:'spots-txt',
        // Who is on there is the answer you are looking for; frequency and mode
        // are secondary. Hence one label in two sizes instead of three lines of
        // equally small grey.
        layout:{'text-field':['case',['==',['get','khz'],''],
                              ['format',['get','call'],{'font-scale':1.25}],
                              ['format',['get','call'],{'font-scale':1.25},
                                        '\n',{},
                                        ['concat',['to-string',['get','khz']],' ',['get','mode']],{'font-scale':0.85}]],
                'text-font':['Noto Sans Regular'],'text-size':13,'text-line-height':1.15,
                'text-offset':[0,1.5],'text-anchor':'top','text-allow-overlap':false,'text-padding':4},
        paint:{'text-color':'#0b3d1f','text-halo-color':'#fff','text-halo-width':2.6,
               'text-halo-blur':0.2}});
    }

    if(!paintSpots._bound){
      paintSpots._bound = true;
      map.on('click','spots-icon', e => openSpotFromMap(e.features[0].properties.id));
      map.on('mouseenter','spots-icon',()=>map.getCanvas().style.cursor='pointer');
      map.on('mouseleave','spots-icon',()=>map.getCanvas().style.cursor='');
    }
  }

  startPulse();
  applyVisibility();
}

/* Blinking: one timer, only while the layer is visible and the tab is open. */
function startPulse(){
  if(pulseTimer) return;
  pulseTimer = setInterval(() => {
    if(!showSpots || document.hidden || !map.getLayer('spots-pulse')) return;
    pulsePhase = (pulsePhase + 1) % 20;
    const f = pulsePhase / 20;
    map.setPaintProperty('spots-pulse','circle-radius', 10 + f*18);
    map.setPaintProperty('spots-pulse','circle-opacity', 0.55 * (1 - f));
  }, 90);
}

/* Bring everything into view: your own position plus every visible spot. */
function fitSpots(){
  const pts = visibleSpots().map(s => [s.longitude, s.latitude]);
  const mine = myPos(); if(mine) pts.push(mine);
  if(!pts.length){ showStatus('out', t('spots.none'), ''); return; }
  const b = pts.reduce((a,[x,y]) => [Math.min(a[0],x),Math.min(a[1],y),Math.max(a[2],x),Math.max(a[3],y)],
                       [180,90,-180,-90]);
  map.fitBounds([[b[0],b[1]],[b[2],b[3]]], {padding:60, maxZoom:11, duration:800});
}

/* ---------- direction, distance, locator ---------- */
/* bearing() lives in radiogeo.js. */
const COMPASS = ['N','NNO','NO','ONO','O','OZO','ZO','ZZO','Z','ZZW','ZW','WZW','W','WNW','NW','NNW'];
const compassName = d => COMPASS[Math.round(d/22.5)%16];

/* Six-character locator. One implementation for the whole app: maidenhead()
   in radiogeo.js, which the Info tab also uses for eight characters. */
function locator(lat, lon){ return maidenhead(lat, lon, 3); }
const fmtKm = m => m>=1000 ? `${(m/1000).toFixed(m<10000?1:0)} km` : `${Math.round(m)} m`;

/* QSO count for a spot's or an agenda entry's reference, or, when the WWFF
   directory has no activation on record for it, ATNO in the existing "bad"
   red instead. It sits on the callsign line, not after the reference: the
   reference line is one line with an ellipsis, and on a phone narrower than
   about 412 px the tag at its end was exactly what got cut off. A reference we have no figures for at all (not in the
   directory, or the worldwide file not loaded yet) stays silent rather than
   claiming a zero it cannot back up. See qsoCountAnywhere() in map-data.js
   for why this reads differently from the area panel's own QSO figure. */
function qsoTag(ref){
  const n = typeof qsoCountAnywhere === 'function' ? qsoCountAnywhere(ref) : null;
  if(n == null) return '';
  if(n === 0) return `<span class="atno">${t('spots.atno')}</span>`;
  return `<span class="qso">${n.toLocaleString(locale())} ${t('zone.qso')}</span>`;
}

/* ---------- list ---------- */
function renderSpots(){
  const list=$('spotList'), meta=$('spotMeta');
  if(typeof ensureWorldActivity === 'function') ensureWorldActivity();
  if(spotTab==='agenda') return renderAgenda(list, meta);
  if(spotsError){
    list.innerHTML = `<p class="hint" style="color:#b45309">${escH(spotsError)}</p>`;
    meta.textContent = spotsAt ? `${t('spots.updated')} ${spotsAt.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'})}` : '';
    return;
  }
  /* Newest first, always. This used to sort by distance as soon as a GPS fix
     was in — and worse, the age then disappeared from the row to make room for
     the bearing, so in the field you could not see whether a spot was one
     minute or fifty minutes old. On a list that refreshes every 30 s and only
     holds the last hour, when someone was heard is the thing you are reading
     it for; how far away they are is the second question, and it now sits on
     the line below instead of pushing the first one out. */
  const rows = visibleSpots().sort((a,b)=>(b.spot_time||0)-(a.spot_time||0));
  list.innerHTML = rows.length ? rows.map(s=>{
    const age = `<b>${Math.max(0,Math.round(ageMin(s)))}′</b>`;
    const d = here ? `${age}${Math.round(bearing(here.lat,here.lon,s.latitude,s.longitude))}° · ${fmtKm(dist(s))}`
                   : `${age}${escH(s.mode||'')}`;
    return `<div class="spot${ageMin(s)>30?' stale':''}" data-id="${escH(s.id)}">
      <span class="sig">((·))</span>
      <span class="who"><div class="c">${escH(s.activator||'?')}${qsoTag(s.reference)}</div>
        <div class="f">${escH(s.frequency_khz||'?')} kHz · ${escH(s.mode||'?')} · ${escH(s.reference||'')}</div></span>
      <span class="d">${d}</span></div>`;
  }).join('') : `<p class="hint">${t('spots.none')}</p>`;
  meta.textContent = spotsAt
    ? `${rows.length} spots · ${t('spots.updated')} ${spotsAt.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'})}`
    : t('spots.loading');
}
function dist(s){ return here ? haversine(here.lat,here.lon,s.latitude,s.longitude) : Infinity; }

/* Announced activations. Spotline supplies utc_start/utc_end as text; we show
   what is running and what is still to come, with "on air now" marked separately. */
function renderAgenda(list, meta){
  if(spotsError){
    list.innerHTML = `<p class="hint" style="color:#b45309">${escH(spotsError)}</p>`;
    meta.textContent=''; return;
  }
  const rows = agenda
    .filter(a => spotVisible(a.reference))
    .sort((a,b)=>String(a.utc_start).localeCompare(String(b.utc_start)));
  const nowUTC = new Date().toISOString().slice(0,19).replace('T',' ');
  list.innerHTML = rows.length ? rows.map(a=>{
    const running = a.utc_start <= nowUTC && nowUTC <= a.utc_end;
    const ag = a.id != null && a.id !== '' ? ` data-ag="${escH(a.id)}"` : '';
    return `<div class="spot${running?'':' stale'}"${ag}>
      <span class="sig" style="${running?'':'background:var(--paper);color:var(--ink-3)'}">${running?'●':'○'}</span>
      <span class="who"><div class="c">${escH(a.activator_call||'?')}${qsoTag(a.reference)}</div>
        <div class="f">${escH(a.reference||'')} · ${escH(a.band||'?')} · ${escH(a.mode||'?')}</div></span>
      <span class="d"><b>${running?t('spots.now'):escH(String(a.utc_start||'').slice(5,10))}</b>${
        running ? t('spots.until')+' '+escH(String(a.utc_end||'').slice(11,16)) : escH(String(a.utc_start||'').slice(11,16))+' UTC'}</span>
    </div>`;
  }).join('') : `<p class="hint">${t('spots.noagenda')}</p>`;
  meta.textContent = (spotsAt
    ? `${rows.length} ${t('spots.announced')} · ${t('spots.updated')} ${spotsAt.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'})}`
    : '')
    + (agendaSkipped ? ` · ${agendaSkipped} ${t('spots.unplaced')}` : '');
}


/* A tap on a row opens the detail sheet. Live spots and agenda entries come
   from two different Spotline files, each with its own numbering, so each has
   its own attribute and its own opener. Agenda rows used to have neither: the
   row looked the same as a live spot, and a tap on it did nothing at all. */
$('spotList').addEventListener('click', e=>{
  const row=e.target.closest('.spot[data-id]'); if(row) return openFromList(openSpot, Number(row.dataset.id));
  const ag=e.target.closest('.spot[data-ag]'); if(ag) openFromList(openAgenda, ag.dataset.ag);
});

/* From the list to the map and back. The detail sheet belongs to the map, and
   the Spots screen lies over the whole map, so a tap on a row used to open the
   sheet (and move the map) behind the list, where nobody could see it: you had
   to know to go to Map yourself, find the spot there, and find your way back.
   Now a tap on a row goes to the map, zoomed in on the spot, with its sheet
   open; closing the sheet (the x, swiping it down, Escape) brings you back to
   the list you came from, same tab, same scroll position, and puts the map back
   where it was. Going anywhere else from the bottom bar in the meantime also
   puts the map back, so Map never shows a spot's location nobody asked for;
   the Map button itself centres the map on you instead (centerOnMe, geo.js). */
let listReturn = null;
function openFromList(open, id){
  const view = $('viewSpots');
  const back = {
    scroll: view ? view.scrollTop : 0,
    cam: {center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(),
          padding: map.getPadding()},
  };
  back.tab = spotTab;
  listReturn = null;
  document.querySelector('#nav button[data-view="map"]').click();   // map on, anything open closed
  listReturn = back;
  open(id);
  // The phone's back button returns to the list (nav.js), also after the
  // sheet itself was closed and you stayed on the map.
  pushBack(returnToList);
}

/* Two ways out of a spot opened from the list (since 1.27.0, after a user
   asked to keep the map):
   - the x, swiping the sheet down, Escape: only the sheet closes, you stay on
     the zoomed-in map around the spot (listReturn stays, marked `stayed`);
   - "<- Back to Spots/Agenda" in the sheet, or the phone's back button, even
     with the sheet already closed: back to the list, same tab and scroll
     position, the map back where it was. */
/* The way back to the list, shown only when there is one (openFromList);
   named after the tab you came from. Also redrawn on a language switch. */
function labelSpBack(){
  const btn = $('spBack'); if(!btn) return;
  btn.hidden = !listReturn;
  if(listReturn) btn.textContent = t('spot.backto')
    .replace('{list}', listReturn.tab === 'agenda' ? t('spots.tabagenda') : t('nav.spots'));
}
function closeSpotSheet(){
  $('spotSheet').classList.remove('open');
  document.body.classList.remove('sheet-open');
  document.body.classList.remove('spot-view');
  if(listReturn) listReturn.stayed = true;
}
function returnToList(){
  const back = listReturn; if(!back) return;
  listReturn = null;
  dropBack();
  closeSpotSheet();
  map.stop(); map.jumpTo(back.cam);
  document.querySelector('#nav button[data-view="viewSpots"]').click();
  requestAnimationFrame(() => { $('viewSpots').scrollTop = back.scroll; });
}
/* A spot icon tapped on the map. After closing a spot from the list to look
   around, that is a spot from the map, not from the list: the list visit ends
   here (the map stays where you are), and this sheet has no way back to it. */
function openSpotFromMap(id){
  if(listReturn && listReturn.stayed) dropListReturn();
  openSpot(id);
}
/* A GPS position that comes in while such a spot's sheet is showing: geo.js
   would move the map to it, away from the spot. Instead it becomes where the
   map goes back to on returning to the list. True when it was taken care of
   here (the map is not to move). */
function deferFixMove(lon, lat, keepZoom){
  if(!listReturn) return false;
  listReturn.cam.center = [lon, lat];
  if(!keepZoom) listReturn.cam.zoom = Math.max(listReturn.cam.zoom, 12);
  // With the sheet closed you are using the map yourself: a position you
  // asked for (the locate button) moves it, as anywhere else.
  return !listReturn.stayed;
}
/* Leave a spot that was opened from the list through the bottom bar: no way
   back to the list any more, the sheet closes. With the sheet still open the
   map goes back to where it was (Map never shows a spot nobody asked to keep);
   after you closed the sheet to stay on the map, the map stays. toMe: it was
   your tap on Map, which puts the map on you right after (centerOnMe), so the
   camera from before is simply let go. Only when Diana knows no position at
   all (no GPS, no locator) does it go back as before, rather than leaving you
   at a spot with nothing to centre on. */
function dropListReturn(toMe){
  const back = listReturn; if(!back) return;
  listReturn = null;
  dropBack();
  closeSpotSheet();
  if(!back.stayed && !(toMe && myPos())){ map.stop(); map.jumpTo(back.cam); }
}
$('spotTab').addEventListener('click', e=>{
  const b=e.target.closest('.seg[data-tab]'); if(!b) return;
  spotTab=b.dataset.tab;
  [...$('spotTab').children].forEach(c=>c.classList.toggle('on',c===b));
  $('agNewOpen').hidden = spotTab !== 'agenda';
  renderSpots();
});
/* Settings ↔ the quick filter above the Spots list share the same value
   ('all' | 'onff' | a programme code) — whatever you pick here is also the
   default for next time, and the other way round. */
function setSpotFilter(value){
  const was = homeCountry();
  spotFilter = value;
  remember('spotFilter2', spotFilter);
  // Worldwide is not a country, so it does not overwrite which country is yours.
  if(value !== 'all') chooseHomeCountry(value);
  syncSpotFilterUI();
  paintSpots(); renderSpots();
  // The dots of other countries answer to this same choice now, instead of to
  // a second country list in Settings that nobody could keep in step with it.
  if(typeof worldLoaded !== 'undefined' && worldLoaded) paintWorld();
  // And picking another country is picking another country, full stop: the
  // boundaries follow. Otherwise the map would be showing one country while
  // the list underneath it shows a different one.
  if(value !== 'all' && value !== was && typeof switchCountry === 'function'){
    return switchCountry(value);
  }
}

/* Which country is yours, for the boundaries and the worldwide dots. Picking
   one here changes only that — which polygons are on the map, and which other
   countries' points are drawn instead — and nothing about the spots filter.
   The two used to move together: choosing a country in Settings also dragged
   the spots filter along with it, unless it was already on Worldwide. That
   read as a bug the moment there was a reason to load a country's boundaries
   without also wanting your spots narrowed to it — picking Germany's
   polygons to have a look should not silently hide every other country's
   spots you were otherwise watching. So this is now the one and only thing
   this does: load the boundaries, if we have any. If we have none, nothing is
   loaded and its references stay what they already were: points from the
   worldwide list. The spots filter is untouched either way — see
   setSpotFilter() for that, which is its own, separate choice. */
function setHomeCountry(prog){
  if(!prog) return;
  const was = homeCountry();
  chooseHomeCountry(prog);
  syncSpotFilterUI();
  if(prog !== was && typeof switchCountry === 'function') return switchCountry(prog);
  syncCountryUI();
}
/* Which country the first button in the filter stands for.
 *
 * Deliberately NOT the same thing as "which filter is on". Tapping Worldwide
 * says you want to see everything for a moment; it does not say you have
 * stopped caring about the Netherlands. The first version got that wrong: on
 * Worldwide the button fell straight back to the country of your callsign, so
 * a Belgian who had picked the Netherlands and glanced at Worldwide found
 * Belgium waiting when he came back. The country you chose is therefore
 * remembered on its own, and only then does the callsign get a say. */
function homeProgram(){
  if(spotFilter !== 'all') return spotFilter;
  return homeCountry();   // the setting, with the callsign behind it
}

function syncSpotFilterUI(){
  const prog = homeProgram();
  for(const bar of ['spotFilter','setSpotFilter']){
    const el = $(bar); if(!el) continue;
    const home = el.querySelector('[data-home]');
    if(home){ home.dataset.filter = prog; home.textContent = prog; }
    [...el.children].forEach(c=>c.classList.toggle('on', c.dataset.filter===spotFilter));
  }
  // The picker holds your country, not the filter: on Worldwide it keeps
  // showing which country you would go back to, because that is still true.
  const sel = $('setSpotCountry');
  if(sel && sel.options.length) sel.value = homeCountry();
}
function populateSpotCountries(){
  const sel = $('setSpotCountry'); if(!sel) return;
  // Countries we have boundaries for first, under a heading of their own: for
  // those this choice does more than filter a list, it puts a map on screen.
  const have = new Set((countries || []).map(c => c.program));
  const opt = p => `<option value="${escH(p.program)}">${escH(p.country)} — ${escH(p.program)}</option>`;
  const mine = wwffPrograms.filter(p => have.has(p.program));
  const rest = wwffPrograms.filter(p => !have.has(p.program));
  sel.innerHTML =
      (mine.length ? `<optgroup label="${t('set.countryhas')}">${mine.map(opt).join('')}</optgroup>` : '')
    + (rest.length ? `<optgroup label="${t('set.countrypointsonly')}">${rest.map(opt).join('')}</optgroup>` : '');
  sel.value = homeCountry();
  syncSpotFilterUI();
}
$('spotFilter').addEventListener('click', e=>{
  const b=e.target.closest('.seg'); if(!b) return;
  setSpotFilter(b.dataset.filter);
});
$('setSpotFilter').addEventListener('click', e=>{
  const b=e.target.closest('.seg'); if(!b) return;
  setSpotFilter(b.dataset.filter);
});
$('setSpotCountry').addEventListener('change', e=>{
  setHomeCountry(e.target.value);
});
/* The callsign decides the country until you pick one yourself, so changing it
   has to redraw the button — and, if you have never picked one, actually move
   the map to that country. */
['setCall','setCallP'].forEach(id => $(id).addEventListener('input', () => {
  syncSpotFilterUI();
  if(!recall('homeprog') && !progOverride){
    const mine = homeCountry();
    const sel = $('setSpotCountry');
    if(sel && sel.options.length) sel.value = mine;
    if(!loadedPrograms.includes(mine) && countryEntry(mine)) switchCountry(mine);
  }
}));

/* ---------- spot detail ---------- */
function openSpot(id){
  const s = spots.find(x=>Number(x.id)===Number(id)); if(!s) return;
  closeSheet();
  $('spCall').textContent = s.activator || '?';
  $('spAgo').textContent  = agoText(s) + (s.spotter ? ` door ${s.spotter}` : '');
  $('spRef').textContent  = s.reference || '';
  const facts = [
    [t('spot.freqmode'), `${escH(s.frequency_khz||'?')} kHz · ${escH(s.mode||'?')}`],
    [t('spot.area'), escH(s.reference_name || s.reference || '-')],
    [t('spot.locthere'), locator(s.latitude,s.longitude)],
  ];
  if(here) facts.push([t('spot.locyou'), locator(here.lat,here.lon)]);
  if(s.remarks) facts.push([t('spot.remark'), escH(s.remarks), true]);
  $('spFacts').innerHTML = facts.map(([k,v,wide])=>
    `<div class="fact${wide?' wide':''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
  showSpotSheet(s.reference, [s.longitude, s.latitude]);
}

/* An announced activation, in the same sheet as a live spot. Spotline's
   agenda file has no coordinates and no area name, so both come from our own
   data, the way the agenda pins on the map get theirs (refPosition()). Every
   field in it was typed in by whoever announced it, so all of it is escaped. */
function openAgenda(id){
  const a = agenda.find(x => String(x.id) === String(id)); if(!a) return;
  closeSheet();
  const start = String(a.utc_start || ''), end = String(a.utc_end || '');
  const nowUTC = new Date().toISOString().slice(0,19).replace('T',' ');
  const running = start && end && start <= nowUTC && nowUTC <= end;
  $('spCall').textContent = a.activator_call || '?';
  $('spAgo').textContent = running
    ? `${t('spots.now')} · ${t('spots.until')} ${end.slice(11,16)} UTC`
    : !start ? ''
    : !end ? `${start.slice(5,16)} UTC`
    : (start.slice(0,10) === end.slice(0,10)
        ? `${start.slice(5,10)} ${start.slice(11,16)}-${end.slice(11,16)} UTC`
        : `${start.slice(5,16)} - ${end.slice(5,16)} UTC`);
  $('spRef').textContent = a.reference || '';
  const pos = refPosition(a.reference);
  const facts = [
    [t('spot.bandmode'), `${escH(a.band||'?')} · ${escH(a.mode||'?')}`],
    [t('spot.area'), escH(refName(a.reference) || a.reference || '-')],
  ];
  if(pos) facts.push([t('spot.locthere'), locator(pos[1],pos[0])]);
  if(here) facts.push([t('spot.locyou'), locator(here.lat,here.lon)]);
  if(a.remarks) facts.push([t('spot.remark'), escH(a.remarks), true]);
  $('spFacts').innerHTML = facts.map(([k,v,wide])=>
    `<div class="fact${wide?' wide':''}"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
  showSpotSheet(a.reference, pos);
}

/* What both openers share: the bearing line, the website link, and opening
   the sheet. `pos` is [lon, lat], or null for an agenda entry we cannot place. */
let sheetRef = null;
function showSpotSheet(ref, pos){
  sheetRef = String(ref || '').toUpperCase();
  labelSpBack();
  if(listReturn){ listReturn.stayed = false; document.body.classList.add('spot-view'); }
  addQsoFact(sheetRef);
  addSiteFact(sheetRef);
  if(here && pos){
    const br = bearing(here.lat,here.lon,pos[1],pos[0]);
    const d = haversine(here.lat,here.lon,pos[1],pos[0]);
    $('spBearing').innerHTML =
      `<span class="compass"><span class="n">N</span><span class="needle" style="transform:translate(-50%,-100%) rotate(${br.toFixed(0)}deg)"></span></span>
       <span><div class="bg">${Math.round(br)}° · ${fmtKm(d)}</div>
       <div class="bs">${compassName(br)} · ${t('spot.fromyou')}</div></span>`;
  } else if(!here){
    $('spBearing').innerHTML = `<span class="bs">${t('spot.nofix')}</span>`;
  } else {
    $('spBearing').innerHTML = '';
  }
  $('spotSheet').scrollTop = 0;            // a new spot starts at the top
  $('spotSheet').classList.add('open');
  document.body.classList.add('sheet-open');
  fitSpotSheet();
  // Centred in the part of the map the sheet leaves free, not behind the sheet.
  // From the list at a fixed zoom that shows the area around the spot (the map
  // was showing something else entirely); from the map itself, not further out
  // than it already was.
  if(pos){
    if(listReturn){
      // From the list: the spot in the strip of map between the top bar (with
      // the area count under it) and the sheet, whatever the phone's size.
      // As padding rather than an offset, so that padding an earlier panel
      // left on the map (it persists in MapLibre) cannot push the spot away;
      // the camera from before, padding included, comes back on closing.
      // Measured from the sheet's height, not its current position: it is
      // still sliding up at this moment.
      const mc = map.getContainer().getBoundingClientRect();
      const navH = $('nav') ? $('nav').offsetHeight : 62;
      const sheetTop = mc.bottom - navH - $('spotSheet').offsetHeight;
      const chrome = $('counts') ? $('counts').getBoundingClientRect().bottom - mc.top + 8 : 110;
      const bottom = Math.max(0, mc.bottom - sheetTop);
      const top = Math.max(0, Math.min(chrome, mc.height - bottom - 40));
      map.easeTo({center:pos, zoom:11, padding:{top, bottom, left:0, right:0}});
    } else {
      const free = Math.max(0, $('spotSheet').offsetHeight);
      map.easeTo({center:pos, zoom:Math.max(map.getZoom(), 9), offset:[0, -free/2]});
    }
  }
  // The link file for this programme may not be here yet: the sheet does not
  // wait for it, the line is added the moment it lands (if the sheet is still
  // showing the same reference by then).
  const loading = ensureSites(refProgram(sheetRef));
  if(loading) loading.then(() => {
    if(sheetRef === String(ref || '').toUpperCase() && $('spotSheet').classList.contains('open')){
      addSiteFact(sheetRef); fitSpotSheet();
    }
  });
}
function fitSpotSheet(){
  requestAnimationFrame(()=>document.body.style.setProperty('--sheet-h',$('spotSheet').offsetHeight+'px'));
}

/* The area's QSO count, or ATNO when it has never been activated: the same
   figure the list shows next to the call (qsoTag() above), right after the
   area's name. Nothing when there are no figures for it. The worldwide counts
   may still be on their way when the sheet opens; then the line joins it once
   they land, if the sheet still shows the same reference. */
function addQsoFact(ref){
  const put = () => {
    const box = $('spFacts');
    if(!box || sheetRef !== ref || box.querySelector('.fact.qso')) return true;
    const n = typeof qsoCountAnywhere === 'function' ? qsoCountAnywhere(ref) : null;
    if(n == null) return false;
    const v = n === 0 ? `<span class="atno">${t('spots.atno')}</span>` : n.toLocaleString(locale());
    const html = `<div class="fact qso"><div class="k">${t('zone.qso')}</div><div class="v">${v}</div></div>`;
    const area = box.children[1];
    if(area) area.insertAdjacentHTML('afterend', html); else box.insertAdjacentHTML('beforeend', html);
    return true;
  };
  if(put()) return;
  const loading = typeof ensureWorldActivity === 'function' ? ensureWorldActivity() : null;
  if(loading) loading.then(() => { if($('spotSheet').classList.contains('open') && put()) fitSpotSheet(); });
}

/* "More info" on the spot sheet: see siteFactHtml() in map-data.js. */
function addSiteFact(ref){
  const box = $('spFacts');
  if(!box || box.querySelector('.fact.site')) return;
  const html = siteFactHtml(ref);
  if(html) box.insertAdjacentHTML('beforeend', html);
}

/* The name of a reference from our own data: the loaded country's boundaries
   and points first, then the worldwide layer. */
function refName(ref){
  const key = String(ref || '').toUpperCase(); if(!key) return '';
  const pick = fc => fc && fc.features && fc.features.find(f => (f.properties.ref||'').toUpperCase() === key);
  const f = pick(zones) || pick(noPoly) || (typeof worldPoints !== 'undefined' && pick(worldPoints));
  return (f && f.properties.name) || '';
}
// x, swiping down, Escape: only the sheet closes (see closeSpotSheet above).
$('closeSpot').onclick = closeSpotSheet;
$('spBack').onclick = returnToList;

