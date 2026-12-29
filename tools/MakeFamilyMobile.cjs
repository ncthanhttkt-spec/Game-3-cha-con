/* BA CHA CON — original model refinement + mobile LOD.
Usage: node MakeFamilyMobile.cjs <original BuildFamilyModels.cjs> <new BuildFamilyModelsMobile.cjs>
Does not modify the original. Uses Node core only. */
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const input = process.argv[2], output = process.argv[3];
if(!input || !output) throw new Error('Usage: node MakeFamilyMobile.cjs original.cjs mobile.cjs');
if(path.resolve(input) === path.resolve(output)) throw new Error('Refusing to overwrite original');
let src = fs.readFileSync(input, 'utf8').replace(/\r\n/g,'\n');
const hash=crypto.createHash('sha256').update(src).digest('hex');
if(hash !== '1e3ccf4df62df7278f7603ea3f2d258ac52709ed32d8554b69635ebba0c9914c') throw new Error('Unknown source SHA256: '+hash);
function rep(a,b){
 const n=src.split(a).length-1;
 if(n !== 1) throw new Error('Expected exactly one occurrence: '+a+' (got '+n+')');
 src=src.replace(a,b);
}
// Large silhouette rings stay relatively smooth; tiny elements use simpler geometry.
// Preserve all joint names, weights, clips, dimensions and face landmarks.
rep('rings(rows,segments,paint,weights){let k=', 'rings(rows,segments,paint,weights){segments=segments>=36?28:segments>=24?16:segments>=18?12:Math.min(12,segments);let k=');
rep('ell(center,scale,paint,bone,seg=16,lat=9,rot=0){let k=', 'ell(center,scale,paint,bone,seg=16,lat=9,rot=0){const sz=Math.max(...scale);seg=Math.max(6,Math.round(seg*(sz<.015?.55:sz<.045?.67:.75)/2)*2);lat=Math.max(4,Math.round(lat*(sz<.015?.55:.70)));let k=');
rep('tube(rows,seg,paint,weights){let k=', 'tube(rows,seg,paint,weights){seg=seg>=12?10:Math.max(5,Math.round(seg*.75));let k=');
rep('N=40,M=14;', 'N=28,M=10;');
// Preserve the thick glasses frames but reduce curve subdivisions.
rep('for(let i=0;i<=32;i++){let a=2*PI*i/32,c=cos(a),b=sin(a);','for(let i=0;i<=24;i++){let a=2*PI*i/24,c=cos(a),b=sin(a);');
// Bridge shoulder seam: broader, inset initial sleeve ring, anchored to spine.
// Smooth the first two rows' weights. Retain same arm/bone locations.
rep('[[add(a,[-s*.018,.010,0]),ar*.45],[a,ar*.88],[mix(.16),ar*1.04]', '[[add(a,[-s*.028,.001,0]),ar*.60],[add(a,[-s*.009,0,0]),ar*.95],[mix(.16),ar*1.04]');
rep('i===0?[[spine,.5],[upper,.5]]:upper);','i===0?[[spine,.85],[upper,.15]]:i===1?[[spine,.32],[upper,.68]]:upper);');
// Upper trouser ring more firmly follows pelvis; next-to-last blends to thigh,
// reducing openings during a stride. Keep leg and pelvis shape/height.
rep('i=>rows[i][0]<kY-.023?knee:rows[i][0]>kY+.04?thigh:[[thigh,.5],[knee,.5]]);','i=>i===rows.length-1?[[hips,.65],[thigh,.35]]:i===rows.length-2?[[hips,.25],[thigh,.75]]:rows[i][0]<kY-.023?knee:rows[i][0]>kY+.04?thigh:[[thigh,.5],[knee,.5]]);');
// Hair crown has a slightly lower profile to integrate with the cap.
rep('[hw*.76,h*.10,hd*.57]','[hw*.76,h*.081,hd*.53]');
// Version declares the variant in generated GLB and manifest.
rep('BA CHA CON original Family Rig v1','BA CHA CON Family Rig Mobile v1.1');
rep("version:'1.0',unit:'meter'","version:'1.1-mobile',unit:'meter'");
fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});
fs.writeFileSync(output,src);
console.log('Created '+output+' from verified original. Source untouched. SHA256: '+crypto.createHash('sha256').update(src).digest('hex'));
