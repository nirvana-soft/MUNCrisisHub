import { h, modal, toast, byName, fmt } from './dom.js';
import { api } from './api.js';
import { assetAvailable, assetType } from './assets.js';
import { tagsEditor } from './tags-editor.js';
import { divisionAllocation, allocatedDivision } from './division-assets.js';
import { natoRoles, natoSymbol } from './nato-symbols.js';

const assetKey = r => (r.domain || 'Equipment')+':'+r.assetId;
const assetName = (sc,r) => sc[r.domain === 'Resource' ? 'resourceTypes' : 'equipment'].find(a=>a.id===r.assetId)?.name || 'Unknown asset';
const button = (label, action) => h('button', {type:'button', class:'btn small', onclick:action}, label);
const field = (label, input) => h('label', {class:'force-field'}, label, input);
export function forceSelect(rows, selected, placeholder) {
  const input = h('select', null, placeholder && h('option',{value:''},placeholder),
    rows.map(r => h('option',{value:r.id},r.name)));
  if (selected != null) input.value = selected;
  return input;
}
export async function saveForce(sc, collection, record) {
  const saved = await api.save(sc.slug,collection,record);
  const rows = sc[collection];
  for (const item of Array.isArray(saved) ? saved : [saved]) {
    const index = rows.findIndex(r => r.id === item.id);
    if (index < 0) rows.push(item); else rows[index] = item;
    if (collection === 'divisionTypes') {
      sc.deployments = sc.deployments.map(r=>r.typeId===item.id && r.allocations
        ? allocatedDivision(r,item,r.allocations) : r);
    }
  }
  return saved;
}

function divisionRequirements(sc, record) {
  const assets = [
    ...sc.equipment.map(a => ({...a, domain:'Equipment', assetId:a.id})),
    ...sc.resourceTypes.map(a => ({...a, domain:'Resource', assetId:a.id}))
  ].filter(a => a.group !== 'Deployed' && assetAvailable(a,record.countryId)).sort(byName);
  const label = a => a.name + (a.domain === 'Equipment' && assetType(a) === 'Troops' ? ' (Troops)' : '');
  const options = assets.map(asset => ({id:assetKey(asset),name:label(asset),sub:asset.domain === 'Resource' ? 'Resource' : assetType(asset)}));
  const requirements = [];
  const rows = h('tbody');
  const empty = h('tr',null,h('td',{colspan:4,class:'muted'},assets.length ? 'No assets added yet.' : 'No assets are available for this country.'));
  const table = h('div',{class:'table-wrap'},h('table',{class:'table fx-table'},
    h('thead',null,h('tr',null,['Asset','Amount','Unit',''].map(title=>h('th',{scope:'col'},title)))),rows));
  const addButton = button('+ Asset',()=>add(null,'',true));
  rows.append(empty);

  function sync() {
    empty.hidden = requirements.length > 0;
    addButton.disabled = requirements.length >= assets.length;
  }

  function add(asset, value = '', open = false) {
    const quantity = h('input',{class:'requirement-amount',type:'number',min:1,max:1e9,step:1,required:true,value,placeholder:'Set amount…'});
    const entry = {asset,quantity};
    const assetCell = h('td',{class:'fx-cell requirement-asset'});
    const unit = h('td',{class:'requirement-unit'});
    const remove = h('button',{type:'button',class:'icon-btn danger',onclick:()=>{
      requirements.splice(requirements.indexOf(entry),1);
      row.remove();sync();addButton.focus();
    }},'×');
    const choose = h('button',{type:'button',class:'fx-cell-btn',onclick:openPicker});
    const row = h('tr',{class:'fx-grid-row'},assetCell,h('td',{class:'fx-cell requirement-value'},quantity),unit,h('td',{class:'actions'},remove));

    function showAsset() {
      choose.textContent = entry.asset ? label(entry.asset) : 'Select asset…';
      choose.classList.toggle('muted',!entry.asset);
      assetCell.replaceChildren(choose);
      unit.textContent = entry.asset ? entry.asset.unit || 'units' : '—';
      quantity.disabled = !entry.asset;
      quantity.setAttribute('aria-label',entry.asset ? 'Amount of '+label(entry.asset) : 'Amount');
      remove.setAttribute('aria-label',entry.asset ? 'Remove '+label(entry.asset) : 'Remove empty requirement');
    }

    function openPicker() {
      const picker = tagsEditor({
        options, max:1, noun:'Asset', placeholder:'Search assets…',
        exclude:()=>requirements.filter(r=>r!==entry && r.asset).map(r=>assetKey(r.asset)),
        onChange:()=>{
          const selected = picker.read()[0];
          if(!selected) return;
          entry.asset = assets.find(a=>assetKey(a)===selected.id);
          showAsset();
          quantity.focus();
        }
      });
      picker.el.addEventListener('focusout',e=>{
        if(!picker.el.contains(e.relatedTarget) && assetCell.contains(picker.el)) showAsset();
      });
      assetCell.replaceChildren(picker.el);
      picker.focus();
    }

    requirements.push(entry);
    rows.append(row);
    showAsset();sync();
    if(open) openPicker();
  }
  for(const requirement of record.requirements || []) {
    const asset = assets.find(a=>assetKey(a)===assetKey(requirement));
    if(asset) add(asset,requirement.quantity);
  }
  sync();
  return {
    el:h('div',{class:'field division-requirements'},
      h('div',{class:'fx-block-head'},h('span',{class:'field-label'},'Requirements per full-strength division'),h('span',{class:'form-spacer'}),addButton),
      h('small',{class:'field-hint'},'Click an asset or amount to edit its requirement.'),table),
    read:()=>requirements.map(({asset,quantity})=>({domain:asset?.domain,assetId:asset?.assetId,quantity:Number(quantity.value)}))
  };
}

