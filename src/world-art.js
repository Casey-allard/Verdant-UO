// Original low-resolution artwork. A shared isometric projection lets faces, roof tiles,
// foliage, ship rigging and smaller street furniture register on the walkable map.
import { hash } from './map.js';
export const HW = 17, HH = 8.5;
const P = (x,y,z=0) => [Math.round((x-y)*HW), Math.round((x+y)*HH-z*HW)];
const sprites = new Map(), tiles = new Map();
function blend(a,b,t) {
  const s = n => n.toString(16).padStart(2,'0');
  const c = (i) => Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t);
  return `#${s(c(1))}${s(c(3))}${s(c(5))}`;
}
function random(seed) { let n=seed+9781; return ()=>{n=Math.imul(1664525,n)+1013904223|0;return(n>>>0)/4294967296;}; }
function poly(c, points, color, line) {
  c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++) c.lineTo(...points[i]);c.closePath();c.fillStyle=color;c.fill();if(line){c.strokeStyle=line;c.lineWidth=.8;c.stroke();}
}
function line(c,points,color,width=1) {
  c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function oval(c,x,y,rx,ry,fill) {c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fill();}
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function face(c, pts, col, outline) {poly(c,pts.map(p=>P(...p)),col,outline);}
function edge(c, pts, col, w=1){line(c,pts.map(p=>P(...p)),col,w);}
function box(c,x,y,z,w,d,h,col,edgeCol) {
  face(c,[[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],blend(col,'#121b16',.27),edgeCol);
  face(c,[[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],blend(col,'#18201c',.48),edgeCol);
  face(c,[[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],col,edgeCol);
}
function shadow(c,x=0,y=0,rx=13,ry=5) {oval(c,x+3,y+2,rx,ry,'rgba(20,27,16,.28)');}
const roofColors={russet:'#ae5233',moss:'#536d5c',slate:'#596b78'};
function building(c,b,r) {
  const {w,d,kind,roof}=b, X=.48,Y=.48,L=X-w+.09,B=Y-d+.09, h=kind==='watch'?2.95:kind==='chapel'?2.1:1.75;
  const wall=['smith','bank','watch','chapel'].includes(kind)?'#c4b995':'#dbc99c';
  const stone=kind==='bank'||kind==='watch'||kind==='smith';
  face(c,[[L+.45,B+.28,0],[X+.9,B+.28,0],[X+.9,Y+.34,0],[L+.45,Y+.34,0]],'rgba(16,27,19,.3)');
  box(c,L,B,0,w-.09,d-.09,h,wall,'#443f31');
  box(c,L-.025,B-.025,0,w-.04,d-.04,.22,'#9c987a','#5d6051');
  function plane(side,u,z,offset=.005) {return side===0?[u,Y+offset,z]:[X+offset,u,z];}
  function panel(side,u,v,z1,z2,col) {face(c,[plane(side,u,z1),plane(side,v,z1),plane(side,v,z2),plane(side,u,z2)],col);}
  for(let side=0;side<2;side++) {
    const lo=side===0?L:B,hi=side===0?X:Y, timber=side===0?'#6e4c2e':'#493f30';
    if(stone){
      for(let z=.3,i=0;z<h;z+=.24,i++) for(let k=lo-.26+(i%2)*.27;k<hi;k+=.55){
        const a=Math.max(lo+.02,k+.025),e=Math.min(hi-.02,k+.51);if(e<=a)continue;
        panel(side,a,e,z,Math.min(h-.01,z+.19),blend(side===0?'#b5ad8d':'#979783',r()>.5?'#726e5a':'#d0c3a4',r()*.35));
      }
    } else {
      for(let k=lo+.1;k<=hi+.1;k+=.83) panel(side,k,Math.min(k+.08,hi),.18,h,timber);
      for(let k=lo+.12;k<hi-.45;k+=.83) edge(c,[plane(side,k,.76),plane(side,Math.min(k+.69,hi-.12),h-.12)],timber,1.5);
      panel(side,lo,hi,.8,.88,timber);panel(side,lo,hi,h-.15,h-.03,timber);
    }
    const m=(lo+hi)/2;
    for (const u of [lo+.42,hi-.40]) {
      if(Math.abs(u-m)<.42 && side===0)continue;
      const z=h-.96; panel(side,u-.20,u+.20,z,z+.58,timber);panel(side,u-.14,u+.14,z+.06,z+.5,side?'#42483c':'#5b5235');
      panel(side,u-.10,u+.02,z+.1,z+.45,'#d0a864');panel(side,u+.045,u+.1,z+.1,z+.45,'#8b805a');
      panel(side,u-.2,u+.2,z+.25,z+.29,timber);panel(side,u-.25,u+.24,z-.03,z+.02,'#a88962');
    }
    if(side===0){panel(side,m-.25,m+.26,.18,1.2,'#5a4633');panel(side,m-.18,m+.18,.19,1.09,'#382d22');
      for(let i=0;i<4;i++)panel(side,m-.16+i*.085,m-.1+i*.085,.2,1.0,blend('#715232','#37291d',i*.1));
      const [bx,by]=P(...plane(side,m+.11,.62));rect(c,bx,by,2,1,'#e4b66d');box(c,m-.33,Y+.01,0,.66,.29,.12,'#b2ab92');}
  }
  if(kind==='watch') {
    // A crenellated stone tower marks the quay approach.
    box(c,L-.11,B-.11,h-.1,w+.13,d+.13,.24,'#bbb59a','#756f5b');
    box(c,L+.07,B+.07,h+.13,w-.3,d-.3,.06,'#8c8a76');
    for(let i=0;i<3;i++)for(const near of [false,true]){
      box(c,L+i*(w-.44)/2,near?Y-.17:B,h+.12,.32,.2,.27,'#c1b79a','#777461');
      if(i===1)box(c,near?X-.17:L,B+i*(d-.44)/2,h+.12,.2,.32,.27,'#c1b79a','#777461');
    }
    const [fx,fy]=P((L+X)/2,(B+Y)/2,h+.13);
    line(c,[[fx,fy],[fx,fy-26]],'#625541',1.4);
    poly(c,[[fx,fy-25],[fx+8,fy-24],[fx+14,fy-20],[fx+8,fy-21],[fx,fy-19]],'#aa5645','#765447');
    for(const side of [0,1]){const [u,v]=P(...plane(side,side?(Y+B)/2:(X+L)/2,h-.34));poly(c,[[u-3,v],[u+3,v+1],[u+3,v+12],[u,v+15],[u-3,v+12]],'#895346');line(c,[[u,v+3],[u,v+10]],'#d0ac6d');}
    return;
  }
  // Gable ends and two pitched, individually tiled planes. Ridge runs along y.
  const mid=(L+X)/2, rise=kind==='chapel'?1.85:1.25, roofCol=roofColors[roof]||roofColors.russet;
  face(c,[[L,Y+.01,h],[X,Y+.01,h],[mid,Y+.01,h+rise]],stone?'#b4af95':'#d2b789','#473e30');
  edge(c,[[mid,Y+.02,h],[mid,Y+.02,h+rise]],'#6a4b32',2);
  for(let i=0;i<3;i++){const u=(i+1)/4,x=L+(mid-L)*u;edge(c,[[x,Y+.02,h],[x,Y+.02,h+u*rise]],'#765939',1);}
  for(let side=0;side<2;side++) {
    const ex=side===0?L-.19:X+.19;
    const at=(u,v)=>[ex+(mid-ex)*u, B-.17+(Y-B+.34)*v,h-.09+(rise+.09)*u];
    const base=blend(roofCol,side?'#282b25':'#dba579',side?.20:.24);
    face(c,[at(0,0),at(1,0),at(1,1),at(0,1)],base,'#494134');
    const rows=9,cols=Math.ceil(d*4.4);
    for(let i=0;i<rows;i++){
      for(let j=-1;j<cols;j++){
        const u=i/rows,u2=(i+1)/rows,v=Math.max(0,(j+(i%2)*.5)/cols),v2=Math.min(1,(j+1+(i%2)*.5)/cols);if(v2<=v)continue;
        const col=blend(base,r()>.46?'#ecbd87':'#33392e',.064+r()*.19);
        face(c,[at(u,v),at(u2,v),at(u2,v2),at(u,v2)],col);
        edge(c,[at(u,v),at(u,v2)],blend(col,'#3b3228',.4),.7);
      }
    }
    edge(c,[at(0,1),at(1,1)],'#d9bd85',2);edge(c,[at(0,0),at(0,1)],'#443e32',2);
  }
  edge(c,[[mid,B-.24,h+rise+.015],[mid,Y+.22,h+rise+.015]],blend(roofCol,'#ddcb9b',.42),2.5);
  const chx=mid+.31,chy=B+.4;box(c,chx,chy,h+rise-.50,.29,.31,.85,'#ad8768','#5c4d3d');
  box(c,chx-.04,chy-.04,h+rise+.32,.37,.4,.13,'#a69d81','#4e4c40');
  if(kind==='chapel'){
    const x=mid-.12,y=B+.25,z=h+rise-.22;
    box(c,x-.23,y-.21,z,.49,.45,.75,'#c0b598','#6d6b5a');
    const [bx,by]=P(x,y+.24,z+.52);oval(c,bx,by,2.1,3.4,'#564f42');
    for(const [a,b] of [[[x-.34,y+.34],[x+.36,y+.34]],[[x+.36,y+.34],[x+.36,y-.34]]])face(c,[[...a,z+.72],[...b,z+.72],[x,y,z+1.65]],a[0]===b[0]?'#4c6262':'#7b8b7d','#494f46');
    const [sx,sy]=P(x,y,z+1.65);line(c,[[sx,sy],[sx,sy-7]],'#c3a66a',1.3);line(c,[[sx-2,sy-5],[sx+2,sy-5]],'#c3a66a');
  }
  if(kind==='inn'){
    for(let i=0;i<7;i++){const u=L+.38+i*.28,rr=u+.28;const col=i%2?'#d4c49f':'#667951';
      face(c,[[u,Y+.02,1.40],[rr,Y+.02,1.40],[rr,Y+.65,1.16],[u,Y+.65,1.16]],col,'#8b8160');
      face(c,[[u,Y+.65,1.16],[rr,Y+.65,1.16],[rr-.04,Y+.65,1.01],[u+.04,Y+.65,1.01]],col);
    }
    for(const u of [L+.38,L+2.3])edge(c,[[u,Y+.59,0],[u,Y+.59,1.2]],'#695842',1.6);
  }
  if(kind==='inn'||kind==='bank'||kind==='weaver'){
    const y=Y+.13,x=X-.20;edge(c,[[x,y,1.62],[x,y+.55,1.62]],'#483a29',2);
    const [px,py]=P(x,y+.45,1.62);line(c,[[px-3,py],[px-3,py+3],[px+3,py+3],[px+3,py]],'#594b36');
    poly(c,[[px-5,py+3],[px+4,py+3],[px+4,py+10],[px,py+13],[px-5,py+11]],kind==='inn'?'#6b783d':'#855746','#55432e');rect(c,px-2,py+6,4,2,'#e7cc87');
  }
}
function tree(c,r,pine=false,old=false){
  const h=old?42:29+r()*10, spread=old?22:14+r()*4;
  shadow(c,0,0,spread*.9,6);poly(c,[[-4,1],[-2,-h*.61],[2,-h*.68],[3,-4],[8,0],[3,0],[0,-2],[-5,2]],'#594a33');
  line(c,[[-1,-2],[0,-h*.48],[-8,-h*.72]],'#847153',2);line(c,[[1,-h*.38],[7,-h*.62],[9,-h*.74]],'#544834',2);
  if(pine){
    for(let i=0;i<4;i++){const cy=-4-i*h*.16,s=spread*(1-i*.19);poly(c,[[-s,cy-3],[-s*.57,cy-6],[-s*.32,cy-10],[0,cy-h*.48],[s*.57,cy-8],[s,cy-1],[s*.43,cy+1],[s*.15,cy+2],[-s*.4,cy+1]],i%2?'#465b43':'#3c543e');poly(c,[[-s,cy-3],[-s*.4,cy-8],[0,cy-h*.48],[-s*.09,cy-6],[-s*.45,cy-4]],'#64754e');}
  } else {
    const clusters=[];for(let i=0;i<22;i++){const ang=r()*Math.PI*2,rad=Math.sqrt(r());clusters.push({x:Math.cos(ang)*spread*.77*rad,y:-h*.84+Math.sin(ang)*spread*.72*rad,s:4+r()*4});} clusters.sort((a,b)=>a.y-b.y);
    const pal=['#3c5136','#4b6339','#607444','#72844b','#829153'];
    oval(c,0,-h*.84,spread*.88,spread*.68,'#3c5136');
    for(const v of clusters){const shade=Math.min(3,Math.max(0,Math.round((1-(v.x+v.y+h*.84)/spread)*1.7)));oval(c,v.x,v.y,v.s,v.s*.7,pal[shade]);oval(c,v.x-1,v.y-2,v.s*.78,v.s*.44,pal[shade+1]);
      for(let j=0;j<5;j++)rect(c,v.x+(r()-.5)*v.s*1.4,v.y-2+(r()-.5)*v.s*.65,1+r()*2,1,r()>.3?pal[shade+1]:'#a2a267');}
  }
}
function barrel(c,x,y,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);oval(c,0,0,5,2,'#493b2b');poly(c,[[-4,-9],[-5,-6],[-4,0],[3,1],[5,-1],[5,-7],[3,-10]],'#92643b','#5a4631');rect(c,-2,-8,1,8,'#bd8d51');rect(c,2,-8,1,8,'#6a4f35');
  for(const v of [-7,-2])line(c,[[-4,v],[0,v+1],[4,v]],'#514e40',1.5);oval(c,0,-9,4.6,1.8,'#bb8b51');line(c,[[-2,-10],[3,-9]],'#7c5b39');c.restore();
}
function crates(c){box(c,-.4,-.14,0,.64,.53,.52,'#a17f4b','#644f35');for(let i=0;i<3;i++)edge(c,[[-.4,.39,.12+i*.15],[.24,.39,.12+i*.15]],'#554834',.7);edge(c,[[-.37,.40,.47],[.22,.40,.08]],'#bd9860',2);box(c,.16,-.37,0,.37,.4,.36,'#b48e52','#63533a');}
function rocks(c,r,ore=false){shadow(c,0,0,12,4);for(let i=0;i<6;i++){const x=(r()-.5)*19,y=(r()-.5)*6,s=3+r()*5;poly(c,[[x-s,y],[x-s*.6,y-s],[x+s*.3,y-s*1.2],[x+s,y-s*.35],[x+s*.4,y+2]],'#737b73','#555e55');poly(c,[[x-s*.6,y-s],[x+s*.3,y-s*1.2],[x+s*.5,y-s*.77],[x-s*.25,y-s*.57]],'#a7aaa0');if(ore)line(c,[[x-s*.45,y-s*.25],[x-s*.2,y-s*.5],[x+s*.25,y-s*.65]],'#c2966b',2);}}
function boat(c,variant){
  const hull=[[-.33,-1.48,.11],[.26,-1.15,.15],[.48,-.62,.15],[.51,.55,.12],[.32,1.24,.15],[0,1.57,.18],[-.34,.96,.13],[-.44,-.55,.13]];
  face(c,hull.map(([x,y,z])=>[x+.03,y+.07,z-.16]),'#223e3b');face(c,hull,'#674d36','#433c2f');
  face(c,hull.map(([x,y,z])=>[x*.80,y*.92,z+.08]),'#b39763','#4e4130');
  for(let i=-1;i<1.3;i+=.29)edge(c,[[-.32,i,.20],[.29,i,.20]],'#7e694d',1);
  edge(c,[[0,0,.23],[0,0,2.7]],'#65553a',2);edge(c,[[0,.64,2.48],[0,-.64,2.31]],'#7d6a49',2);
  if(variant!==1){face(c,[[0,.58,2.48],[0,-.61,2.33],[.10,-.65,1.22],[.17,-.09,1.16],[.13,.66,1.36]],variant===2?'#ba9667':'#d7c8a1','#938363');
    for(let i=0;i<3;i++)edge(c,[[0,-.52+i*.4,2.34+i*.055],[.13,-.55+i*.4,1.2+i*.03]],'#b2a17e',.7);}
  for(const y of [-1.2,1.23])edge(c,[[0,0,2.55],[0,y,.22]],'#8c8870',.8);
  const [x,y]=P(0,0,2.72);poly(c,[[x,y],[x+7,y+2],[x,y+4]],'#a45742');
}
function human(c,kind,r,color,ghost=false,step=0){
  const pal={player:'#536e71',vendor:'#9e6444',healer:'#c4b694',banker:'#685276',trainer:'#737c79',skeleton:'#b8af92',peer:'#656d99'};
  const cloth=/^#[a-f0-9]{6}$/i.test(color||'')?color:pal[kind]||pal.player;
  shadow(c,0,0,6,2.4);if(ghost)c.globalAlpha=.60;
  const sh=blend(cloth,'#182d26',.50),hi=blend(cloth,'#f4d29a',.38),skin=kind==='skeleton'?'#d5c59e':'#d3a174', dark='#42382b';
  poly(c,[[-3,-10],[-1,-9],[-1+step,-1],[-4+step,1],[-5+step,0]],'#514b3c',dark);
  poly(c,[[0,-10],[4,-10],[3-step,-2],[1-step,0],[-1-step,-1]],'#554d40',dark);
  rect(c,-5+step,-1,4,2,'#443629');rect(c,1-step,-2,4,2,'#46392f');
  poly(c,[[-4,-20],[-1,-19],[3,-18],[5,-10],[4,-6],[-5,-7],[-6,-11]],sh,dark);
  poly(c,[[-4,-19],[0,-18],[3,-18],[3,-12],[4,-9],[0,-8],[-4,-9],[-3,-13]],cloth);
  line(c,[[-2,-18],[-2,-15],[-1,-14]],hi,2);line(c,[[-4,-10],[0,-9],[4,-10]],'#66513b',2);rect(c,0,-10,2,1,'#d0b576');
  poly(c,[[-5,-19],[-3,-17],[-4,-13],[-6,-11],[-7,-12]],blend(cloth,'#ecce96',.2),dark);rect(c,-7,-13,2,3,skin);
  poly(c,[[2,-18],[4,-19],[6,-17],[6,-14],[4,-12],[3,-14]],cloth,dark);rect(c,5,-14,2,3,skin);
  rect(c,-1,-22,3,4,'#ad7e57');poly(c,[[-3,-25],[-1,-27],[3,-26],[4,-24],[3,-21],[1,-20],[-2,-21]],skin,dark);rect(c,2,-24,1,1,dark);rect(c,2,-22,2,1,'#a87d55');
  if(kind==='trainer'||kind==='player'||kind==='peer'){
    poly(c,[[-4,-24],[-3,-27],[0,-29],[3,-27],[4,-25],[1,-25],[-2,-23]],kind==='trainer'?'#898f86':'#6c5744',dark);
    if(kind==='trainer'){line(c,[[-3,-25],[-1,-28],[1,-28]],'#c9cec0');poly(c,[[-8,-18],[-5,-19],[-3,-16],[-4,-10],[-7,-9],[-9,-13]],'#7e8270','#4a5146');edge(c,[[.33,0,.63],[.51,0,1.45]],'#c4c9b5',1.6);}
    else {line(c,[[-3,-20],[1,-17],[3,-13]],'#b89a60',1.6);poly(c,[[-5,-17],[-4,-12],[-6,-7],[-7,-8]],sh);}
  } else if(kind==='healer'){poly(c,[[-4,-22],[-4,-26],[-1,-29],[3,-27],[4,-24],[1,-25],[0,-23],[-2,-22]],'#c5bfa3','#8c896e');line(c,[[6,-1],[7,-23]],'#826a44',1.6);}
  else if(kind==='skeleton'){rect(c,-2,-25,2,2,dark);rect(c,2,-25,2,2,dark);for(let j=0;j<3;j++)line(c,[[-3,-17+j*2],[0,-15+j*2],[3,-16+j*2]],'#dfccb0');}
  else poly(c,[[-4,-24],[-3,-27],[0,-28],[3,-27],[4,-25],[1,-26],[-2,-24]],'#6d5942',dark);
}
function animal(c,species,r){
  const sheep=species==='sheep',rat=species==='rat',sz=rat?.55:1;
  c.save();c.scale(sz,sz);shadow(c,0,0,9,3);const hide=sheep?'#c7bea2':rat?'#705d4d':'#788079';
  if(rat)line(c,[[-6,-4],[-11,-2],[-16,-3],[-18,-5]],'#9e8571',1.7);
  else if(!sheep)poly(c,[[-6,-9],[-14,-7],[-16,-9],[-12,-11],[-6,-12]],'#56645c','#4f564b');
  for(const x of [-5,-2,4,7])line(c,[[x,-8],[x-1,-1]],'#595b4d',2);
  oval(c,0,-9,9,5,hide);oval(c,-2,-11,6,3,blend(hide,'#dbccb0',.25));
  if(sheep)for(let i=0;i<10;i++)oval(c,(r()-.5)*14,-10+(r()-.5)*6,2.6,2.2,'#d9d0b4');
  poly(c,[[5,-13],[6,-17],[8,-15],[10,-16],[11,-13],[14,-11],[12,-9],[7,-9]],sheep?'#686559':hide,'#57574b');rect(c,10,-13,1,1,'#211f1a');rect(c,13,-11,2,1,'#282b24');c.restore();
}
function stall(c,variant){
  const colors=['#ae654c','#4e7d76','#ae9154'];shadow(c,0,0,15,5);box(c,-.65,-.28,0,1.22,.67,.46,'#9c7644','#5d4c35');
  for(const u of [-.59,.54])for(const v of [-.24,.33])edge(c,[[u,v,0],[u,v,1.35]],'#695137',2);
  for(let i=0;i<7;i++){const a=-.71+i*.21;const col=i%2?'#d4bf90':colors[variant%3];
    face(c,[[a,-.39,1.31],[a+.21,-.39,1.31],[a+.21,0,1.54],[a,0,1.54]],blend(col,'#e5d3a2',.15));
    face(c,[[a,0,1.54],[a+.21,0,1.54],[a+.21,.53,1.19],[a,.53,1.19]],col);
    face(c,[[a,.53,1.19],[a+.21,.53,1.19],[a+.21,.53,1.04],[a+.105,.53,.99],[a,.53,1.04]],blend(col,'#4d4333',.2));
  }
  for(let i=0;i<12;i++){const [x,y]=P(-.41+(i%5)*.18,.24-Math.floor(i/5)*.12,.51);oval(c,x,y,1.7,1.2,['#ab7541','#a8513e','#96874c'][i%3]);}
}
function lamp(c){shadow(c,0,0,4,2);box(c,-.12,-.12,0,.24,.24,.2,'#9b977d');line(c,[[0,0],[0,-23]],'#524c39',2);line(c,[[0,-22],[2,-25],[6,-25],[7,-23]],'#514d3c',1.6);
  rect(c,4,-22,6,7,'#484b3c');rect(c,5,-21,4,4,'#f2cd83');rect(c,6,-20,2,2,'#ffe5ad');poly(c,[[3,-22],[7,-25],[11,-22]],'#5f6250');}
function propSprite(c,k,v,r){
  switch(k){
    case 'oak':case 'tree':case 'pine':tree(c,r,k==='pine',k==='tree');break;
    case 'barrels':barrel(c,3,-2);barrel(c,-3,1,.8);break;
    case 'bollard':box(c,-.09,-.09,0,.18,.18,.40,'#9d8866');break;
    case 'crates':crates(c);break;
    case 'boat':boat(c,v);break;
    case 'lighthouse':{
      oval(c,0,1,13,5,'#707969');
      for(let i=0;i<12;i++){
        const z=-i*3,wide=9-i*.32,shade=i>5&&i<8?'#996d55':'#b2ac95';
        poly(c,[[-wide,z],[-wide+.3,z-3],[0,z-2],[0,z+1]],shade);poly(c,[[0,z+1],[0,z-2],[wide-.3,z-4],[wide,z-1]],blend(shade,'#364739',.30));
        if(i%3===0)rect(c,-2,z-1,2,1,'#7c7e6a');}
      rect(c,-2,-30,3,5,'#666f60');rect(c,-2,-15,3,6,'#747765');rect(c,-3,-7,4,7,'#6e6853');
      oval(c,0,-36,7,2.3,'#665f4e');rect(c,-5,-44,10,7,'#8d8666');rect(c,-4,-43,8,5,'#f4d998');rect(c,0,-43,1,7,'#626754');
      poly(c,[[-8,-45],[0,-52],[8,-45],[1,-43]],'#667768','#505f53');rect(c,0,-55,1,4,'#a88e58');break;}
    case 'mooring':{
      box(c,-.14,-.14,0,.27,.27,.76,'#ac8c5d','#62563e');const [x,y]=P(0,0,1.07);
      poly(c,[[x-6,y-2],[x+5,y-4],[x+5,y+4],[x-6,y+6]],'#606e57','#464e40');
      line(c,[[x-4,y+2],[x-2,y+3],[x+2,y+2],[x+4,y]],'#dcc99b',1.4);line(c,[[x,y-2],[x,y+2]],'#dcc99b');break;}
    case 'skiff':{
      // A narrow clinker hull, benches and a long oar leave the helmsman visible.
      const rim=[[-.06,-1.15,.12],[.26,-.72,.13],[.32,.50,.13],[.13,.94,.13],[-.13,1.08,.18],[-.33,.50,.14],[-.31,-.64,.12]];
      face(c,rim.map(([x,y,z])=>[x+.05,y+.04,z-.12]),'#365a54');face(c,rim,'#b28d56','#5e5039');face(c,rim.map(([x,y,z])=>[x*.76,y*.89,z+.015]),'#735c3e');
      for(const y of [-.54,.02,.53])face(c,[[-.25,y,.17],[.26,y,.17],[.25,y+.13,.17],[-.25,y+.13,.17]],'#b7a078','#73644c');
      c.save();c.translate(1,-3);c.scale(.76,.76);human(c,'player',r,'#677c72',false,0);c.restore();
      edge(c,[[-.52,.48,-.03],[.53,-.46,.67]],'#c5a575',1.8);edge(c,[[-.52,.48,-.03],[-.65,.61,-.03]],'#9d8057',2.7);break;}
    case 'cart':for(const x of [-7,5]){oval(c,x,-4,3,4,'#4b4333');oval(c,x,-4,1.7,2.7,'#9c814f');}box(c,-.4,-.28,.29,.9,.54,.39,'#b18d53','#594c36');edge(c,[[.4,.22,.30],[1.02,.22,.19]],'#8e744a',1.8);break;
    case 'stall':stall(c,v);break;
    case 'lamp':lamp(c);break;
    case 'well':{
      oval(c,0,-.5,10,4.5,'#656755');for(let row=0;row<3;row++)for(let i=0;i<11;i++){const a=(i+row*.45)*Math.PI*2/11;const x=Math.cos(a)*8,y=Math.sin(a)*3-1-row*2.4;rect(c,x-2,y-1,5,2.6,blend('#a8ab8b','#5c6555',r()*.45));}
      oval(c,0,-7.5,6.4,2.3,'#32413b');for(const i of [-7,7])line(c,[[i,-7],[i,-22]],'#79603d',2);
      poly(c,[[-12,-21],[-5,-28],[11,-25],[6,-18]],'#8c5c40','#5b4935');poly(c,[[-5,-28],[1,-30],[14,-25],[11,-25]],'#ae7851');line(c,[[1,-22],[1,-9]],'#b5a47c');break;}
    case 'flowers':case 'bush':{const n=k==='bush'?22:8;for(let i=0;i<n;i++){const x=(r()-.5)*15,y=(r()-.5)*5;oval(c,x,y-2,2.3,2.1,r()>.5?'#6b7a42':'#50673d');if(i%2===0)rect(c,x,y-4,1.5,1.5,k==='bush'?'#9ca35f':['#d0b16b','#c39882','#c0b9a0'][i%3]);}break;}
    case 'boulder':case 'rubble':case 'ore':rocks(c,r,k==='ore');break;
    case 'fence':for(const x of [-.45,.45])box(c,x,0,0,.10,.1,.63,'#a18c64','#756e50');for(const z of [.24,.51])edge(c,[[-.45,.07,z],[.5,.07,z]],'#9a8762',2);break;
    case 'grave':box(c,-.23,-.1,0,.43,.22,.63,'#8d9585','#616d5f');edge(c,[[0,.14,.16],[0,.14,.48]],'#647369');edge(c,[[-.1,.14,.37],[.1,.14,.37]],'#647369');break;
    case 'ruin':for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)box(c,-.53+i*.38+j*.1,-.19,j*.24,.36,.36,.22,blend('#a8a58a','#596457',r()*.3),'#697060');break;
    case 'vault-wall':{
      for(let row=0;row<4;row++)for(let i=0;i<3;i++){
        const a=-.50+i*.34,z=row*.21,col=blend('#929785','#414e45',r()*.40);
        if(v%2)box(c,-.13,a,z,.26,.32,.20,col,'#5f685a');else box(c,a,-.13,z,.32,.26,.20,col,'#5f685a');}
      break;}
    case 'brazier':{box(c,-.16,-.16,0,.32,.32,.67,'#7b7a64','#4d5549');oval(c,0,-12,5,2.2,'#5e5341');
      for(let i=0;i<7;i++){const x=(r()-.5)*6;poly(c,[[x-2,-12],[x+1,-14-r()*7],[x+1,-12]],i%2?'#ecb360':'#cf8a46');}
      break;}
    case 'sarcophagus':{box(c,-.52,-.25,0,1.04,.5,.23,'#898e7e','#586459');box(c,-.46,-.22,.23,.93,.43,.33,'#979c89');box(c,-.53,-.26,.56,1.06,.54,.12,'#b3b4a0','#737b6a');
      const [x,y]=P(-.28,0,.72);oval(c,x,y,2.1,1.5,'#8b9583');edge(c,[[-.17,0,.7],[.37,0,.7]],'#8b9583',1.8);break;}
    case 'arch':{for(const x of [-.62,.62]){
      box(c,x-.15,-.18,0,.29,.36,.20,'#a8ac99');box(c,x-.09,-.13,.20,.18,.27,1.15,'#929989','#657267');box(c,x-.16,-.16,1.35,.31,.33,.18,'#afb39f');}
      const a=P(-.62,0,1.5),b=P(.62,0,1.5),peak=P(0,0,2.0);
      line(c,[a,[peak[0]-4,peak[1]+1],peak,[peak[0]+3,peak[1]+2],b],'#899382',4);break;}
    case 'quarry-beam':{box(c,-.24,-.13,0,.18,.22,1.0,'#897957','#625c45');edge(c,[[-.27,.02,1],[.49,.02,1]],'#927c54',2.8);edge(c,[[-.17,.02,.49],[.28,.02,1]],'#786a4d',2);break;}
    case 'sentinel':{
      shadow(c,0,0,12,3.5);for(const x of [-5,3]){rect(c,x-1,-8,5,8,'#4b514b');rect(c,x-3,-2,8,3,'#5b5f51');rect(c,x,-8,2,5,'#9c8559');}
      poly(c,[[-9,-26],[-4,-29],[5,-28],[10,-22],[7,-12],[3,-8],[-6,-9],[-9,-16]],'#627068','#3d4843');
      for(const side of [-1,1]){poly(c,[[side*4,-27],[side*10,-28],[side*14,-23],[side*12,-19],[side*8,-19]],'#838573','#444e45');line(c,[[side*13,-20],[side*14,-12],[side*12,-9]],'#59655c',4);line(c,[[side*9,-25],[side*12,-23]],'#ae955f',2);}
      poly(c,[[-5,-33],[-2,-36],[4,-34],[6,-31],[3,-27],[-3,-28]],'#858b79','#4b554c');line(c,[[-2,-31],[3,-31]],'#a1ccad',2);
      poly(c,[[-6,-23],[0,-26],[7,-22],[4,-16],[0,-13],[-5,-17]],'#9d885b','#544e3c');poly(c,[[-3,-21],[1,-23],[4,-20],[1,-15],[-2,-16]],'#6a9e8e','#465c53');line(c,[[-1,-20],[1,-21],[1,-18]],'#bde0c2',1.5);break;}
    case 'chest':box(c,-.36,-.22,.02,.72,.45,.44,'#aa824d','#544c35');for(const x of [-.22,.21])box(c,x,-.22,.03,.055,.46,.47,'#c2aa67');break;
    case 'forge':box(c,-.45,-.31,0,.9,.7,.51,'#898b77','#5d6251');oval(c,0,-9,6,3,'#75452b');for(let i=0;i<8;i++){const x=(r()-.5)*8,y=-9+r()*2;poly(c,[[x-2,y],[x,y-4-r()*4],[x+2,y]],i%2?'#e2a14f':'#f0c777');}break;
    case 'shrine':box(c,-.44,-.44,0,.88,.88,.22,'#a1a192');box(c,-.22,-.22,.22,.44,.44,.93,'#acac92','#737668');poly(c,[[0,-18],[-5,-25],[0,-33],[4,-25]],'#7eac9a','#607c70');break;
    case 'loom':for(const x of [-.40,.40])box(c,x,.02,0,.10,.13,1.0,'#a28153');for(const z of [.2,.92])edge(c,[[-.35,.06,z],[.45,.06,z]],'#a38352',2);for(let i=0;i<10;i++){const x=-.29+i*.068;edge(c,[[x,.07,.22],[x,.07,.89]],i%3?'#c0a77d':'#ac816b');}break;
    case 'fish':{barrel(c,-5,-2,.62);line(c,[[0,-2],[7,-12],[12,-14]],'#b3a37b');line(c,[[12,-14],[13,0]],'#b4b1a2',.7);break;}
    case 'corpse':poly(c,[[-9,0],[-5,-3],[2,-4],[8,-1],[6,2],[1,1],[-4,3]],'#736650','#554e3d');break;
  }
}
export function artFor(kind,variant=0,opts={}) {
  const key=kind==='building'?`${kind}.${opts.kind}.${opts.roof}.${opts.w}.${opts.d}`:`${kind}.${variant}.${opts.color||''}.${Number(!!opts.ghost)}.${opts.step||0}.${opts.weapon||''}.${opts.shield||''}.${opts.armor||''}`;
  if(sprites.has(key))return sprites.get(key);
  const cn=document.createElement('canvas');cn.width=kind==='building'||kind==='house'?194:84;cn.height=kind==='building'||kind==='house'?154:96;
  const ax=Math.floor(cn.width/2),ay=cn.height-(kind==='building'?18:20),c=cn.getContext('2d'),r=random(variant*53+65);c.translate(ax,ay);c.lineJoin='round';
  if(kind==='building')building(c,opts,r);
  else if(kind==='house')building(c,{w:2,d:2,kind:'cottage',roof:'russet'},r);
  else if(['player','peer','vendor','healer','banker','trainer','skeleton'].includes(kind))human(c,kind,r,opts.color,opts.ghost,opts.step||0);
  else if(['sheep','rat','wolf'].includes(kind))animal(c,kind,r);
  else propSprite(c,kind,variant,r);
  if(kind==='player'&&!opts.ghost){
    if(opts.weapon==='staff'){line(c,[[7,1],[9,-23],[12,-26]],'#6e5235',2);line(c,[[8,-13],[10,-24]],'#b99559');oval(c,12,-26,2,2,'#80a89b');}
    if(opts.weapon==='bow'){line(c,[[6,-22],[9,-20],[10,-14],[9,-9],[5,-5]],'#a58655',1.6);line(c,[[6,-22],[5,-5]],'#b9b09a',.65);}
    if(opts.weapon==='sword'||opts.weapon==='dagger'){line(c,[[5,-11],[8,-17]],'#766441',1.6);line(c,[[6,-17],[10,-15]],'#b09d70',1.6);line(c,[[8,-17],[opts.weapon==='sword'?13:10,opts.weapon==='sword'?-27:-22]],'#d2d5c8',1.6);}
    if(opts.shield){oval(c,-5,-13,4.0,4.8,'#565d50');oval(c,-5,-13,3.1,3.9,'#a48856');oval(c,-5,-13,1.25,1.7,'#d0bd89');}
    if(opts.armor==='mail')for(let yy=-17;yy<-11;yy+=2)for(let xx=-2;xx<3;xx+=2)rect(c,xx,yy,1,1,'#b7b7a4');
  }
  const spr={image:cn,ax,ay}; sprites.set(key,spr);return spr;
}
const palettes={cobble:['#928d72','#9c9479','#938c73','#968c73'],grass:['#788653','#74814e','#788352','#7f8958'],moss:['#64794a','#63764b','#6c7b4e','#6e7e51'],sand:['#ada27a','#b1a67e','#ac9f76','#b0a17a'],dock:['#947c56','#8b7452','#9b855f','#94815b'],water:['#477773','#437572','#447776','#477a77'],shale:['#858675','#7c8170','#888978','#8a8977'],crypt:['#747a69','#737768','#797c69','#787c6b'],dirt:['#a1966d','#a1936b','#a49970','#9e946f']};
export function terrainSprite(type,variant) {
  const key=type+'.'+variant;if(tiles.has(key))return tiles.get(key);
  const cn=document.createElement('canvas');cn.width=HW*2+2;cn.height=Math.ceil(HH*2)+2;const c=cn.getContext('2d');c.translate(HW+1,HH+1);const rand=random(variant*711+type.length*31);
  const base=palettes[type][variant%4]; const pts=[[-HW-.6,0],[0,-HH-.6],[HW+.6,0],[0,HH+.6]];poly(c,pts,base);c.clip();
  if(type==='cobble'||type==='crypt'){
    for(let j=-4;j<=3;j++) for(let i=-4;i<=4;i++){
      const x=i*6+(j%2)*3+rand(),y=j*3.5+rand()*.55,w=4.0+rand()*1.2,h=2+rand()*.5;
      const stone=blend(base,rand()<.35?'#555c4e':'#d0c2a2',.08+rand()*.27);
      poly(c,[[x+.7,y],[x+w-.5,y],[x+w,y+.6],[x+w-.5,y+h],[x+.3,y+h],[x,y+.6]],stone);
      rect(c,x+1,y,w-1,.65,blend(stone,'#ded1af',.18));}
  }else if(type==='dock'){
    for(let j=-3;j<=3;j++){let a=j*.23;edge(c,[[a,-1.1,0],[a,1.1,0]],'#625b44',1);edge(c,[[a+.05,-1.1,0],[a+.05,1.1,0]],'#afa077',.85);}
    for(let i=0;i<11;i++)rect(c,rand()*36-18,rand()*18-9,1,1,'#695e45');
  }else if(type==='water'){
    for(let i=0;i<10;i++){const x=rand()*38-20,y=rand()*18-8;line(c,[[x,y],[x+2,y-1],[x+4+rand()*5,y-.6]],rand()>.6?'#73928a':'#547e76',.85);}
  }else{
    for(let i=0;i<96;i++){const x=rand()*36-18,y=rand()*20-10,n=rand();rect(c,x,y,1+rand()*2,1,blend(base,n>.6?'#ddcc91':'#3e5738',rand()*.38));}
    if(type==='grass'||type==='moss')for(let i=0;i<3;i++){const x=rand()*32-16,y=rand()*16-8;line(c,[[x-1,y-1],[x,y],[x+1,y-2]],'#6a7848',.8);}
  }
  tiles.set(key,cn);return cn;
}
