import { effectivePaint } from './political-map.js';
import { h, modal, field, select, checkbox, run, toast } from './dom.js';
import { api } from './api.js';
import { tagsEditor } from './tags-editor.js';

export const factionColor = id => id === 'un' ? '#377dab' : 'hsl(' + Number(id) * 137.5 % 360 + ' 55% 36%)';
const button = (label, click) => h('button', { type: 'button', class: 'btn small', onclick: click }, label);
const empty = () => ({ declarations: [], wars: [], recognitions: {} });
const recognized = list => list.includes('Whole World (UN)') || list.length >= 5 ? 'Recognized' : list.length ? 'Partial recognition' : 'Unrecognized';
const recognitionRecord = record => typeof record === 'string' ? { name: record, date: null } : record;
const activeOn = (record, date) => (!record.date || record.date <= date) && (!record.endDate || record.endDate > date);
const flags = { Israel:'🇮🇱', Egypt:'🇪🇬', Jordan:'🇯🇴', Syria:'🇸🇾', Iraq:'🇮🇶', Palestine:'🇵🇸' };

export function createScenarioControls({ sc, ctx, page, panel, frame, stage, painter, inspector, prefs, savePrefs, refresh, viewer }) {
  const name = id => sc.countries.find(c => c.id === id)?.name || 'Unknown';
  const choices = () => sc.countries.map(c => ({value:c.id,label:c.name}));
  const key = 'ch-map:' + sc.slug + ':' + (ctx.user?.id || 'manager');
  const notes = () => JSON.parse(localStorage.getItem(key + ':notes') || '{}');
  const current = () => sc.mapSession || empty();
  const viewedDate = () => ctx.stamp()?.stamp.slice(0, 10) || sc.session?.date?.slice(0, 10);
  const activeWars = () => current().wars.filter(w => activeOn(w, viewedDate()));
  const recognitions = id => (current().recognitions[id] || []).map(recognitionRecord);
  const activeRecognitions = id => recognitions(id).filter(r => activeOn(r, viewedDate()));
  let audio, timer, sequenceTimer, scene;
  const banner = h('div', { class:'crisis-banner', role:'status' });
  frame.append(banner);
  function present(title, caption, emblems, kind) {
    clearTimeout(sequenceTimer); scene?.remove();
    const close = () => { clearTimeout(sequenceTimer); scene?.remove(); scene = null; };
    scene = h('section',{class:'crisis-sequence '+kind,role:'dialog','aria-label':title},
      h('div',{class:'sequence-emblems','aria-hidden':'true'},emblems.map(emblem=>h('span',null,emblem))),
      h('h2',null,title),h('p',null,caption),button(kind==='opening'?'Continue':'Close',close));
    frame.append(scene);scene.querySelector('button').focus();
    if(kind!=='opening') sequenceTimer=setTimeout(close,4000);
  }
  function announce(message) {
    toast(message);
    if (prefs.sound && audio) {
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.connect(gain); gain.connect(audio.destination);
      gain.gain.setValueAtTime(.09,audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.5);
      oscillator.start(); oscillator.stop(audio.currentTime+.5);
    }
    if (prefs.animations !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      banner.animate([{opacity:0,translate:'0 -8px'},{opacity:1,translate:'0 0'}],{duration:450});
    }
    banner.textContent = message;
    clearTimeout(timer); timer = setTimeout(drawBanner,4800);
  }
  function drawBanner() {
    banner.textContent = activeWars().map(w => name(w.a)+' ⚔ '+name(w.b)).join(' · ');
  }
  function draw() {
    drawBanner();
    const base = sc.mapLayers.find(l => l.year === ctx.stamp()?.year && l.type === 'Base');
    if (!base) return;
    const cities = sc.mapGazetteer?.[base.fileName] || [];
    const ns = 'http://www.w3.org/2000/svg';
    const defsHost = document.createElementNS(ns,'svg');
    defsHost.setAttribute('width','0'); defsHost.setAttribute('height','0');
    const pattern = document.createElementNS(ns,'pattern');
    pattern.id = 'crisis-independence';
    pattern.setAttribute('patternUnits','userSpaceOnUse');
    pattern.setAttribute('width','55'); pattern.setAttribute('height','55');
    const stripe = document.createElementNS(ns,'path');
    stripe.setAttribute('d','M-14 14L14 -14 M0 55L55 0 M41 69L69 41');
    stripe.setAttribute('stroke','#f9c560'); stripe.setAttribute('stroke-width','7');
    pattern.append(stripe); defsHost.append(pattern); stage.append(defsHost);
    const countries = new Map();
    const labels = h('div',{class:'crisis-labels'});
    const label = (text,x,y,cls) => {
      const el = h('span',{class:cls,style:{left:x+'%',top:y+'%'}},text);
      labels.append(el);
    };
    for (const c of cities) {
      if (c.major ? prefs.cityLabels !== false : prefs.minorLabels) label('• '+c.name,c.x,c.y,'city-label');
    }
    for (const shape of painter.shapes) {
      if (shape.id) countries.set(shape.id, [shape.x, shape.y]);
    }
    const war = new Set(activeWars().flatMap(w => [w.a,w.b]));
    const independent = new Set(current().declarations.filter(d => activeOn(d, viewedDate())).map(d => d.country));
    for (const path of stage.querySelectorAll('[data-polity],[data-region-country],[data-owner]')) {
      const id = Number(path.dataset.owner || path.dataset.polity || path.dataset.regionCountry);
      path.classList.toggle('at-war',war.has(id)); path.classList.toggle('declared',independent.has(id));
    }
    const leaders=document.createElementNS(ns,'svg');
    leaders.setAttribute('viewBox','0 0 100 100'); leaders.setAttribute('preserveAspectRatio','none');
    leaders.classList.add('callout-leaders');labels.append(leaders);
    const occupied=[];
    for (const [id,[x,y]] of [...countries].sort((a,b)=>a[1][1]-b[1][1])) {
      const left=x<50, tx=Math.max(2,Math.min(77,x+(left?-15:6)));
      let ty=Math.max(3,y-3);
      for(const previous of occupied) if(Math.abs(previous.x-tx)<20 && Math.abs(previous.y-ty)<3)ty=previous.y+3;
      occupied.push({x:tx,y:ty});
      if(prefs.CountryNames && prefs.arrows!==false){
        const line=document.createElementNS(ns,'line');
        for(const [k,v] of Object.entries({x1:x,y1:y,x2:tx,y2:ty}))line.setAttribute(k,v);
        leaders.append(line);
      }
      if (prefs.CountryNames && prefs.arrows !== false) label('↙ '+(flags[name(id)] || '')+' '+name(id)+' · '+recognized(activeRecognitions(id).map(r => r.name)),tx,ty,'country-callout');
      if (war.has(id)) label('✈   ✹   ▣',x,y,'theater-symbol');
    }
    if (!cities.length && prefs.cityLabels !== false) {
      for (const m of sc.markers.filter(m => m.icon === 'City' && m.stamp <= ctx.stamp().stamp && ctx.stamp().stamp <= (m.endStamp || m.stamp))) label('• '+m.title,m.x,m.y,'city-label');
    }
    stage.classList.toggle('map-motion',prefs.animations !== false);
    stage.append(labels);
  }
  async function persist(session,extra={}) {
    const result = await api.saveMapSession(sc.slug,{version:sc.mapSession.version,session,...extra});
    Object.assign(sc,result); refresh();
  }
  const opponentOf = (war, id) => war.a === id ? war.b : war.a;
  const warsFor = id => current().wars.filter(w => w.a === id || w.b === id);
  const countryOptions = id => sc.countries.filter(c => c.id !== id).sort((a,b) => a.name.localeCompare(b.name))
    .map(c => ({ id: c.id, name: c.name }));
  const actorNames = () => [...new Set(['Whole World (UN)', 'Turkey', 'United States', 'Soviet Union (USSR)', 'China', 'United Kingdom', 'France', 'Germany (FRG)', 'East Germany (GDR)', 'Italy', 'Austria', 'Hungary', 'Romania', 'Bulgaria', 'Greece', 'Albania', 'Switzerland', 'Spain', 'Portugal', 'Netherlands', 'Belgium', 'Poland', 'Czechoslovakia', 'Sweden', 'Norway', 'Finland', 'Denmark', 'Ireland', 'Luxembourg', 'Iceland', 'Malta', 'Cyprus', ...sc.countries.map(c => c.name)])].sort();

  // All country diplomacy actions use the same dated confirmation form and save atomically.
  function confirmAction(id, { title, question, targetLabel, picker, apply, animation }) {
    modal(title, close => {
      const date = h('input', { type: 'date', value: viewedDate(), required: true });
      const targets = picker ? tagsEditor(picker) : null;
      const targetInput = targets?.el.querySelector('.tags-input');
      if (targetInput) targetInput.id = 'dip-' + Math.random().toString(36).slice(2);
      const submit = h('button', { type: 'submit', class: 'btn primary' }, 'Confirm');
      const form = h('form', { class: 'form-stack', onsubmit: e => {
        e.preventDefault();
        if (submit.disabled) return;
        run(submit, async () => {
          const selected = targets?.read() || [];
          if (targets && !selected.length) { targets.focus(); throw Error('Choose at least one ' + picker.noun.toLowerCase() + '.'); }
          const session = structuredClone(current());
          const message = apply(session, date.value, selected);
          await persist(session);
          close(true);
          announce(message);
          if (animation && prefs.animations !== false) {
            const emblem = countryId => flags[name(countryId)] || name(countryId);
            const emblems = animation === 'clash' ? [emblem(id), '⚔', ...selected.map(c => emblem(c.id))] : [emblem(id)];
            present(title, message, emblems, animation);
          }
        });
      } }, h('p', null, question), field('Date', date),
        targets ? h('div', { class: 'field' }, h('label', { for: targetInput.id }, targetLabel), targets.el) : null,
        h('div', { class: 'form-actions' }, button('Cancel', () => close(false)), submit));
      return form;
    });
  }
  function diplomacy(id) {
    const country = name(id), declaration = current().declarations.find(d => d.country === id);
    const wars = warsFor(id), openWars = wars.filter(w => !w.endDate);
    const records = recognitions(id), openRecognitions = records.filter(r => !r.endDate);
    const options = countryOptions(id);
    const action = (title, question, settings, disabled = false) => h('button', { type: 'button', class: 'btn diplomacy-action', disabled,
      onclick: () => confirmAction(id, { title, question, ...settings }) }, h('span', null, title), h('span', { 'aria-hidden': 'true', class: 'diplomacy-action-arrow' }, disabled ? '' : '›'));
    const listMessage = (date, verb, selected) => `${date} · ${country} ${verb} ${selected.map(c => c.name).join(', ')}`;
    const countryPicker = { options, placeholder: 'Search countries…', more: 'Add another country…', noun: 'Country', max: options.length };
    const menu = h('div', { class: 'diplomacy-actions' },
      action(declaration ? 'Declared Independent' : 'Declare Independency', `Declare ${country} independent?`, {
        animation: 'fracture', apply: (s, date) => {
          s.declarations.push({ country: id, date });
          return `${date} · ${country} declared independence`;
        }
      }, !!declaration),
      action('Recognize', `Record international recognition of ${country}.`, {
        targetLabel: 'Recognizing country or organization', picker: { known: actorNames().filter(n => n !== country), placeholder: 'Type a country or organization…', noun: 'Recognizing country or organization', max: 300 },
        apply: (s, date, selected) => {
          s.recognitions[id] = [...(s.recognitions[id] || []), ...selected.map(r => ({ name: r.name, date }))];
          return listMessage(date, 'recognized by', selected);
        }
      }),
      action('Declare War', `Declare war on behalf of ${country}.`, {
        animation: 'clash', targetLabel: 'Opponents', picker: countryPicker,
        apply: (s, date, selected) => {
          s.wars.push(...selected.map(c => ({ a: id, b: c.id, date })));
          return listMessage(date, 'declared war on', selected);
        }
      }, !options.length),
      action('Sign Peace', `End wars involving ${country}.`, {
        targetLabel: 'Opponents', picker: { ...countryPicker, options: options.filter(c => openWars.some(w => opponentOf(w, id) === c.id)) },
        apply: (s, date, selected) => {
          const ids = new Set(selected.map(c => c.id));
          s.wars = s.wars.map(w => !w.endDate && (w.a === id || w.b === id) && ids.has(opponentOf(w,id)) ? { ...w, endDate: date } : w);
          return listMessage(date, 'signed peace with', selected);
        }
      }, !openWars.length),
      action('Withdraw Recognition', `Record withdrawal of recognition of ${country}.`, {
        targetLabel: 'Recognizing country or organization', picker: { options: openRecognitions.map(r => ({ id: r.name, name: r.name })), placeholder: 'Search recognizing countries…', noun: 'Recognizing country', max: 300 },
        apply: (s, date, selected) => {
          const names = new Set(selected.map(c => c.name));
          s.recognitions[id] = (s.recognitions[id] || []).map(recognitionRecord).map(r => !r.endDate && names.has(r.name) ? { ...r, endDate: date } : r);
          return listMessage(date, 'lost recognition from', selected);
        }
      }, !openRecognitions.length));
    const dated = r => [r.date || 'Date unrecorded', r.endDate ? 'Ended ' + r.endDate : null].filter(Boolean).join(' · ');
    const rows = (items, label) => items.length ? h('ul', { class: 'diplomacy-records' }, items.map(r => h('li', null,
      h('span', null, label(r)), h('small', null, dated(r))))) : h('p', { class: 'muted' }, 'None recorded');
    const note = h('textarea', { maxlength: 4000, value: notes()[id] || '', 'aria-label': 'Personal notes', oninput: e => {
      try { localStorage.setItem(key + ':notes', JSON.stringify({ ...notes(), [id]: e.target.value })); }
      catch { toast('Personal note could not be saved.', 'error'); }
    } });
    return h('div', { class: 'country-diplomacy' }, menu,
      h('section', { class: 'diplomacy-status' },
        h('h3', null, 'Independence'), h('p', null, declaration ? `${activeOn(declaration, viewedDate()) ? 'Declared independent' : 'Declaration scheduled'} · ${declaration.date}` : 'No declaration recorded'),
        h('h3', null, 'Recognition'), h('p', null, recognized(activeRecognitions(id).map(r => r.name))), rows(records, r => r.name),
        h('h3', null, 'Wars'), h('p', null, `${activeWars().filter(w => w.a === id || w.b === id).length} active`), rows(wars, w => name(opponentOf(w,id)))),
      h('details', { class: 'diplomacy-notes' }, h('summary', null, 'Personal notes'), field('Saved on this browser', note)));
  }
  inspector.diplomacy = diplomacy;

  function politics() {
    const c = select(choices(), inspector.picker.value || sc.countries[0]?.id);
    modal('Diplomacy and conflict', close => {
      const reset = (label, question, change) => button(label, e => run(e.currentTarget, async () => {
        if (!confirm(question)) return;
        const session = structuredClone(current());
        change(session);
        await persist(session);
        close(true); announce(label);
      }));
      return h('div', { class: 'form-stack' }, field('Country', c), button('Open diplomacy', () => {
        if (!c.value) return;
        close(true); inspector.select(Number(c.value), 'Diplomacy');
      }), reset('Clear independence lines', 'Clear all recorded independence declarations?', s => { s.declarations = []; }),
      reset('Clear all war records', 'Clear all recorded wars and peace dates?', s => { s.wars = []; }));
    });
  }
  function snapshot() {
    return {format:'crisis-hub-map-v1',slug:sc.slug,session:current(),markers:sc.markers,notes:notes(),preferences:{...prefs},
      borders:sc.mapLayers.filter(l=>l.type==='Base').map(l=>({id:l.id,fileName:l.fileName,paint:l.paint || []}))};
  }
  function cityDirectory() {
    const base = sc.mapLayers.find(l=>l.year===ctx.stamp()?.year && l.type==='Base');
    const places = [...(sc.mapGazetteer?.[base?.fileName] || []), ...sc.markers.filter(m=>m.icon==='City' && m.stamp<=ctx.stamp()?.stamp && ctx.stamp()?.stamp<=(m.endStamp || m.stamp)).map(m=>({...m,name:m.title}))];
    modal('Cities and borders',close=>{
      const results=h('div',{class:'form-stack'}), search=h('input',{type:'search',placeholder:'City name'}), owner=select([{value:'',label:'All countries'},...choices()],'');
      const filter=()=>{
        const rows=places.filter(c=>c.name.toLowerCase().includes(search.value.toLowerCase()) && (!owner.value || (painter.ownerAt(c.x,c.y)?.id || c.countryId)===Number(owner.value)));
        results.replaceChildren(...rows.map(c=>button(c.name,()=>{close();viewer.focusOn(c.x,c.y);})));
        if(!rows.length)results.textContent='No matching cities.';
      };
      search.oninput=owner.onchange=filter;filter();
      return h('div',{class:'form-stack'},field('Search cities',search),field('Country',owner),results,button('Transfer a district or edit borders',()=>{close();if(painter.tools.hidden)painter.toggle.click();}));
    });
  }
  function sessionDialog() {
    const revision=sc.revision;
    modal('Map session',close=>{
      async function restore(snap) {
        if (!confirm('Replace this scenario’s map session, markers, border edits and personal notes?')) return;
        await persist(snap.session,{backup:snap,revision});
        localStorage.setItem(key+':notes',JSON.stringify(snap.notes || {}));
        for (const [k,v] of Object.entries(snap.preferences || {})) if (typeof v==='boolean' && k!=='__proto__') prefs[k]=v;
        savePrefs(); refresh(); close(true); toast('Map session restored.');
      }
      const file=h('input',{type:'file',accept:'.json',onchange:e=>run(null,async()=>restore(JSON.parse(await e.target.files[0].text())))});
      return h('div',{class:'form-stack'},h('p',null,current().declarations.length+' declarations · '+current().wars.length+' wars · '+sc.markers.length+' markers · '+snapshot().borders.reduce((n,b)=>n+effectivePaint(b.paint).filter(v=>v.kind==='transfer').length,0)+' transfers'),
        button('Save local checkpoint',e=>run(e.currentTarget,()=>localStorage.setItem(key+':backup',JSON.stringify(snapshot())),'Checkpoint saved.')),
        button('Restore local checkpoint',e=>run(e.currentTarget,()=>{const raw=localStorage.getItem(key+':backup');if(!raw)throw Error('No checkpoint saved.');return restore(JSON.parse(raw));})),
        button('Export JSON',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot())],{type:'application/json'}));h('a',{href:url,download:sc.slug+'-map.json'}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);}),
        field('Import map backup',file),button('Clear all markers',e=>run(e.currentTarget,async()=>{if(!confirm('Remove all scenario markers?'))return;await persist(current(),{revision,backup:{...snapshot(),markers:[]}});close(true);})),
        button('Reset map session',e=>run(e.currentTarget,()=>{const snap=snapshot();snap.session=empty();snap.markers=[];snap.notes={};snap.borders.forEach(b=>b.paint=[]);return restore(snap);})));
    });
  }
  const controls=button('Map controls',()=>modal(sc.settings.title,close=>h('div',{class:'form-stack'},
    button('Present scenario',()=>{close();present(sc.settings.title,sc.settings.coverage || sc.name,['⚑'],'opening');}),button('Diplomacy and war',()=>{close();politics();}),button('Cities and borders',()=>{close();cityDirectory();}),
    button('Session and backups',()=>{close();sessionDialog();}),
    ...[['cityLabels','Major cities',true],['minorLabels','Minor cities',false],['arrows','Country arrows',true],['animations','Animations',true],['sound','Sound',false]].map(([k,title,def])=>checkbox(title,prefs[k]??def,v=>{prefs[k]=v;if(k==='sound'&&v && window.AudioContext){audio ||= new AudioContext();audio.resume();}savePrefs();refresh();})),
    checkbox('Show control dock',prefs.dock!==false,v=>{prefs.dock=v;savePrefs();dock.hidden=!v;}))));
  const dock=panel.querySelector('.scenario-map-tools');dock.hidden=prefs.dock===false;
  panel.querySelector('.map-actions').prepend(controls);
  const onFocus=e=>{
    if (painter.active) return;
    const id=e.detail;
    for (const shape of stage.querySelectorAll('[data-polity],[data-region-country],[data-owner]')) {
      const matches=Number(shape.dataset.owner || shape.dataset.polity || shape.dataset.regionCountry)===id;
      shape.classList.toggle('other-country',!!id && !matches);
    }
  };
  page.addEventListener('focus-polity',onFocus);
  return {draw,dispose(){clearTimeout(timer);clearTimeout(sequenceTimer);scene?.remove();audio?.close();page.removeEventListener('focus-polity',onFocus);}};
}