export function divisionTypeDialog(sc,record,changed) {
  return modal(record.id?'Edit division type':'New division type',close=>
    forceForm(sc,'divisionTypes',record,()=>{close();changed();}),{wide:true});
}

function shortageDialog(sc, shortages) {
  return modal('Insufficient equipment',close=>h('div',{class:'force-shortage'},
    h('p',null,'There are insufficient uncommitted assets to equip every requested division at the selected strength.'),
    h('div',{class:'table-wrap'},h('table',{class:'table'},
      h('thead',null,h('tr',null,['Asset','Required','Available'].map(label=>h('th',{scope:'col'},label)))),
      h('tbody',null,shortages.map(r=>h('tr',null,h('td',null,assetName(sc,r)),
        h('td',null,fmt(r.needed)),h('td',null,fmt(r.available))))))),
    h('div',{class:'force-shortage-options'},
      h('button',{type:'button',class:'btn',onclick:()=>close('even')},
        h('strong',null,'Distribute evenly'),h('small',null,'Share each available asset across all divisions as evenly as possible.')),
      h('button',{type:'button',class:'btn',onclick:()=>close('sequential')},
        h('strong',null,'Deploy as much as possible'),h('small',null,'Equip the first divisions fully where possible, then issue the remaining assets to subsequent divisions.')),
      h('button',{type:'button',class:'btn',onclick:()=>close(null)},'Go back'))));
}

