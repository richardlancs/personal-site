// A sheet's lifted corner as an overlay (public/board/corner*.webp), from
// two Blender renders of the same sheet (docs/mindmap/photoreal.md):
// corner_flat.png lying flat, corner_lift.png with its corner bent up,
// both on a shadow catcher. Inside the sheet: the lift's light and shade
// against the flat one (dark or light, by alpha), so it lays over any
// paper or note; outside: the lift's own shadow, feathered off at the
// picture's far edges. cx: where the corner sits across the picture
// (0.62 the right one, 0.38 the left). Writes corner_map.png in <dir>.
// usage: node board-corner.mjs <dir> [cx]
import { createRequire } from 'node:module';
const sharp = createRequire(new URL('../../../package.json', import.meta.url))('sharp');
const dir = process.argv[2]; const cx = Number(process.argv[3]||0.62);
const ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const f = await sharp(dir+'/corner_flat.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
const l = await sharp(dir+'/corner_lift.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
const {width:W,height:H} = f.info; const out = Buffer.alloc(W*H*4);
const lum=(b,i)=>(0.2126*b[i]+0.7152*b[i+1]+0.0722*b[i+2]);
let mn=9,mx=0;
for (let i=0;i<W*H*4;i+=4){
  const fa=f.data[i+3]/255, la=l.data[i+3]/255;
  // inside the sheet (flat render opaque)
  if (fa>0.98 && la>0.98) {
    const r = lum(l.data,i)/Math.max(1,lum(f.data,i));
    mn=Math.min(mn,r); mx=Math.max(mx,r);
    if (r<1){ out[i]=out[i+1]=out[i+2]=20; out[i+3]=Math.min(255,Math.round((1-r)*255)); }
    else { out[i]=out[i+1]=out[i+2]=255; out[i+3]=Math.min(255,Math.round((r-1)*255*1.0)); }
  } else {
    // outside: lift render's shadow (catcher alpha), minus the flat sheet's own edge shadow
    const sa = (la<0.98? la:0); const fs = (fa<0.98? fa:0);
    const px=(i/4)%W/W, py=Math.floor(i/4/W)/H; const fx = cx>0.5? ss(0,0.3,px) : ss(1,0.7,px); const fy = ss(0,0.3,py);
    out[i]=out[i+1]=out[i+2]=12; out[i+3]=Math.round(Math.max(0,sa-fs)*0.6*fx*fy*255);
  }
}
console.log('ratio', mn.toFixed(3), mx.toFixed(3));
await sharp(out,{raw:{width:W,height:H,channels:4}}).png().toFile(dir+'/corner_map.png');
