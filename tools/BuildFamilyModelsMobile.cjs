/* BA CHA CON original procedural game assets. Node 18+, no packages.
Usage: node BuildFamilyModels.cjs [output-directory]
One skinned mesh/material per character; glTF Y-up +Z front; metres. */
const fs=require('fs'), path=require('path');
const OUT=process.argv[2]||path.join(__dirname,'BA_CHA_CON_Models');fs.mkdirSync(OUT,{recursive:true});
const PI=Math.PI, sin=Math.sin,cos=Math.cos,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,s)=>a.map(x=>x*s), norm=(a)=>mul(a,1/(Math.hypot(...a)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const C=(hex)=>hex.match(/.{2}/g).map(x=>{let v=parseInt(x,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
const colors={skin:C('E8AB79'),shadow:C('CE825C'),blush:C('D98C76'),hair:C('322822'),hairlight:C('46352A'),iris:C('69452F'),pupil:C('241D1A'),white:C('FFF9EA'),shirt:C('F4EDE1'),shirtDark:C('D8CBBB'),navy:C('313B50'),navyDark:C('252C3A'),beige:C('C4A57E'),beigeDark:C('A88861'),coral:C('BD7157'),brown:C('75503B'),sole:C('D7C9B7'),glasses:C('51483F'),metal:C('B6A18A'),black:C('34292A'),lip:C('A55B49'),mouth:C('512D28')};
const profiles=[
{id:'ba',name:'Ba Rô',H:1.78,head:.245,faceWidth:.111,body:.104,hips:.50,style:'father',p:C('313B50'),shoe:colors.brown,skin:C('E4A777')},
{id:'me',name:'Mẹ Nhi',H:1.655,head:.253,faceWidth:.114,body:.097,hips:.49,style:'mother',p:colors.beige,shoe:colors.coral,skin:C('F0B484')},
{id:'anh',name:'Cu Game',H:1.51,head:.277,faceWidth:.118,body:.093,hips:.475,style:'teen',p:colors.navy,shoe:colors.white,skin:C('EDB182')},
{id:'ut',name:'Tony',H:1.157,head:.325,faceWidth:.139,body:.104,hips:.425,style:'child',p:colors.navy,shoe:colors.white,skin:C('F1B986')}
];
class Builder{
constructor(p){this.p=p;this.v=[];this.col=[];this.w=[];this.j=[];this.idx=[];this.b=[];}
bone(name,pos,parent=-1){this.b.push({name,pos,parent});return this.b.length-1;}
vertex(pos,c,bone){let idx=this.v.length/3;this.v.push(...pos.map(x=>x*this.p.H));this.col.push(...c);let w=typeof bone==='number'?[[bone,1]]:bone;let js=[0,0,0,0],ws=[0,0,0,0];w.forEach(([j,v],i)=>{js[i]=j;ws[i]=v});this.j.push(...js);this.w.push(...ws);return idx;}
tri(a,b,c){this.idx.push(a,b,c);}
rings(rows,segments,paint,weights){segments=segments>=36?28:segments>=24?16:segments>=18?12:Math.min(12,segments);let k=this.v.length/3;rows.forEach((r,i)=>{let [y,rx,rz,cx=0,cz=0]=r;for(let j=0;j<segments;j++){let t=2*PI*j/segments;this.vertex([cx+rx*cos(t),y,cz+rz*sin(t)],typeof paint==='function'?paint(i,j,t):paint,typeof weights==='function'?weights(i):weights)}});
for(let i=0;i<rows.length-1;i++)for(let j=0;j<segments;j++){let a=k+i*segments+j,b=k+i*segments+(j+1)%segments,c=a+segments,d=b+segments;this.tri(a,c,b);this.tri(b,c,d);}
let r0=rows[0],r1=rows.at(-1);let c0=this.vertex([r0[3]||0,r0[0],r0[4]||0],typeof paint==='function'?paint(0,0,0):paint,typeof weights==='function'?weights(0):weights);let c1=this.vertex([r1[3]||0,r1[0],r1[4]||0],typeof paint==='function'?paint(rows.length-1,0,0):paint,typeof weights==='function'?weights(rows.length-1):weights);
for(let j=0;j<segments;j++){let a=k+j,b=k+(j+1)%segments;this.tri(c0,a,b);this.tri(c1,b+(rows.length-1)*segments,a+(rows.length-1)*segments);}
}
ell(center,scale,paint,bone,seg=16,lat=9,rot=0){const sz=Math.max(...scale);seg=Math.max(6,Math.round(seg*(sz<.015?.55:sz<.045?.67:.75)/2)*2);lat=Math.max(4,Math.round(lat*(sz<.015?.55:.70)));let k=this.v.length/3;for(let i=0;i<=lat;i++){let a=-PI/2+PI*i/lat,r=Math.max(.0005,cos(a));for(let j=0;j<seg;j++){let t=2*PI*j/seg,x=scale[0]*r*cos(t),y=scale[1]*sin(a),z=scale[2]*r*sin(t);this.vertex(add(center,[x*cos(rot)-y*sin(rot),x*sin(rot)+y*cos(rot),z]),paint,bone);}}
for(let i=0;i<lat;i++)for(let j=0;j<seg;j++){let a=k+i*seg+j,b=k+i*seg+(j+1)%seg,c=a+seg,d=b+seg;this.tri(a,c,b);this.tri(b,c,d);}}
tube(rows,seg,paint,weights){seg=seg>=12?10:Math.max(5,Math.round(seg*.75));let k=this.v.length/3;for(let i=0;i<rows.length;i++){let r=rows[i],p=r[0],t=norm(sub(rows[Math.min(i+1,rows.length-1)][0],rows[Math.max(0,i-1)][0])),basis=norm(cross(t,Math.abs(t[2])>.92?[0,1,0]:[0,0,1])),front=norm(cross(basis,t));
for(let j=0;j<seg;j++){let a=2*PI*j/seg;this.vertex(add(p,add(mul(basis,r[1]*cos(a)),mul(front,(r[2]??r[1])*sin(a)))),typeof paint==='function'?paint(i,j,a):paint,typeof weights==='function'?weights(i):weights);}}
for(let i=0;i<rows.length-1;i++)for(let j=0;j<seg;j++){let a=k+i*seg+j,b=k+i*seg+(j+1)%seg,c=a+seg,d=b+seg;this.tri(a,c,b);this.tri(b,c,d);}
let a=this.vertex(rows[0][0],typeof paint==='function'?paint(0,0,0):paint,typeof weights==='function'?weights(0):weights),b=this.vertex(rows.at(-1)[0],typeof paint==='function'?paint(rows.length-1,0,0):paint,typeof weights==='function'?weights(rows.length-1):weights);
for(let j=0;j<seg;j++){let m=k+j,n=k+(j+1)%seg;this.tri(a,m,n);this.tri(b,n+(rows.length-1)*seg,m+(rows.length-1)*seg);}
}
curve(points,r,color,bone,seg=7){this.tube(points.map((p,i)=>[p,r*(i===0||i===points.length-1?.64:1)]),seg,color,bone);}
patch(points,color,bone){let a=points.map(p=>this.vertex(p,color,bone));for(let j=1;j<a.length-1;j++)this.tri(a[0],a[j],a[j+1]);}
hair(center,rx,ry,rz,style,bone){let k=this.v.length/3,N=28,M=10;for(let i=0;i<=M;i++)for(let j=0;j<N;j++){let t=2*PI*j/N,f=sin(t),front=Math.max(0,f),edge=style==='mother'?2.55-.98*front:2.25-1.20*front;edge+=.06*sin(t*3+.5)*(front>0?.7:1);if(style!=='mother')edge+=front*(style==='father'?.14+.10*sin(t*3+.6):.22+.14*sin(t*7+.8));let a=.003+(edge-.003)*i/M;
let wave=1+.012*cos(11*t+2*a)+.018*front*sin(5*t+3*a);let px=center[0]+rx*sin(a)*cos(t)*wave,py=center[1]+ry*cos(a),pz=center[2]+rz*sin(a)*sin(t)*wave;
// Bob: gently flare at lower hairline without clipping neck.
if(style==='mother'){px*=1+.12*(i/M)**2*(1-front);py-=.035*(i/M)**4*(1-front);}
this.vertex([px,py,pz],colors.hair.map((v,c)=>v+(colors.hairlight[c]-v)*(.15+.18*(.5+.5*cos(10*t+2*a)))),bone);}
for(let i=0;i<M;i++)for(let j=0;j<N;j++){let a=k+i*N+j,b=k+i*N+(j+1)%N,c=a+N,d=b+N;this.tri(a,b,c);this.tri(b,d,c);}}
}
function build(p){
const B=new Builder(p),h=p.head,top=1.0,cy=top-h*.50,chin=top-h,sy=chin-.046,hip=p.hips,waist=hip+.035,sw=p.body,child=p.style==='child',mom=p.style==='mother',teen=p.style==='teen',hw=p.faceWidth,hr=h*.515,hd=hw*.83,eyeY=cy+h*.035,eyeX=hw*.39;
let hips=B.bone('Hips',[0,hip,0]),spine=B.bone('Spine',[0,waist+.041,0],hips),neck=B.bone('Neck',[0,chin-.015,0],spine),head=B.bone('Head',[0,chin+.028,0],neck);
let leg={},arm={};
for(let s of [-1,1]){let q=s===-1?'L':'R',x=s*(child?.061:.055),kY=(hip+.05)*.48;let thigh=B.bone('Thigh_'+q,[x,hip-.01,0],hips),knee=B.bone('Shin_'+q,[x,kY,.006],thigh),foot=B.bone('Foot_'+q,[x,.058,0],knee);leg[s]={thigh,knee,foot,x,kY};
let ax=s*(sw+.012),e=[s*(sw+.047),sy-(child?.111:.126),0],w=[s*(sw+.079),sy-(child?.20:.236),.008];let upper=B.bone('UpperArm_'+q,[ax,sy,0],spine),lower=B.bone('Forearm_'+q,e,upper),hand=B.bone('Hand_'+q,w,lower);arm[s]={upper,lower,hand,a:[ax,sy,0],e,w};}
const {shirt,shirtDark,navyDark,beigeDark,white,shadow,blush,iris,pupil,lip,mouth,hair,hairlight,black}=colors, skin=p.skin, pants=p.p;
const bodyRows=[[hip+.008,sw*.88,sw*.59],[hip+.025,sw*.97,sw*.63],[waist+.02,sw*(mom?.91:1.0),sw*.65],[sy-.075,sw*.98,sw*.70],[sy-.023,sw*1.07,sw*.60],[sy+.017,sw*.83,sw*.51],[sy+.035,sw*.37,sw*.42],[sy+.038,.008,.008]];
B.rings(bodyRows,24,shirt,i=>i<2?hips:i===2?[[hips,.25],[spine,.75]]:spine);
B.rings([[hip-.077,sw*.54,sw*.42],[hip-.060,sw*.83,sw*.59],[hip-.038,sw*.96,sw*.67],[hip-.012,sw*1.01,sw*.68],[hip+.016,sw*.91,sw*.61]],24,pants,hips);
B.rings([[chin-.055,.037,.038],[chin-.037,.037,.037],[chin+.013,.04,.04]],18,skin,neck);
if(mom){B.curve([[-.047,chin-.041,.045],[-.025,chin-.048,.056],[0,chin-.054,.061],[.025,chin-.048,.056],[.047,chin-.041,.045]],.004,black,spine);}
else { // Collar wings and button placket
let cY=chin-.052;
for(let s of [-1,1])B.patch([[s*.012,cY+.023,.038],[s*.055,cY-.012,.043],[s*.032,cY-.052,.061],[s*.007,cY-.024,.060]],white,spine);
B.curve([[0,hip+.032,sw*.66],[0,hip+.10,sw*.69],[0,sy-.07,sw*.71],[0,cY-.024,.063]],.0022,shirtDark,spine,6);
for(let i=0;i<4;i++){let y=hip+.045+(sy-hip-.08)*i/3;B.ell([.004,y,sw*.704],[.0041,.0041,.0018],white,spine,10,5)}
let z=sw*.67,x=-sw*.48,y=sy-.104;B.patch([[x-.022,y-.025,z],[x+.022,y-.025,z],[x+.022,y+.025,z],[x-.022,y+.025,z]],shirtDark,spine);B.curve([[x-.021,y+.022,z+.003],[x+.021,y+.022,z+.003]],.0018,white,spine,5);
}
if(!mom){B.rings([[hip+.009,sw*.92,sw*.64],[hip+.019,sw*.92,sw*.64]],24,navyDark,hips);B.ell([0,hip+.014,sw*.642],[.011,.006,.0028],colors.metal,hips,10,5);}
for(let s of [-1,1]){
let {thigh,knee,foot,x,kY}=leg[s],r=child?.049:.043,lo=child?kY-.005:.064;
// Smooth trouser leg, broad at hip, taper at ankle. Weight bend near knee.
let rows=[[lo,r*.86,r*.76,x,0],[lo+.011,r*.90,r*.80,x,0],[child?kY+.04:kY-.042,r*.93,r*.86,x,.003],[kY,r*.96,r*.91,x,.006],[kY+.048,r*1.02,r*.98,x,.002],[hip-.117,r*1.12,r*1.05,x,0],[hip-.075,r*1.13,r*1.08,x*.98,0],[hip-.042,r*1.02,r*.99,x*.90,0],[hip-.020,r*.68,r*.71,x*.80,0]];
if(child)rows=[[lo,r*.98,r*.94,x,.003],[lo+.012,r*1.02,r*.99,x,.003],[kY+.060,r*1.07,r*1.08,x,0],[hip-.098,r*1.10,r*1.07,x,0],[hip-.068,r*1.08,r*1.08,x*.98,0],[hip-.038,r*.95,r*.98,x*.90,0],[hip-.016,r*.61,r*.68,x*.80,0]];
B.rings(rows,18,pants,i=>i===rows.length-1?[[hips,.65],[thigh,.35]]:i===rows.length-2?[[hips,.25],[thigh,.75]]:rows[i][0]<kY-.023?knee:rows[i][0]>kY+.04?thigh:[[thigh,.5],[knee,.5]]);
if(child)B.rings([[.054,.029,.029,x,0],[.10,.027,.027,x,0],[kY-.038,.036,.034,x,.004],[kY+.012,.037,.034,x,.006]],16,skin,i=>i<2?knee:[[knee,.85],[thigh,.15]]);
// rounded sneakers/loafers, flat substantial soles.
const sz=child?.058:.058,sh=child?.044:.039,ww=child?.041:.037;
B.rings([[.003,ww*.88,sz*.92,x,.025],[.009,ww,sz,x,.025],[.019,ww,sz,x,.025],[.022,ww*.96,sz*.95,x,.025]],18,mom?p.shoe:child||teen?colors.sole:colors.brown,foot);
B.rings([[.019,ww*.97,sz*.97,x,.026],[.029,ww,sz*.96,x,.025],[sh,ww*.91,sz*.84,x,.022],[sh+.009,ww*.66,sz*.55,x,.008],[.064,ww*.54,sz*.36,x,0]],18,p.shoe,foot);
if(!mom&&!child&&!teen)B.curve([[x-.021,.039,.056],[x,.044,.06],[x+.021,.039,.056]],.002,colors.sole,foot,5);
if(child||teen)for(let i=0;i<3;i++)B.curve([[x-.018,.043+i*.005,.057-i*.015],[x,.046+i*.005,.059-i*.015],[x+.018,.043+i*.005,.057-i*.015]],.0023,shirtDark,foot,5);
let {upper,lower,hand,a,e,w}=arm[s],mix=(t)=>a.map((v,i)=>v+(e[i]-v)*t),mid=(t)=>e.map((v,i)=>v+(w[i]-v)*t),sleeve=mom?.57:teen||child?.55:1.04,stop=sleeve>1?mid(.12):mix(sleeve),ar=child?.031:.029;
B.tube([[add(a,[-s*.028,.001,0]),ar*.60],[add(a,[-s*.009,0,0]),ar*.95],[mix(.16),ar*1.04],[mix(.36),ar*1.03],...(sleeve>1?[[mix(.80),ar*.94],[e,ar*.88]]:[]),[stop,ar*.89]],16,shirt,i=>sleeve>1&&i===6?[[upper,.65],[lower,.35]]:i===0?[[spine,.85],[upper,.15]]:i===1?[[spine,.32],[upper,.68]]:upper);
if(mom)B.tube([[mix(.50),ar*.93],[stop,ar*.91]],16,black,upper);
else B.tube([[sleeve>1?mid(.01):mix(.46),ar*.94],[stop,ar*.94]],16,white,upper);
let skinRows=sleeve>1?[[stop,ar*.72],[mid(.3),ar*.72],[mid(.66),ar*.60],[w,ar*.48]]:[[stop,ar*.72],[mix(.85),ar*.76],[e,ar*.73],[mid(.22),ar*.75],[mid(.66),ar*.60],[w,ar*.48]]; B.tube(skinRows,16,skin,i=>i===skinRows.length-1?[[lower,.65],[hand,.35]]:sleeve>1?lower:i<2?upper:i===2?[[upper,.5],[lower,.5]]:lower);
let hc=add(w,[s*.005,-.023,.003]);B.ell(hc,[ar*.59,.031,ar*.54],skin,hand,16,8,-s*.22);B.ell(add(hc,[-s*.015,.004,.012]),[.010,.018,.009],skin,hand,12,7,s*.45);
}
// Head: sculpted chin, cheeks, forehead, dome; smooth skin with a blended jaw.
let faceRows=[[-.98,.10,.10,.020],[-.90,.38,.45,.014],[-.73,.65,.67,.012],[-.52,.84,.85,.005],[-.30,.96,.97,0],[-.05,1,1,0],[.22,.98,.97,-.004],[.48,.87,.86,-.008],[.72,.68,.65,-.009],[.90,.40,.39,-.012],[.99,.07,.09,-.013]];
B.rings(faceRows.map(([y,x,z,c])=>[cy+y*hr,hw*x,hd*z,0,c]),36,(i,j,t)=>i<2?skin:skin,head);
for(let s of [-1,1]){B.ell([s*hw*.97,cy-h*.032,-.001],[hw*.19,h*.105,hd*.25],skin,head,16,9);B.ell([s*hw*1.033,cy-h*.035,.010],[hw*.071,h*.056,hd*.063],shadow,head,12,7);}
B.hair([0,cy+.006,-.008],hw*1.035,hr*1.035,hd*1.07,p.style,head);
// Broad sculpted hair sections integrated into the cap; distinct silhouettes.
if(mom){for(let s of [-1,1]){B.ell([s*hw*.78,cy-h*.13,-.020],[hw*.29,h*.39,hd*.65],hair,head,18,11,s*.09);}B.ell([-hw*.19,cy+h*.315,hd*.43],[hw*.76,h*.093,hd*.48],hair,head,24,12,.23);}
else { // tapered swept crown, kept inside the cap along its ends
B.ell([p.style==='father'?-hw*.20:-hw*.12,cy+h*.38,hd*.39],[hw*.76,h*.081,hd*.53],hair,head,24,12,p.style==='father'?.16:-.12);}
let ez=hd*Math.sqrt(1-(eyeX/hw)**2)-.004,eyeRX=hw*(child?.225:.205),eyeRY=h*(child?.093:.079);
for(let s of [-1,1]){let x=s*eyeX;
B.ell([x,eyeY,ez],[eyeRX,eyeRY,hd*.116],white,head,22,12);
B.ell([x+s*.001,eyeY+.0005,ez+hd*.105],[eyeRX*.53,eyeRY*.84,hd*.046],iris,head,18,10);
B.ell([x+s*.001,eyeY+.0005,ez+hd*.143],[eyeRX*.30,eyeRY*.56,hd*.021],pupil,head,16,9);
B.ell([x-.004,eyeY+eyeRY*.29,ez+hd*.165],[eyeRX*.16,eyeRY*.20,.0018],white,head,10,6);
let by=eyeY+eyeRY*1.60;B.curve([[x-eyeRX,by-.004,ez-.004],[x-eyeRX*.42,by+.006,ez+.003],[x+eyeRX*.30,by+.007,ez+.002],[x+eyeRX*.92,by-.002,ez-.003]],child?.0044:.0042,hair,head,8);
let cheekX=s*hw*.65;B.ell([cheekX,cy-h*.130,hd*.72],[hw*.14,h*.043,hd*.030],blush,head,14,7);
}
// Nose bridge, round tip and soft smile.
B.ell([0,cy-h*.034,hd*.952],[hw*.079,h*.074,hd*.16],skin,head,18,10);
B.ell([0,cy-h*.101,hd*1.05],[hw*.115,h*.044,hd*.14],skin,head,18,9);
let my=cy-h*.217,mz=hd*.915,mrx=hw*(child?.31:teen?.28:.255);
if(child||teen||mom){B.ell([0,my-.004,mz],[mrx,h*.037,hd*.046],mouth,head,20,11);B.ell([0,my+h*.006,mz+hd*.035],[mrx*.78,h*.018,.003],white,head,18,7);B.ell([0,my-h*.023,mz+hd*.030],[mrx*.55,h*.018,.0035],lip,head,18,7);}
else B.curve([[-mrx,my+.008,mz-.006],[-mrx*.56,my-.004,mz+.004],[0,my-.008,mz+.009],[mrx*.56,my-.004,mz+.004],[mrx,my+.008,mz-.006]],.0033,lip,head,8);
if(p.style==='father'||mom){let gcol=mom?colors.metal:colors.glasses,gz=ez+hd*.19,gw=eyeRX*1.22,gh=eyeRY*1.33,rr=.005;
for(let s of [-1,1]){let x=s*eyeX,pts=[];for(let i=0;i<=24;i++){let a=2*PI*i/24,c=cos(a),b=sin(a);pts.push([x+gw*Math.sign(c)*Math.abs(c)**.48,eyeY+gh*Math.sign(b)*Math.abs(b)**.48,gz-.003*Math.abs(c)]);}B.curve(pts,mom?.0026:.0032,gcol,head,7);
B.curve([[x+s*gw,eyeY+.003,gz],[s*hw*.91,eyeY+.004,hd*.55],[s*hw*1.01,eyeY-.004,.012]],mom?.0022:.0030,gcol,head,7);}
B.curve([[-eyeX+gw,eyeY+.006,gz],[0,eyeY+.011,gz+.002],[eyeX-gw,eyeY+.006,gz]],.0026,gcol,head,7);}
return B;
}
function exportGLB(B){
let P=B.p,bufs=[],views=[],acc=[],offset=0;
const pad=()=>{let n=(4-offset%4)%4;if(n){bufs.push(Buffer.alloc(n));offset+=n;}};
function accessor(arr,type,comp,options={}){pad();let bytes=comp===5126?4:comp===5123?2:4,buffer=Buffer.alloc(arr.length*bytes);for(let i=0;i<arr.length;i++)comp===5126?buffer.writeFloatLE(arr[i],i*4):comp===5123?buffer.writeUInt16LE(arr[i],i*2):buffer.writeUInt32LE(arr[i],i*4);let vi=views.length;views.push({buffer:0,byteOffset:offset,byteLength:buffer.length,...(options.target?{target:options.target}:{})});bufs.push(buffer);offset+=buffer.length;let dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type],a={bufferView:vi,componentType:comp,count:arr.length/dims,type};if(options.bounds){a.min=Array(dims).fill(Infinity);a.max=Array(dims).fill(-Infinity);arr.forEach((v,i)=>{let j=i%dims;a.min[j]=Math.min(a.min[j],v);a.max[j]=Math.max(a.max[j],v);});}acc.push(a);return acc.length-1;}
let normals=Array(B.v.length).fill(0);for(let i=0;i<B.idx.length;i+=3){let [a,b,c]=B.idx.slice(i,i+3),u=sub(B.v.slice(3*b,3*b+3),B.v.slice(3*a,3*a+3)),v=sub(B.v.slice(3*c,3*c+3),B.v.slice(3*a,3*a+3)),n=cross(u,v);for(let j of [a,b,c])for(let k=0;k<3;k++)normals[j*3+k]+=n[k];}for(let i=0;i<normals.length;i+=3){let q=norm(normals.slice(i,i+3));normals.splice(i,3,...(Math.hypot(...q)<.1?[0,1,0]:q));}
let attrs={POSITION:accessor(B.v,'VEC3',5126,{target:34962,bounds:true}),NORMAL:accessor(normals,'VEC3',5126,{target:34962}),COLOR_0:accessor(B.col,'VEC3',5126,{target:34962}),JOINTS_0:accessor(B.j,'VEC4',5123,{target:34962}),WEIGHTS_0:accessor(B.w,'VEC4',5126,{target:34962})},ix=accessor(B.idx,'SCALAR',B.v.length/3<65536?5123:5125,{target:34963});
let im=[];for(let b of B.b){let q=mul(b.pos,-P.H);im.push(1,0,0,0,0,1,0,0,0,0,1,0,...q,1);}let inverseBindMatrices=accessor(im,'MAT4',5126);
let nodes=[{name:P.name,children:[1,2]},{name:P.id+'_mesh',mesh:0,skin:0}];
B.b.forEach((b,i)=>{let t=b.parent<0?b.pos:sub(b.pos,B.b[b.parent].pos);let children=B.b.map((q,j)=>q.parent===i?j+2:-1).filter(x=>x>=0);nodes.push({name:P.id+'_'+b.name,translation:mul(t,P.H),...(children.length?{children}:{})});});
const rot=(x=0,y=0,z=0)=>{let a=x/2,b=y/2,c=z/2;return [sin(a)*cos(b)*cos(c)-cos(a)*sin(b)*sin(c),cos(a)*sin(b)*cos(c)+sin(a)*cos(b)*sin(c),cos(a)*cos(b)*sin(c)-sin(a)*sin(b)*cos(c),cos(a)*cos(b)*cos(c)+sin(a)*sin(b)*sin(c)];};
function makeAnim(name,dur,fn){let frames=24,ts=Array.from({length:frames+1},(_,i)=>i*dur/frames),input=accessor(ts,'SCALAR',5126,{bounds:true}),a={name,samplers:[],channels:[]};B.b.forEach((b,j)=>{let vals=ts.map(t=>fn(b.name,t/dur,b.pos));if(vals.some(v=>v.rotation)){let output=accessor(vals.flatMap(v=>v.rotation||[0,0,0,1]),'VEC4',5126);a.samplers.push({input,output,interpolation:'LINEAR'});a.channels.push({sampler:a.samplers.length-1,target:{node:j+2,path:'rotation'}});}
if(vals.some(v=>v.translation)){let output=accessor(vals.flatMap(v=>mul(v.translation||b.pos,P.H)),'VEC3',5126);a.samplers.push({input,output,interpolation:'LINEAR'});a.channels.push({sampler:a.samplers.length-1,target:{node:j+2,path:'translation'}});}});return a;}
const idle=makeAnim('Idle',2.8,(n,t,pos)=>{let a=2*PI*t;if(n==='Hips')return{translation:add(pos,[0,.0018*(1-cos(a)),0])};if(n==='Head')return{rotation:rot(.018*sin(a),.035*sin(a),.025*sin(a))};if(n==='Spine')return{rotation:rot(.012*sin(a),0,.009*sin(a))};if(n.startsWith('UpperArm'))return{rotation:rot(.025*sin(a),0,n.endsWith('_L')?.13:-.13)};return{};});
const walk=makeAnim('Walk',.92,(n,t,pos)=>{let a=2*PI*t,s=n.endsWith('_L')?-1:1,sw=sin(a)*s;if(n==='Hips')return{translation:add(pos,[.004*sin(a),.004*(1-cos(a*2)),0]),rotation:rot(0,.025*sin(a),.016*sin(a))};if(n.startsWith('Thigh'))return{rotation:rot(.52*sw)};if(n.startsWith('Shin'))return{rotation:rot(Math.max(0,-sw)*.60)};if(n.startsWith('Foot'))return{rotation:rot(-.12*sw)};if(n.startsWith('UpperArm'))return{rotation:rot(-.38*sw,0,s===-1?.13:-.13)};if(n.startsWith('Forearm'))return{rotation:rot(-.085-.10*Math.max(0,sw))};if(n==='Spine')return{rotation:rot(.045,.045*sin(a))};if(n==='Head')return{rotation:rot(-.025,.02*sin(a))};return{};});
const happy=makeAnim('Happy',1.3,(n,t,pos)=>{let a=2*PI*t,p=sin(PI*t);if(n==='Hips')return{translation:add(pos,[0,.012*p,0])};if(n==='Head')return{rotation:rot(-.08*p,.07*sin(a),.07*p)};if(n.startsWith('UpperArm'))return{rotation:rot(-.24*p,0,(n.endsWith('_L')?-1:1)*.36*p)};return{};});
const talk=makeAnim('Talk',1.9,(n,t,pos)=>{let a=2*PI*t;if(n==='Head')return{rotation:rot(.052*sin(a*2),.065*sin(a),.04*sin(a))};if(n==='UpperArm_R')return{rotation:rot(-.24*(1-cos(a))/2,0,-.18*sin(a))};if(n==='Forearm_R')return{rotation:rot(-.28*(1-cos(a))/2)};return{};});
let gltf={asset:{version:'2.0',generator:'BA CHA CON Family Rig Mobile v1.1'},scene:0,scenes:[{nodes:[0]}],nodes,meshes:[{name:P.id,primitives:[{attributes:attrs,indices:ix,mode:4,material:0}]}],materials:[{name:'Warm matte vertex colors',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.84},doubleSided:true}],skins:[{name:P.id+'_skeleton',joints:B.b.map((_,i)=>i+2),skeleton:2,inverseBindMatrices}],animations:[idle,walk,happy,talk],bufferViews:views,accessors:acc,buffers:[{byteLength:0}]};
pad();let dat=Buffer.concat(bufs);gltf.buffers[0].byteLength=dat.length;let j=Buffer.from(JSON.stringify(gltf)),jp=(4-j.length%4)%4,jdata=Buffer.concat([j,Buffer.alloc(jp,32)]),h=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+jdata.length+8+dat.length,8);jh.writeUInt32LE(jdata.length,0);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(dat.length,0);bh.writeUInt32LE(0x004e4942,4);let file=path.join(OUT,P.id+'.glb');fs.writeFileSync(file,Buffer.concat([h,jh,jdata,bh,dat]));return {id:P.id,displayName:P.name,filename:P.id+'.glb',heightM:P.H,vertices:B.v.length/3,triangles:B.idx.length/3,materials:1,primitives:1,joints:B.b.length,clips:['Idle','Walk','Happy','Talk'],bytes:fs.statSync(file).size};
}
let manifest=profiles.map(p=>exportGLB(build(p)));
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify({version:'1.1-mobile',unit:'meter',up:'Y',front:'+Z',models:manifest},null,2));
console.log(JSON.stringify(manifest,null,2));
