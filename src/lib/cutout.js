// Remove only pixels reachable from the border. Preserve matching fabric inside.
export function mask(data, w, h, tolerance, handle = false) {
  const corners = [0, w-1, w*(h-1), w*h-1].map(i => i*4);
  const distance = (a,b) => Math.max(...[0,1,2].map(k => Math.abs(data[a+k]-data[b+k])));
  const score = a => corners.reduce((s,b)=>s+distance(a,b),0);
  const bg = corners.sort((a,b)=>score(a)-score(b))[0];
  const opaqueBackground = data[bg+3] > 0;
  const seen = new Uint8Array(w*h);
  const queue = new Uint32Array(w*h);
  let end = 0;
  function visit(i) {
    if (seen[i]) return;
    seen[i] = 1;
    const p = i*4;
    if (!data[p+3] || (opaqueBackground && distance(bg,p)<=tolerance)) {
      data[p+3] = 0;
      queue[end++] = i;
    }
  }
  for(let x=0;x<w;x++){visit(x); visit(w*(h-1)+x);}
  for(let y=0;y<h;y++){visit(y*w); visit(y*w+w-1);}
  // A loop of dark strap can isolate the backdrop from all four borders.
  // Only seed the opening on preview copies with a matching solid background.
  if (handle && opaqueBackground) {
    const y = Math.floor(h * .36) * w;
    const middle = Math.floor(w / 2);
    const fabric = x => distance(bg,(y+x)*4) > 2*tolerance;
    let left=middle, right=middle;
    while(left>0&&!fabric(left))left--;
    while(right<w-1&&!fabric(right))right++;
    if(left>0 && right<w-1 && right-left>w*.16 && right-left<w*.84)
      visit(y+middle);
  }
  for(let j=0;j<end;j++){
    const i=queue[j];
    if(i%w) visit(i-1);
    if(i%w<w-1) visit(i+1);
    if(i>=w) visit(i-w);
    if(i<w*(h-1)) visit(i+w);
  }
  if(end===w*h) throw Error("衣物與背景太相近，請降低強度或換張照片。");
  let left=w, top=h, right=0, bottom=0;
  for(let i=0;i<w*h;i++){
    if(!data[i*4+3]) continue;
    const x=i%w, y=Math.floor(i/w);
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  return [left,top,right-left+1,bottom-top+1];
}

export async function cutout(src, tolerance, handle = false) {
  const img=new Image();
  img.src=src;
  await img.decode();
  const canvas=document.createElement("canvas");
  canvas.width=img.width;
  canvas.height=img.height;
  const ctx=canvas.getContext("2d");
  ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,img.width,img.height);
  const [x,y,w,h]=mask(pixels.data,img.width,img.height,tolerance,handle);
  canvas.width=w;
  canvas.height=h;
  ctx.putImageData(pixels,-x,-y);
  return canvas.toDataURL("image/png");
}