export function forceForm(sc, collection, record, done, {maxCount = 500} = {}) {
  const own = key => sc[key].filter(r => r.countryId === record.countryId);
  const isType = collection === 'divisionTypes';
  const name = h('input',{required:true,maxlength:100,value:record.name || '',placeholder:isType?'e.g. Infantry division':null});
  const save = h('button',{type:'submit',class:'btn primary'},isType?'Save division type':record.id?'Save':'Create');
  const form = h('form',{class:isType?'form-stack division-type-form':'force-form'},
    isType?h('label',{class:'field'},h('span',{class:'field-label'},'Division type name'),name):field('Name',name));
  const read = [];
  if (isType) {
    const symbol = forceSelect(Object.entries(natoRoles).map(([id,name])=>({id,name})),record.symbol || (record.id?'General':''),'Select symbol');
    symbol.required = true;
    const preview = h('span',{class:'nato-preview'});
    const showSymbol = ()=>preview.replaceChildren(...(symbol.value?[natoSymbol([symbol.value],'#e4e8ed',1)]:[]));
    symbol.onchange=showSymbol;showSymbol();
    form.append(h('label',{class:'field'},h('span',{class:'field-label'},'NATO unit symbol'),
      h('span',{class:'nato-symbol-picker'},symbol,preview)));
    read.push(d=>{d.symbol=symbol.value;});
    const requirements = divisionRequirements(sc,record);
    form.append(requirements.el);
    read.push(d => { d.requirements = requirements.read(); });
  }
  if (collection === 'deployments' && record.kind === 'Division') {
    if (!record.id) {
      const count = h('input',{type:'number',min:1,max:record.x == null ? 500 : Math.min(5,maxCount),step:1,required:true,value:1});
      form.append(field('Number of divisions',count));
      read.push(d=>{ d.count=Number(count.value); });
    }
    const type = forceSelect(own('divisionTypes'),record.typeId,'Select type'); type.required = true;
    const strength = h('input',{type:'number',required:true,min:0,max:100,step:'any',value:record.strength ?? 100});
    form.append(field('Division type',type),field('Strength (%)',strength));
    if (record.allocations) {
      const design = own('divisionTypes').find(t=>t.id===record.typeId);
      if(design) form.append(h('details',{class:'army-disclosure',open:true},
        h('summary',null,h('strong',null,'Issued assets')),
        h('div',{class:'army-disclosure-body'},h('dl',{class:'army-requirements'},
          ...divisionAllocation(record,design).flatMap((r,i)=>[
            h('dt',null,assetName(sc,r)),h('dd',null,fmt(r.quantity)+' / '+fmt(design.requirements[i].quantity))
          ]))),
        h('small',{class:'field-hint'},'Changing the strength or type recalculates the equipment requirements.')));
    }
    read.push(d => Object.assign(d,{typeId:Number(type.value),strength:Number(strength.value)}));
  }
  const error = isType?h('div',{class:'alert error',role:'alert',hidden:true}):null;
  const showError = message => {
    if(error) {error.textContent=message;error.hidden=false;} else toast(message,'error');
  };
  const cancel = button('Cancel',done);
  const footer = isType?h('div',{class:'form-actions'},cancel,save):form;
  if(isType) form.append(error,footer); else form.append(save,cancel);
  if (record.id) {
    const remove = button('Delete',async () => {
      if (!confirm('Delete '+record.name+'?')) return;
      try { await api.remove(sc.slug,collection,{id:record.id});
        sc[collection].splice(sc[collection].findIndex(r=>r.id===record.id),1);
        done();
      } catch(e){ showError(e.message); }
    });
    if(isType) {remove.className='btn danger';footer.prepend(remove);} else form.append(remove);
  }
  form.onsubmit = async e => {
    e.preventDefault(); if(save.disabled) return;
    if(error) error.hidden=true;
    const draft = {...record,name:name.value}; read.forEach(fn=>fn(draft));
    if(isType && !draft.requirements.length) {showError('Choose at least one required asset.');return;}
    if(isType && draft.requirements.some(r=>r.assetId == null)) {showError('Choose an asset for every requirement.');return;}
    save.disabled=true;
    try {
      try { await saveForce(sc,collection,draft); }
      catch(e) {
        if(collection!=='deployments' || draft.id || !Array.isArray(e.shortages)) throw e;
        const mode = await shortageDialog(sc,e.shortages);
        if(!mode) {save.disabled=false;save.focus();return;}
        await saveForce(sc,collection,{...draft,shortageMode:mode});
      }
      done();
    }
    catch(e){showError(e.message);} finally {save.disabled=false;}
  };
  return form;
}
export function forceRegister(sc, tab, countryId, changed = ()=>{}, openSections = new Map()) {
  const root = h('section',{class:tab==='Army' && countryId ? 'force-register army-register' : 'panel padded force-register'});
  const country = forceSelect(sc.countries,countryId);
  country.onchange = render;
  function render(){
    const cid = Number(country.value), own = key => sc[key].filter(r=>r.countryId===cid);
    root.replaceChildren();
    if(!countryId) root.append(field('Country',country));
    if(!cid) return;
    const editor = h('div');
    const edit = (key,record) => {
      const draft = {countryId:cid,...record};
      const done = ()=>{render();changed();};
      if(key==='divisionTypes') {divisionTypeDialog(sc,draft,done);return;}
      editor.replaceChildren(forceForm(sc,key,draft,done)); editor.scrollIntoView({block:'nearest'});
    };
    const divisions = own('deployments').filter(r=>r.kind==='Division');
    const types = own('divisionTypes');
    const division = d => button(d.name+' · '+(own('divisionTypes').find(t=>t.id===d.typeId)?.name || '')+' · '+fmt(d.strength)+'%',()=>edit('deployments',d));
    const committed = new Map();
    for (const d of divisions) {
      const type = types.find(t=>t.id===d.typeId);
      for (const r of divisionAllocation(d,type)) {
        const key = assetKey(r), total = (committed.get(key)?.total || 0) + r.quantity;
        committed.set(key,{name:assetName(sc,r),total});
      }
    }
    if(tab==='Army'){
      const disclosure = (key, title, count, content, defaultOpen = false) => {
        const stateKey = cid+':'+key;
        const details = h('details',{class:'army-disclosure',open:openSections.get(stateKey) ?? defaultOpen},
          h('summary',null,h('span',{class:'effect-chevron','aria-hidden':'true'},'›'),h('strong',null,title),h('small',null,count)),content);
        details.addEventListener('toggle',()=>openSections.set(stateKey,details.open));
        return details;
      };
      const header = (title,action) => h('div',{class:'army-section-head'},h('h3',null,title),action);
      const typeRows = types.map(t=>disclosure('type:'+t.id,t.name,t.requirements.length+' '+(t.requirements.length===1?'asset':'assets'),
        h('div',{class:'army-disclosure-body'},
          h('dl',{class:'army-requirements'},...t.requirements.flatMap(r=>{
            const asset = sc[r.domain==='Resource'?'resourceTypes':'equipment'].find(a=>a.id===r.assetId);
            return [h('dt',null,assetName(sc,r)),h('dd',null,r.quantity.toLocaleString()+' '+(asset?.unit || 'units'))];
          })),
          button('Edit division type',()=>edit('divisionTypes',t)))));
      root.append(header('Division types',button('+ Division type',()=>edit('divisionTypes',{}))),
        ...(typeRows.length ? typeRows : [h('div',{class:'empty'},'No division types yet.')]));
      const addDivision = button('+ Division',()=>edit('deployments',{kind:'Division'}));
      addDivision.disabled = !types.length;
      root.append(header('Deployed divisions ('+divisions.length+')',addDivision));
      const groups = types.map(t=>({id:t.id,name:t.name,members:divisions.filter(d=>d.typeId===t.id)})).filter(g=>g.members.length);
      const unknown = divisions.filter(d=>!types.some(t=>t.id===d.typeId));
      if(unknown.length) groups.push({id:'unknown',name:'Unknown division type',members:unknown});
      for(const [index,group] of groups.entries()){
        root.append(disclosure('deployed:'+group.id,group.name,group.members.length+' '+(group.members.length===1?'division':'divisions'),
          h('div',{class:'army-disclosure-body army-deployment-list'},...group.members.map(d=>
            h('button',{type:'button',class:'btn small army-division-row',onclick:()=>edit('deployments',d)},
              h('span',null,d.name),h('strong',null,fmt(d.strength)+'%')))),index===0));
      }
      if(!groups.length) root.append(h('div',{class:'empty'},'No deployed divisions yet.'));
      if(committed.size) root.append(disclosure('committed','Committed assets',committed.size+' '+(committed.size===1?'asset':'assets'),
        h('div',{class:'army-disclosure-body'},h('dl',{class:'army-requirements'},...Array.from(committed.values(),({name,total})=>
          [h('dt',null,name),h('dd',null,total.toLocaleString())]).flat()))));
    }else{
      root.append(h('h4',null,'Division types'),button('+ Division type',()=>edit('divisionTypes',{})));
      for(const t of types) root.append(h('div',null,button(t.name,()=>edit('divisionTypes',t)),
        t.requirements.map(r=>r.quantity.toLocaleString()+' '+assetName(sc,r)).join(', ')));
      if(committed.size) root.append(h('h4',null,'Committed assets'),...Array.from(committed.values(),({name,total})=>
        h('div',null,total.toLocaleString()+' '+name)));
      root.append(h('h4',null,'Deployed divisions'),button('+ Division',()=>edit('deployments',{kind:'Division'})),...divisions.map(division));
    }
    root.append(editor);
  }
  render();return root;
}
