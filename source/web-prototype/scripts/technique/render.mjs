// Offline vector motion study. Units are in 480 x 330 illustration coordinates.
// Regenerate on Linux with node scripts/technique/render.mjs (ffmpeg with librsvg and x264).
import {execFileSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import guides from "./guides.json" with {type:"json"};
const out='public/technique';
mkdirSync(out,{recursive:true});
const tmp=mkdtempSync(join(tmpdir(),'tech-'));
const lime='#c7fa74',deep='#102c28',metal='#577f77',steel='#94b0a6',chalk='#ecfff8',skin='#eeab7e',shade='#ad6953',leg='#203d42',shoe='#e1e9db';
const {cos,sin,PI,atan2,hypot,sqrt,max,min}=Math;
const v=(x,y)=>[x,y],add=(a,b)=>v(a[0]+b[0],a[1]+b[1]);
const offset=(a,x,y)=>add(a,[x,y]);
const polar=(p,r,a)=>offset(p,r*cos(a),r*sin(a));
const lerp=(a,b,t)=>a+(b-a)*t, mix=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));
function joint(a,b,l1,l2,side){
 let dx=b[0]-a[0],dy=b[1]-a[1],d=hypot(dx,dy),x=(l1*l1-l2*l2+d*d)/(2*d),y=side*sqrt(max(0,l1*l1-x*x));
 return offset(a,(x*dx-y*dy)/d,(x*dy+y*dx)/d)
}
let parts=[],returning=false;
const emit=s=>parts.push(s);
function path(d,c,w=1,f='none',extra=''){emit(`<path d="${d}" stroke="${c}" fill="${f}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`)}
function line(p,q,c,w=1,extra=''){path('M'+p+'L'+q,c,w,'none',extra)}
function oval([x,y],rx,ry,c,extra=''){emit(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" ${extra}/>`)}
function dot(p,r,c){oval(p,r,r,c)}
function box(x,y,w,h,r,c){emit(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`)}
function text(x,y,size,fill,value,anchor='start',weight=600){emit(`<text x="${x}" y="${y}" font-family="DejaVu Sans" text-anchor="${anchor}" fill="${fill}" font-size="${size}" font-weight="${weight}">${value}</text>`)}
function group(x,y,a=0){emit(`<g transform="translate(${x},${y}) rotate(${a})">`)}
function end(){emit('</g>')}
function taper(a,b,r,s,c){
 const t=atan2(b[1]-a[1],b[0]-a[0])+PI/2;
 path('M'+polar(a,r,t)+'L'+polar(b,s,t)+'L'+polar(b,-s,t)+'L'+polar(a,-r,t)+'Z','none',0,c);
 dot(a,r,c);dot(b,s,c)
}
function arrow(a,b){
 if(returning)[a,b]=[b,a];
 const angle=atan2(b[1]-a[1],b[0]-a[0]);
 line(a,b,lime,1.7,'stroke-dasharray="3 4"');
 path('M'+polar(b,8,angle+2.5)+'L'+b+'L'+polar(b,8,angle-2.5),lime,2)
}
function pivot(a){dot(a,5.6,deep);dot(a,4.1,lime);dot(a,1.9,deep)}
function pulley(a){dot(a,10,metal);dot(a,7,deep);dot(a,2,steel)}
function base(x,y,w){box(x,y,w,7,3.5,metal);box(x+4,y+1,w-8,1,1,steel)}
function pad(x,y,w,h){box(x-1,y-1,w+2,h+2,6,'#89a69c');box(x,y,w,h,5,'#345653')}
function foot(a,far=false,angle=0){
 group(...a,angle);path("M-7 -4L5 -4Q8 1 17 3L21 6Q23 10 19 10H-7Q-11 9-8 2Z",'none',0,far?steel:shoe);
 line([-7,9],[20,9],far?metal:'#a3b9ab',2.6);line([1,1],[4,5],deep,1.8);line([5,2],[8,5],deep,1.8);end()
}
function legs(h,k,f,far=false,angle=0){
 taper(h,k,11,7,far?shade:skin);
 taper(k,f,6.5,4.3,far?shade:skin);
 taper(mix(k,f,.24),f,6.9,3.1,far?shade:skin);
 taper(h,mix(h,k,.58),14,10,far?'#183436':leg);
 line(mix(h,k,.18),mix(h,k,.53),far?metal:'#577675',2);
 line(mix(k,f,.78),f,far?steel:shoe,9);
 foot(f,far,angle)
}
function arm(s,e,w,far=false){
 taper(s,e,7.8,5.7,far?shade:skin);taper(e,w,5.8,3.7,far?shade:skin);
 taper(mix(e,w,.24),w,5.9,3.5,far?shade:skin);
 dot(w,5.2,far?shade:skin)
}
function torso(h,s,tilt=0,bridge=false){
 const angle=atan2(s[0]-h[0],h[1]-s[1]),len=hypot(h[0]-s[0],h[1]-s[1]);
 group(...s,angle*180/PI);
 line([-1,3],[2,-16],shade,13);
 path(`M-11 -5Q1 -12 12 -2 Q21 11 14 23 L12 ${len}L-13 ${len}Q-10 ${len-17} -14 22 Q-18 5 -11 -5Z`,'none',0,'url(#jersey)');
 path(`M-13 7Q-1 8 -5 31L-7 ${len}L-13 ${len}Q-11 38 -14 26Z`,'none',0,'#7eb858');
 line([-10,len-2],[11,len-2],leg,6);line([-8,len-8],[6,len-8],'#e2ffa5',1.5);
 if(bridge){end();group(s[0]-21,s[1]+1,-90);line([0,0],[0,21],skin,12);group(0,0)}else group(2,-20,tilt);
 path("M-8 -9Q3 -16 10 -8L11 -3L14 2L11 3L10 10Q5 14-4 8L-10 3Z",'none',0,skin);
 path("M-9 5 Q-16 -9 -6 -13 Q0 -17 11 -13 Q15 -11 11 -6L3 -7 L-2 1 Z",'none',0,'#102129');
 dot([-3,1],2.8,skin);dot([8,-2],1.1,deep);
 end();end()
}
function seated(s,h=[184,219]){
 base(135,281,96);box(170,231,12,53,4,metal);pad(147,227,70,12);
 for(const i of [1,0])legs(offset(h,6*i,0),[h[0]+65+5*i,215],[h[0]+71+11*i,277],!!i);
 torso(h,s)
}
function rack(x,y){
 box(x,y,12,285-y,3,metal);base(x-23,281,58);
 for(let i=0;i<11;i++)dot([x+6,y+22+i*10],1.5,deep);
 for(let j=0;j<7;j++)box(x-9,218+j*8,32,7,1.5,'#345450')
}
function sidePull(t,vertical){
 const s=vertical?[175,151]:[184,150],h=[186,217];
 const w=vertical?mix([211,66],[196,153],t):mix([273,165],[202,184],t);
 const o=vertical?[209,47]:[354,176];
 rack(348,43);if(vertical)base(193,41,172);
 pulley(o);line(o,offset(w,5,vertical?-6:0),steel,2.4);
 if(vertical){
  seated(s,h);box(241,208,6,75,3,metal);pad(214,198,37,12);
  arrow([256,84],[256,151]);
 }else{
  base(132,281,196);box(158,226,11,59,3,metal);pad(141,226,80,14);
  for(const i of [1,0])legs(offset(h,i*4,0),[246+6*i,205],[291+9*i,256],!!i,-12);
  line([299,281],[328,231],steel,6);torso(h,s);arrow([288,130],[232,130])
 }
 const e=joint(s,w,46,47,1);
 arm(s,e,w);line(offset(w,3,-8),offset(w,3,7),deep,4);dot(w,4,skin);
 pivot(e)
}
function front(t,id){
 const lift=id===35, press=id===32, pull=id===15;
 if(pull){rack(357,41);base(231,40,144);pulley([240,47])}
 if(press||lift){base(148,281,184);pad(210,125,60,95);box(236,222,9,62,3,metal)}
 const s=[214,151],h=[240,217];
 pad(202,223,76,11);
 for(let sign of [1,-1]){
   emit('<g transform="translate(240,0) scale('+sign+',1) translate(-240,0)">');
   if(press){line([197,168],[174,284],metal,7);dot([197,168],7,steel)}
   if(lift){line([202,151],[187,284],metal,7);dot([202,151],7,steel)}
   const f=[209,277],k=[212,226];
   taper(k,f,9,5,skin);line([209,263],f,shoe,11);foot(f,false,3);
   taper([231,214],k,14,11,leg);dot(k,9,skin);
   end()
 }
 line([240,139],[240,154],shade,17);
 path('M213 144Q225 138 231 141Q240 151 249 141Q261 138 267 144L261 185L258 212H222L218 185Z','none',0,'url(#jersey)');
 line([224,212],[256,212],leg,6);
 oval([240,125],12,15,skin);
 path('M228 125Q222 106 240 107Q257 105 252 126 L247 116Q238 120 232 116Z','none',0,deep);
 for(let i of [-1,1])dot([240+i*5,124],1,deep);
 let w,e;
 if(pull){w=mix([171,74],[171,153],t);e=joint(s,w,45,44,-1);
 line([240,45],[240,w[1]-6],chalk,2);
 line([174,w[1]],[306,w[1]],steel,6);
 line([173,w[1]],[162,w[1]+6],steel,5);line([307,w[1]],[318,w[1]+6],steel,5);
 pad(195,204,90,13);arrow([142,80],[142,150])
 }else if(press){w=mix([174,134],[202,63],t);e=joint(s,w,45,44,-1);arrow([144,124],[159,71])}
 else {e=polar(s,49,lerp(1.88,3.11,t));w=offset(e,5,7);arrow([132,189],[132,153])}
 for(let sign of [-1,1]){
  emit('<g transform="translate(240,0) scale('+sign+',1) translate(-240,0)">');
  if(press){line([197,168],w,metal,6);line(offset(w,-9,0),offset(w,9,0),steel,6)}
  if(lift){line([202,151],offset(e,-6,4),metal,6);dot(offset(e,-7,3),8,steel)}
  arm(s,e,w);
  if(lift){taper(e,offset(e,9,10),5,4,shade);dot(offset(e,10,11),5,skin);line(offset(e,-4,15),offset(e,6,11),steel,3)}
  pivot(e);end()
 }
}
function top(t,id){
 const fly=id===28,y=213;
 if(fly){box(198,184,84,79,20,metal);pad(202,180,76,16)}
 else{base(200,43,80);pulley([240,57]);}
 const s=[212,y];let w,e;
 if(fly){const a=lerp(-1.66,-3.06,t);e=polar(s,61,a);w=polar(e,57,a+.19);
  
  for(let d of [1,-1]){let pt=[240-d*37,140];line([240,74],pt,metal,5);line(pt,[240+d*(w[0]-240),w[1]],metal,5);pulley(pt)}
  base(226,69,28);arrow([159,120],[114,169]);arrow([321,120],[366,169])
 }else{
  w=mix([222,97],[204,184],t);e=joint(s,w,61,57,-1);
  const junction=offset(w,240-w[0],-19);
  line([240,58],junction,steel,2.8);
  line(w,junction,steel,5);line([480-w[0],w[1]],junction,steel,5);
  arrow([138,120],[138,186]);arrow([342,120],[342,186])
 }
 taper([214,y],[266,y],19,19,'url(#jersey)');
 for(let sign of [1,-1]){
  emit('<g transform="translate(240,0) scale('+sign+',1) translate(-240,0)">');
  arm(s,e,w);pivot(e);dot(w,5,deep);dot(w,3,steel);end()
 }
 oval([240,y-7],15,19,skin);oval([240,y-4],16,18,'#12272b');oval([240,y-7],11,10,'#213637')
}
function bodyweight(t,id){
 if(id===454){
  const f=[238,277],k=polar(f,69,lerp(-1.53,-1.10,t)),h=polar(k,70,lerp(-1.70,-3.12,t)),s=polar(h,73,lerp(-1.52,-.93,t));
  const w=polar(s,85,lerp(.27,-.04,t)),e=joint(s,w,45,42,1);
  legs(offset(h,2,-2),offset(k,9,-3),offset(f,12,-3),true);legs(h,k,f);torso(h,s,t*7);arm(s,e,w);pivot(k);arrow([164,132],[164,206])
 }else if(id===461){
  const s=[155,269],h=polar(s,90,lerp(-.03,-.49,t)),f=[300,277],k=joint(h,f,74,82,-1);
  legs(offset(h,3,0),offset(k,5,-2),offset(f,7,-2),true);legs(h,k,f);torso(h,s,t*28,true);arm(s,[195,280],[236,281]);pivot(h);
  arrow([203,226],[190,188])
 }else{
  const toes=[121,279],a=lerp(-.41,-.11,t),f=polar(toes,19,a-1.55),h=polar(f,118,a),s=polar(h,85,a),k=polar(f,60,a),w=[308,281];
  const e=joint(s,w,49,50,1);
  arm(offset(s,7,0),offset(e,9,-2),offset(w,9,-2),true);
  legs(h,k,f,false,78);torso(h,s,8);
  arm(s,e,w);line(w,offset(w,14,1),skin,8);pivot(e);arrow([382,184],[382,249])
 }
}
function draw(id,n){
 parts=[];returning=n>=86;const phase=n<26?0:n<86?1:2;
 const t=.5-.5*cos(PI*min(1,max(0,(n-20)/52),max(0,(146-n)/60)));
 const [title,sub]=guides[id],topView=id===28||id===29;
 emit('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="660" viewBox="0 0 480 330"><defs><linearGradient id="jersey" x1="0" y1="0" x2="1" y2=".4"><stop stop-color="#9ed95a"/><stop offset=".7" stop-color="#cbfa7c"/><stop offset="1" stop-color="#e0ff9c"/></linearGradient><radialGradient id="room"><stop stop-color="#295b50"/><stop offset="1" stop-color="#123830"/></radialGradient></defs>');
 box(0,0,480,330,0,'url(#room)');for(let i=0;i<20;i++)for(let j=0;j<10;j++)dot([12+i*24,58+j*24],.8,'#396258');
 if(!topView){line([61,289],[419,289],'#517469',1);oval([240,288],137,4,'#13372f')}
 text(18,26,15,chalk,title);text(461,26,13,'#b8ded0',sub,'end',400);
 if(id===19||id===16)sidePull(t,id===16);
 else if([32,35,15].includes(id))front(t,id);
 else if(topView)top(t,id);
 else bodyweight(t,id);
 const phases=['Старт','Движение','Возврат'];
 for(let j=0;j<3;j++){
  let x=20+j*148;box(x,302,141,2,1,'#55796d');text(x+70,322,13,j===phase?lime:'#c3ded3',phases[j],'middle',j===phase?700:400);
  let frac=max(0,min(1,(n-[0,26,86][j])/[26,60,64][j]));
  if(frac)box(x,302,141*frac,2,1,lime)
 }
 emit('</svg>');return parts.join('')
}
const ff=(args)=>execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y',...args]);
try{
 for(const id of Object.keys(guides).map(Number)){
  for(let i=0;i<150;i++)writeFileSync(join(tmp,String(i).padStart(3,'0')+'.svg'),draw(id,i));
  ff(['-framerate','25','-i',join(tmp,'%03d.svg'),'-an','-pix_fmt','yuv420p','-c:v','libx264','-crf','18','-threads','3','-preset','fast','-movflags','+faststart',out+'/'+id+'.mp4']);
  ff(['-i',join(tmp,'000.svg'),'-frames:v','1','-c:v','libwebp','-quality','89',out+'/'+id+'.webp']);
  console.log(id,guides[id][0])
 }
}finally{rmSync(tmp,{recursive:true,force:true})}
