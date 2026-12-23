import {h,toast} from './dom.js';
import {divisionTypeDialog,forceForm,forceSelect,saveForce} from './forces.js';
import {natoSymbol,natoPoint,natoRoles} from './nato-symbols.js';

const kinds = ['Division','Fortress','Mine'];
const button = (label,action,attrs={}) => h('button',{type:'button',class:'btn small',onclick:action,...attrs},label);
const samePosition = (a,b) => a.kind==='Division' && b.kind==='Division' && a.countryId===b.countryId && a.x===b.x && a.y===b.y;

export function createWarMode({sc,frame,stage,painter,inspector,viewer,pick,cancel,refresh}) {
  let active=false,selected=null,editor=null;
  const country=forceSelect(sc.countries);
  country.setAttribute('aria-label','Warfare country');
  const tools=h('aside',{class:'territory-tools war-tools',hidden:true,'aria-label':'War tools'});
  const toolbar=h('div',{class:'paint-toolbar',role:'toolbar','aria-label':'Warfare tools'});
  tools.append(toolbar);
  for(const event of ['pointerdown','pointerup','pointermove','wheel','dblclick']){
    tools.addEventListener(event,e=>e.stopPropagation());
  }
  const list=h('div',{class:'war-division-list'});
  const countryPanel=h('details',{class:'map-country-panel painting war-country-panel map-float',hidden:true,open:true},
    h('summary',null,'Division types'),h('div',{class:'war-country-content'},country,list));
  const toggle=button('War Mode',()=>setActive(!active),{'aria-pressed':'false'});
  painter.toggle.after(toggle);frame.append(tools,countryPanel);
  painter.toggle.addEventListener('click',()=>{if(active)setActive(false);});

  const countryId=()=>Number(country.value);
  const types=cid=>sc.divisionTypes.filter(r=>r.countryId===cid);
  const role=record=>types(record.countryId).find(t=>t.id===record.typeId)?.symbol || 'General';
  const mapped=()=>sc.deployments.filter(r=>r.x!=null && r.y!=null);
  const stack=record=>mapped().filter(r=>samePosition(r,record));
  const available=record=>5-stack(record).length;
  function close(){editor?.remove();editor=null;}
  function setActive(value){
    if(value && painter.active) {
      if(painter.toggle.disabled)return;
      painter.toggle.click();
    }
    active=value;close();cancel();selected=null;
    if(value && inspector && !inspector.el.hidden){
      country.value=inspector.picker.value;
      inspector.select(null);
    }
    tools.hidden=countryPanel.hidden=!value;
    painter.countryPanel.hidden=value;
    toggle.setAttribute('aria-pressed',String(value));
    toggle.textContent=value?'Finish war mode':'War Mode';
    refresh();
  }
  function finish(){
    close();refresh();
  }
  function popup(record,title,content){
    close();
    editor=h('section',{class:'marker-popup anchored-editor','data-map-x':record.x,'data-map-y':record.y,role:'dialog','aria-label':title},
      button('×',finish,{class:'square-button','aria-label':'Close'}),h('strong',null,title),content);
    frame.append(editor);viewer.reposition();
  }
  function edit(record){
    selected=record.id || selected;
    refresh();
    popup(record,record.id?'Edit '+record.kind:'New '+record.kind,
      forceForm(sc,'deployments',record,finish,{maxCount:record.id?5:available(record)}));
    editor.querySelector('input')?.focus();
  }
  function editType(record){
    close();cancel();
    divisionTypeDialog(sc,{countryId:countryId(),...record},refresh);
  }
  function place(record){
    close();selected=null;
    pick((x,y)=>{
      const draft={...record,x,y};
      if(draft.kind==='Division' && available(draft)<=0){
        toast('A map element can hold at most five divisions.','error');refresh();return;
      }
      edit(draft);
    });
    refresh();
  }
  function openStack(record){
    cancel();country.value=record.countryId;selected=record.id;refresh();
    if(record.kind!=='Division'){edit(record);return;}
    const members=stack(record), remaining=5-members.length;
    const actions=h('div',{class:'war-stack-list'},
      ...members.map(r=>button([natoSymbol([role(r)],painter.countryColor(r.countryId)),h('span',null,r.name+' · '+(types(r.countryId).find(t=>t.id===r.typeId)?.name || '')+' · '+r.strength+'%')],()=>edit(r),{class:'btn small war-stack-member'})),
      button('+ Division',()=>edit({kind:'Division',countryId:record.countryId,x:record.x,y:record.y}),{disabled:remaining<=0 || !types(record.countryId).length}));
    const reserve=sc.deployments.filter(r=>r.countryId===record.countryId && r.kind==='Division' && r.x==null);
    if(remaining>0 && reserve.length){
      const choice=forceSelect(reserve,null,'Select roster division');
      actions.append(choice,button('Place roster division',()=>{
        const r=reserve.find(d=>d.id===Number(choice.value));
        if(r)edit({...r,x:record.x,y:record.y});
      }));
    }
    popup(record,members.length+' / 5 divisions',actions);
  }
  country.onchange=()=>{close();cancel();selected=null;refresh();};

  function draw(overlay){
    if(!active)return;
    const previous=country.value;
    country.replaceChildren(...sc.countries.map(c=>h('option',{value:c.id},c.name)));
    if(sc.countries.some(c=>String(c.id)===previous))country.value=previous;
    const cid=countryId(), hasBase=!!stage.querySelector('.layer-base');
    const ownTypes=types(cid), divisions=mapped().filter(r=>r.countryId===cid && r.kind==='Division');
    toolbar.replaceChildren(button('✥',()=>{cancel();close();selected=null;refresh();},{title:'Select / move elements','aria-label':'Select / move elements'}),
      ...kinds.map(kind=>button(kind==='Division'?natoSymbol(['Infantry']):natoPoint(kind),()=>place({kind,countryId:cid}),{
        title:'Add '+kind.toLowerCase(),'aria-label':'Add '+kind.toLowerCase(),
        disabled:!cid || !hasBase || (kind==='Division' && !ownTypes.length)})));
    list.replaceChildren(button('+ Division type',()=>editType({}),{disabled:!cid}),
      ...ownTypes.map(t=>h('div',{class:'war-type-row'},
        button([natoSymbol([t.symbol || 'General'],painter.countryColor(cid)),h('span',null,t.name)],()=>editType(t),{class:'map-country-row',title:'Edit '+t.name+' · '+(natoRoles[t.symbol] || natoRoles.General)}),
        h('span',{class:'war-type-count',title:'Divisions on the map'},String(divisions.filter(r=>r.typeId===t.id).length)),
        button('+',()=>place({kind:'Division',countryId:cid,typeId:t.id}),{title:'Place '+t.name,'aria-label':'Place '+t.name,disabled:!hasBase}))),
      ...(!ownTypes.length ? [h('small',null,'No division types yet.')] : []),
      h('small',null,divisions.length+' divisions on map'));
    const reserve=sc.deployments.filter(r=>r.countryId===cid && r.x==null);
    if(reserve.length)list.append(h('strong',null,'Unplaced'),...reserve.map(r=>button('Place '+r.name,()=>place(r),{disabled:!hasBase})));
    if(!hasBase)return;

    const seen=new Set();
    for(const record of mapped().sort((a,b)=>Number(a.countryId===cid)-Number(b.countryId===cid))){
      if(seen.has(record.id))continue;
      const members=record.kind==='Division'?stack(record):[record];
      members.forEach(r=>seen.add(r.id));
      const isSelected=members.some(r=>r.id===selected);
      const isDivision=record.kind==='Division';
      const color=painter.countryColor(record.countryId);
      const label=isDivision?members.length+(members.length===1?' division: ':' divisions: ')+members.map(r=>r.name+' ('+r.strength+'%)').join(', '):record.name;
      const pin=h('button',{type:'button',class:'atlas-marker war-pin'+(isDivision?' war-division-pin':' war-point-pin'),'data-map-x':record.x,'data-map-y':record.y,
        title:label,'aria-label':label,'aria-pressed':String(isSelected)},
        isDivision?natoSymbol(members.map(role),color,members.length):natoPoint(record.kind,color));
      let start=null,moved=false;
      pin.onpointerdown=e=>{
        moved=false;
        if(!isSelected || e.button!==0)return;
        start={x:e.clientX,y:e.clientY};pin.setPointerCapture(e.pointerId);
      };
      function position(e){
        const rect=stage.getBoundingClientRect();
        const pct=(a,b,size)=>Math.round(Math.max(0,Math.min(100,100*(a-b)/size))*100)/100;
        return {x:pct(e.clientX,rect.left,rect.width),y:pct(e.clientY,rect.top,rect.height)};
      }
      pin.onpointermove=e=>{
        if(!start || (!moved && Math.hypot(e.clientX-start.x,e.clientY-start.y)<4))return;
        moved=true;close();const point=position(e);
        pin.dataset.mapX=point.x;pin.dataset.mapY=point.y;viewer.reposition();
      };
      pin.onpointercancel=()=>{start=null;refresh();};
      pin.onpointerup=async e=>{
        if(!start)return;start=null;if(!moved)return;
        pin.disabled=true;
        const point=position(e);
        try{
          await saveForce(sc,'deployments',record.kind==='Division'?{...record,moveStack:point}:{...record,...point});
        }catch(err){toast(err.message,'error');}
        refresh();
      };
      pin.onclick=()=>{if(!moved)openStack(record);};overlay.append(pin);
    }
  }
  return {draw,close,setActive,get active(){return active;}};
}
