// APP-6 land unit role indicators. The X marks above the frame are the
// simulation's division count, and the fill is the scenario's country colour.
export const natoRoles = {
  General: 'General / unspecified',
  Infantry: 'Infantry',
  Armour: 'Armour',
  Mechanized: 'Mechanized infantry',
  Artillery: 'Artillery',
  Reconnaissance: 'Reconnaissance',
  Engineer: 'Engineer',
  Signal: 'Signal',
  AirDefence: 'Air defence',
  Medical: 'Medical'
};

function svgNode(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  node.append(...children);
  return node;
}

function roleIndicator(role, width, height) {
  const diagonal = () => svgNode('path',{d:`M0 0L${width} ${height} M0 ${height}L${width} 0`});
  const armour = () => svgNode('rect',{x:width*.15,y:height*.26,width:width*.7,height:height*.48,rx:height*.24});
  switch(role) {
    case 'Infantry': return diagonal();
    case 'Armour': return armour();
    case 'Mechanized': return svgNode('g',{},diagonal(),armour());
    case 'Artillery': return svgNode('circle',{cx:width/2,cy:height/2,r:3.5,fill:'currentColor',stroke:'none'});
    case 'Reconnaissance': return svgNode('path',{d:`M0 ${height}L${width} 0`});
    case 'Engineer': return svgNode('path',{d:`M${width*.22} ${height*.75}V${height*.25}H${width*.78}V${height*.75} M${width*.5} ${height*.25}V${height*.75}`});
    case 'Signal': return svgNode('path',{d:`M${width*.8} 0L${width*.35} ${height*.42}L${width*.65} ${height*.58}L${width*.2} ${height}`});
    case 'AirDefence': return svgNode('path',{d:`M0 ${height} Q${width/2} ${-height*.7} ${width} ${height}`});
    case 'Medical': return svgNode('path',{d:`M${width/2} 5V${height-5} M${width/2-9} ${height/2}h18`});
    default: return svgNode('g',{});
  }
}

export function natoSymbol(roles, color = '#e4e8ed', count = 0) {
  const groups = [...new Set(roles)];
  const cellWidth = groups.length === 1 ? 48 : 36;
  const width = cellWidth * groups.length, height = 28;
  const top = count ? 15 : 2;
  const svg = svgNode('svg',{
    class:'nato-symbol',width:width+4,height:top+height+2,
    viewBox:`-2 0 ${width+4} ${top+height+2}`, 'aria-hidden':'true'
  });
  const rgb = /^#[0-9a-f]{6}$/i.test(color) ? [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255) : [1,1,1];
  const luminance = rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const ink = .2126*luminance[0]+.7152*luminance[1]+.0722*luminance[2] > .179 ? '#111' : '#fff';
  const frame = svgNode('rect',{x:0,y:top,width,height,fill:color,stroke:'#fff','stroke-width':3.5});
  svg.append(frame);
  const content = svgNode('g',{color:ink,fill:'none',stroke:'currentColor','stroke-width':1.6});
  groups.forEach((role,i)=>{
    content.append(svgNode('g',{transform:`translate(${i*cellWidth} ${top})`},roleIndicator(role,cellWidth,height)));
    if(i) content.append(svgNode('path',{d:`M${i*cellWidth} ${top}v${height}`}));
  });
  content.append(svgNode('rect',{x:0,y:top,width,height}));
  svg.append(content);
  if(count) {
    const marks = Array.from({length:count},(_,i)=>{
      const x = width/2 + (i-(count-1)/2)*8;
      return `M${x-3} 3l6 7 M${x-3} 10l6 -7`;
    }).join(' ');
    svg.append(svgNode('path',{d:marks,fill:'none',stroke:'#fff','stroke-width':4,'stroke-linecap':'round'}),
      svgNode('path',{d:marks,fill:'none',stroke:'#111','stroke-width':1.8,'stroke-linecap':'round'}));
  }
  return svg;
}

// Tactical point symbols for a fortified strong point and an unspecified mine.
export function natoPoint(kind, color = '#e4e8ed') {
  const svg = svgNode('svg',{class:'nato-symbol',width:30,height:30,viewBox:'0 0 30 30','aria-hidden':'true'});
  const geometry = kind === 'Fortress'
    ? 'M8 8L3 3 M22 8L27 3 M8 22L3 27 M22 22L27 27 M6 15H1 M24 15H29'
    : null;
  for (const [stroke,width] of [['#111',5],['#fff',3.5],[color,2]]) {
    const attrs = {fill:'none',stroke,'stroke-width':width,'stroke-linecap':'round'};
    svg.append(svgNode('circle',{...attrs,cx:15,cy:15,r:kind==='Fortress'?10:7}));
    if(geometry) svg.append(svgNode('path',{...attrs,d:geometry}));
  }
  return svg;
}
