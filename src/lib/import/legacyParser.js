// @ts-nocheck
// Парсер PDF/DOCX перенесено з версії 1 (перевірено на реальних файлах: PDF — 61 питання, DOCX — 51).
// Типізація та покращення (OCR, таблиці) заплановані — див. DEVELOPMENT_PLAN.md.
import * as pdfjsLib from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.js?url'
import JSZip from 'jszip'
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc
const AL='abcdefgh',CL='абвгдеж'
const uid=()=>Math.random().toString(36).slice(2,10)
const nz=s=>String(s).toLowerCase().replace(/[’ʼ`]/g,"'").replace(/\s+/g,' ').replace(/[.,;:!?]+$/,'').trim()
const SYM={0x22:'∀',0x24:'∃',0x40:'≅',0xA2:'′',0xA3:'≤',0xA5:'∞',0xAC:'←',0xAE:'→',0xB0:'°',0xB1:'±',0xB3:'≥',0xB4:'×',0xB6:'∂',0xB7:'•',0xB9:'≠',0xBB:'≈',0xC5:'⊕',0xC6:'∅',0xC7:'∩',0xC8:'∪',0xC9:'⊃',0xCA:'⊇',0xCB:'⊄',0xCC:'⊂',0xCD:'⊆',0xCE:'∈',0xCF:'∉',0xD0:'∠',0xD1:'∇',0xD5:'∏',0xD6:'√',0xD7:'⋅',0xD8:'¬',0xD9:'∧',0xDA:'∨',0xDB:'⇔',0xDE:'⇒',0xE5:'∑',0xF2:'∫'},sy=s=>s.replace(/[\uF020-\uF0FF]/g,c=>SYM[c.charCodeAt(0)-0xF000]||c);
const QR=/^\s*(?:(?:питання|question|завдання)\s*№?\s*\d+\s*[.:)]?|№?\s*\d{1,3}\s*[.)](?!\d))\s*/i,
OR=/^\s*(?:(?:[(\[]?([A-Ha-hА-Жа-ж])(?:[)\]]\s*|\.\s+))|[•○●□■◦▪‣–—\uF000-\uF0FF-](?:\s+|$)|\*\s+|o(?:\s+|$))/,
KR=/^\s*(?:правильн\S*\s+)?(?:відповід\S*|answers?|ключ)\s*[:\-–]\s*(.+)$/i;
function keyIdx(q){const tk=q.k.split(/[\s,;\/]+/).map(x=>x.replace(/[.)]/g,'').toLowerCase()).filter(Boolean),s=new Set();
 if(tk.length&&tk.every(x=>x.length<2)){tk.forEach(x=>{let i=q.o.findIndex(o=>o.l.toLowerCase()===x);if(i<0)i=/\d/.test(x)?+x-1:(AL.indexOf(x)>=0?AL.indexOf(x):CL.indexOf(x));if(i>=0&&i<q.o.length)s.add(i)})}
 else{const i=q.o.findIndex(o=>nz(o.t)===nz(q.k));if(i>=0)s.add(i)}
 return s.size?s:null}

/** Підготовка рядків до розбору: варіанти в одному рядку, позначки «+»/«*», таблиця відповідей у кінці, питання без нумерації. */
const KEYPAIR=/(\d{1,3})\s*[-–—.):]\s*([A-Za-zА-Яа-яІіЇїЄє](?:\s*[,;]\s*[A-Za-zА-Яа-яІіЇїЄє])*)(?=[\s,;]|$)/g
const KEYLINE=/^\s*(?:(?:відповіді|ключ|answers?|правильні відповіді)\s*:?\s*)?(?:\d{1,3}\s*[-–—.):]\s*[A-Za-zА-Яа-яІіЇїЄє](?:\s*[,;]\s*[A-Za-zА-Яа-яІіЇїЄє])*(?:[\s,;]+|$))+\s*$/i
const MKW=/(відповідн|зіставт|співстав|співвіднес|встановіть|match)/i
function prepLines(L,keyMap){
  // розділові знаки поруч із виділеним словом не належать пропуску
  L=L.map(l=>l.t.includes('{{')?{...l,t:l.t.replace(/\{\{([\s(«"“]*)([^{}]*?)([\s,.;:!?)»"”]*)\}\}/g,(m,x,y,z)=>x+'{{'+y+'}}'+z)}:l)
  L=prepMatch(L)
  let out=[]
  // 1) «а) 1  б) 2  в) 3» в одному рядку → окремі варіанти
  for(const l of L){
    const re=/(?:^|\s)([(\[]?[A-Da-dА-Га-г][)\]])\s/g,pos=[];let m
    while((m=re.exec(l.t)))pos.push(m.index+(m[0][0]===' '?1:0))
    if(pos.length>=2&&pos[0]===0&&!QR.test(l.t)){
      const whole=l.g===l.n||l.r===l.n||l.h===l.n||l.b===l.n
      pos.forEach((a,k)=>{const t=l.t.slice(a,pos[k+1]).trim(),n=Math.max(1,t.replace(/\s/g,'').length);out.push({...l,t,n,b:whole&&l.b?n:0,h:whole&&l.h?n:0,g:whole&&l.g?n:0,r:whole&&l.r?n:0,im:''})})
    }else out.push(l)
  }
  // 2) позначки правильної відповіді в тексті: «+ текст», «текст *», «текст (+)», «✓»
  out=out.map(l=>{
    const m=OR.exec(l.t);if(!m||QR.test(l.t))return l
    let lab=m[0],rest=l.t.slice(lab.length),mark=false
    if(/^[+✓✔☑]\s*/.test(rest)&&rest.replace(/^[+✓✔☑]\s*/,'').length){rest=rest.replace(/^[+✓✔☑]\s*/,'');mark=true}
    else if(/\s*(?:\*|\(\+\)|\[\+\]|✓|✔|☑)\s*$/.test(rest)&&rest.replace(/\s*(?:\*|\(\+\)|\[\+\]|✓|✔|☑)\s*$/,'').length){rest=rest.replace(/\s*(?:\*|\(\+\)|\[\+\]|✓|✔|☑)\s*$/,'');mark=true}
    if(!mark)return l
    const t=lab+rest,n=Math.max(1,t.replace(/\s/g,'').length);return {...l,t,n,g:n}
  })
  // 3) таблиця відповідей у кінці документа: «1-А 2-Б 3-В …»
  let s=out.length
  while(s>0&&KEYLINE.test(out[s-1].t)&&out[s-1].t.length<160)s--
  if(s>0&&s<out.length&&/^(?:відповіді|ключ|answers?|правильні відповіді)\s*:?\s*$/i.test(out[s-1].t.trim()))s--
  if(s<out.length){
    const tail=out.slice(s).map(l=>l.t).join(' '),pairs=[...tail.matchAll(KEYPAIR)]
    if(pairs.length>=3){pairs.forEach(p=>{keyMap[+p[1]]=p[2]});out=out.slice(0,s)}
  }
  // 4) немає нумерації взагалі → питання визначаємо за блоками варіантів
  if(!out.some(l=>QR.test(l.t))&&out.filter(l=>OR.test(l.t)&&!KR.test(l.t)).length>=2){
    const isOpt=l=>OR.test(l.t)&&!KR.test(l.t),res=[];let n=0,seenOpt=false,started=false
    const f=out.findIndex(isOpt);let s0=Math.max(0,f-1);while(s0>0&&f-s0<3&&!/[.!?]\s*$/.test(out[s0-1].t))s0--
    out.forEach((l,i)=>{
      if(i<s0){res.push(l);return}
      if(!started){started=true;n++;res.push({...l,t:n+'. '+l.t});return}
      if(isOpt(l)){seenOpt=true;res.push(l);return}
      if(KR.test(l.t)){res.push(l);return}
      if(seenOpt&&/^[A-ZА-ЯІЇЄҐ0-9«"(]/.test(l.t.trim())&&!/^[A-ZА-ЯІЇЄҐ]{1}[.)]/.test(l.t.trim())){n++;seenOpt=false;res.push({...l,t:n+'. '+l.t});return}
      res.push(l)
    })
    out=res
  }
  return out
}
async function parsePdf(f,cb,L0){
 const pdf=L0?{numPages:0}:await pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise,O=pdfjsLib.OPS,L=L0||[];
 const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
 const FILL=[O.fill,O.eoFill,O.fillStroke,O.eoFillStroke,O.closeFillStroke,O.closeEOFillStroke],CN={[O.moveTo]:2,[O.lineTo]:2,[O.curveTo]:6,[O.curveTo2]:4,[O.curveTo3]:4,[O.closePath]:0,[O.rectangle]:4};
 for(let p=1;p<=pdf.numPages;p++){
  cb&&cb(p,pdf.numPages);
  const pg=await pdf.getPage(p),R=[];
  try{const ol=await pg.getOperatorList();let m=[1,0,0,1,0,0],c=[0,0,0],st=[],pd=[];
   ol.fnArray.forEach((fn,k)=>{const a=ol.argsArray[k];
    if(fn===O.save)st.push([m,c]);
    else if(fn===O.restore){const s=st.pop();if(s){m=s[0];c=s[1]}}
    else if(fn===O.transform)m=mul(a,m);
    else if(fn===O.setFillRGBColor)c=typeof a[0]==='string'?[1,3,5].map(i=>parseInt(a[0].substr(i,2),16)):[a[0],a[1],a[2]];
    else if(fn===O.constructPath){let j=0;a[0].forEach(op=>{if(op===O.rectangle)pd.push([a[1][j],a[1][j+1],a[1][j+2],a[1][j+3],m]);j+=CN[op]||0})}
    else if(FILL.includes(fn)){const lum=(c[0]+c[1]+c[2])/3;
     pd.forEach(([x,y,w,h,M])=>{const xs=[],ys=[];[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].forEach(([u,v])=>{xs.push(M[0]*u+M[2]*v+M[4]);ys.push(M[1]*u+M[3]*v+M[5])});
      const b=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
      if(b[2]-b[0]>3&&b[3]-b[1]>3&&b[3]-b[1]<70&&lum<246&&lum>45)R.push(b)});pd=[]}
    else if(fn===O.endPath||fn===O.stroke||fn===O.closeStroke)pd=[]})}catch(e){}
  try{(await pg.getAnnotations()).forEach(a=>{if(a.subtype==='Highlight'&&a.rect)R.push(a.rect)})}catch(e){}
  let cvx=null,vp=null;try{vp=pg.getViewport({scale:1.5});const cv=document.createElement('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);cvx=cv.getContext('2d',{willReadFrequently:true});await pg.render({canvasContext:cvx,viewport:vp}).promise}catch(e){cvx=null}
  const col=(x,y,w,h)=>{if(!cvx)return[0,0];try{const X=Math.max(0,Math.floor(x)),Y=Math.max(0,Math.floor(y)),A=Math.min(cvx.canvas.width-X,Math.ceil(w)),B=Math.min(cvx.canvas.height-Y,Math.ceil(h));if(A<1||B<1)return[0,0];const d=cvx.getImageData(X,Y,A,B).data;let gn=0,rd=0,tt=0;for(let k=0;k<d.length;k+=4){const R=d[k],G=d[k+1],Bl=d[k+2];if(Math.min(R,G,Bl)>215)continue;tt++;if(G>R+25&&G>Bl+25)gn++;else if(R>G+50&&R>Bl+50)rd++}return tt?[gn/tt>.4?1:0,rd/tt>.4?1:0]:[0,0]}catch(e){return[0,0]}};
  const tc=await pg.getTextContent(),its=[];
  tc.items.forEach(i=>{if(!i.str||!i.str.trim())return;const t=i.transform,h=Math.abs(t[3])||i.height||10;let nm='';
   try{if(pg.commonObjs.has(i.fontName))nm=pg.commonObjs.get(i.fontName).name||''}catch(e){}
   const cx=t[4]+i.width/2,cy=t[5]+h*.3,tm=vp?pdfjsLib.Util.transform(vp.transform,t):t,gr=col(tm[4],tm[5]-h*1.35,i.width*1.5,h*1.7);
   const S0=sy(i.str),L0=S0.length,inR=x=>R.some(r=>x>=r[0]-2&&x<=r[2]+2&&cy>=r[1]-2&&cy<=r[3]+2),bold=/bold|black|heavy|semibold|demi/i.test(nm),bl=/^[o•○●□■◦▪‣\uF000-\uF0FF]$/.test(S0.trim())
   const flags=[];for(let k=0;k<L0;k++)flags.push(inR(t[4]+(k+0.5)*i.width/L0))
   if(L0<4||flags.every(x=>x===flags[0])||bl){its.push({s:S0,bl,x:t[4],y:t[5],w:i.width,h,g:gr[0],r:gr[1],b:bold,l:L0<4?inR(cx):flags[0]});return}
   // частково виділений рядок (пропущене слово): ділимо на відрізки за межами виділення, межі притискаємо до пробілів
   const cuts=[0];for(let k=1;k<L0;k++)if(flags[k]!==flags[k-1]){let c=k;for(let d=0;d<=3;d++){if(S0[k-d-1]===' '){c=k-d;break}if(S0[k+d]===' '){c=k+d+1;break}}cuts.push(c)}cuts.push(L0)
   for(let m=0;m+1<cuts.length;m++){const a=cuts[m],b2=cuts[m+1];if(b2<=a)continue;its.push({s:S0.slice(a,b2),bl:false,x:t[4]+a*i.width/L0,y:t[5],w:(b2-a)*i.width/L0,h,g:gr[0],r:gr[1],b:bold,l:flags[Math.min(L0-1,Math.floor((a+b2-1)/2))]})}});
  const cropDev=(x0_,y0_,x1_,y1_,cv)=>{cv=cv||cvx;if(!cv)return'';try{const X=Math.max(0,Math.floor(x0_)),Y=Math.max(0,Math.floor(y0_)),W=Math.min(cv.canvas.width-X,Math.ceil(x1_-x0_)),H=Math.min(cv.canvas.height-Y,Math.ceil(y1_-y0_));if(W<4||H<4)return'';
   const id=cv.getImageData(X,Y,W,H),dd=id.data;for(let k=0;k<dd.length;k+=4){const v=(dd[k]>200&&dd[k+1]>200&&dd[k+2]<170)?255:Math.min(dd[k],dd[k+1],dd[k+2]);dd[k]=dd[k+1]=dd[k+2]=v}let x0=W,y0=H,x1=-1,y1=-1;
   for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){const k=(yy*W+xx)*4;if(Math.min(dd[k],dd[k+1],dd[k+2])<235){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;if(yy>y1)y1=yy}}
   if(x1<0)return'';const pw=x1-x0+9,ph=y1-y0+9,c2=document.createElement('canvas');c2.width=pw;c2.height=ph;const k2=c2.getContext('2d');k2.fillStyle='#fff';k2.fillRect(0,0,pw,ph);k2.putImageData(id,4-x0,4-y0,x0,y0,x1-x0+1,y1-y0+1);return c2.toDataURL(pw*ph<60000?'image/png':'image/jpeg',.85)}catch(e){return''}}
  const crop=(xa,ya,xb,yb)=>{if(!cvx)return'';try{const[a,b]=pdfjsLib.Util.applyTransform([xa,ya],vp.transform),[c,d]=pdfjsLib.Util.applyTransform([xb,yb],vp.transform);return cropDev(Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d))}catch(e){return''}};
  its.sort((a,b)=>b.y-a.y||a.x-b.x);let cur=null;const gl=[];
  its.forEach(i=>{if(cur&&Math.abs(i.y-cur.y)<((i.bl||cur.bl)?i.h*.9:Math.max(2,i.h*.4))){cur.i.push(i);cur.bl=cur.bl||i.bl}else{cur={y:i.y,bl:i.bl,i:[i]};gl.push(cur)}});
  gl.forEach(g=>{g.i.sort((a,b)=>a.x-b.x);let t='',n=0,bc=0,lc=0,gc=0,rc=0,e=null,pv=null,open=false;g.gap=0;const part=!g.i[0].bl&&g.i.some(i=>i.l)&&g.i.some(i=>!i.l&&i.s.trim().length>2);
   g.i.forEach(i=>{const k=i.s.trim().length;if(e!==null&&i.x-e>i.h*.15&&!/\s$/.test(t)&&!/^\s/.test(i.s))t+=' ';if(e!==null&&i.x-e>i.h*.5&&!pv.bl)g.gap=1;if(part){if(i.l&&!open){t+='{{';open=true}else if(!i.l&&open){t=t.replace(/\s+$/,'')+'}} ';open=false}}t+=i.s;e=i.x+i.w;pv=i;n+=k;if(i.b)bc+=k;if(i.l)lc+=k;if(i.g)gc+=k;if(i.r)rc+=k});if(open)t=t.replace(/\s+$/,'')+'}}';
   g.t=t.replace(/\s+/g,' ').trim();g.n=n;g.bc=bc;g.lc=lc;g.gc=gc;g.rc=rc;g.hh=Math.max(...g.i.map(i=>i.h));g.bl=g.i[0].bl;if(g.bl){if(g.i[0].g)g.gc=g.n;else if(g.i[0].r)g.rc=g.n}});
  /** Завдання на відповідність у PDF: фігури (картинки, матриці, графи) зліва, текстові варіанти справа — за координатами блоків. */
  const detectMatch=async()=>{
   if(!cvx||!vp)return
   const SC=vp.scale||1.5,dv=(x,y)=>pdfjsLib.Util.applyTransform([x,y],vp.transform)
   const box=g=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;g.i.forEach(i=>{const a=dv(i.x,i.y),b=dv(i.x+i.w,i.y+i.h*1.05);x0=Math.min(x0,a[0],b[0]);x1=Math.max(x1,a[0],b[0]);y0=Math.min(y0,a[1],b[1]);y1=Math.max(y1,a[1],b[1])});return{x0,y0,x1:x1,y1:y1+g.hh*SC*0.3}}
   gl.forEach(g=>{g.bx=box(g)})
   const CW=cvx.canvas.width,CH=cvx.canvas.height,isQ=g=>!g.bl&&QR.test(g.t)&&g.t.length>3,KW=/(відповідн|зіставт|співстав|співвіднес|встановіть|match)/i
   const jobs=[]
   gl.forEach((qg,qk)=>{
    if(!isQ(qg)||!KW.test(qg.t)||qg.mq)return
    let qe=qk
    while(qe+1<gl.length&&!gl[qe+1].bl&&!isQ(gl[qe+1])&&gl[qe+1].bx.y0-gl[qe].bx.y1<gl[qe].hh*SC*0.9&&Math.abs(gl[qe+1].bx.x0-qg.bx.x0)<gl[qe].hh*SC*2&&gl[qe+1].t.length>8)qe++
    let nk=gl.findIndex((g,k)=>k>qe&&isQ(g)&&!KW.test(g.t));if(nk<0)nk=gl.length
    const yA=Math.floor(gl[qe].bx.y1+2),yB=Math.ceil(nk<gl.length?gl[nk].bx.y0-2:CH-2);if(yB-yA<60)return
    const reg=gl.map((g,k)=>k).filter(k=>k>qe&&k<nk),text=k=>gl[k].t
    const CE=3,gw=Math.ceil(CW/CE),gh=Math.ceil((yB-yA)/CE),id=cvx.getImageData(0,yA,CW,yB-yA).data,boxes=reg.map(k=>gl[k].bx)
    const inText=(x,y)=>boxes.some(b=>x>=b.x0-1&&x<=b.x1+1&&y+yA>=b.y0-1&&y+yA<=b.y1+1)
    const ink=new Uint8Array(gw*gh)
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let on=0;for(let dy=0;dy<CE&&!on;dy++)for(let dx=0;dx<CE;dx++){const px=x*CE+dx,py=y*CE+dy;if(px>=CW||py>=yB-yA)continue;const o=(py*CW+px)*4;if(Math.min(id[o],id[o+1],id[o+2])<190&&!inText(px,py)){on=1;break}}ink[y*gw+x]=on}
    const R=3,dil=new Uint8Array(gw*gh)
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)if(ink[y*gw+x])for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const yy=y+dy,xx=x+dx;if(yy>=0&&yy<gh&&xx>=0&&xx<gw)dil[yy*gw+xx]=1}
    const lab=new Int32Array(gw*gh).fill(-1),blobs=[]
    for(let y0=0;y0<gh;y0++)for(let x0=0;x0<gw;x0++){if(!dil[y0*gw+x0]||lab[y0*gw+x0]>=0)continue
      const st=[[x0,y0]],id2=blobs.length,B={x0:1e9,y0:1e9,x1:-1,y1:-1,n:0};lab[y0*gw+x0]=id2
      while(st.length){const[x,y]=st.pop();if(ink[y*gw+x]){B.n++;B.x0=Math.min(B.x0,x);B.y0=Math.min(B.y0,y);B.x1=Math.max(B.x1,x);B.y1=Math.max(B.y1,y)}
        for(const[ax,ay]of[[1,0],[-1,0],[0,1],[0,-1]]){const xx=x+ax,yy=y+ay;if(xx>=0&&xx<gw&&yy>=0&&yy<gh&&dil[yy*gw+xx]&&lab[yy*gw+xx]<0){lab[yy*gw+xx]=id2;st.push([xx,yy])}}}
      blobs.push(B)}
    const fig=blobs.filter(b=>b.n>=20&&(b.x1-b.x0+1)*CE>=28&&(b.y1-b.y0+1)*CE>=24).map(b=>({x0:b.x0*CE,y0:yA+b.y0*CE,x1:(b.x1+1)*CE,y1:yA+(b.y1+1)*CE}))
    const leftFig=fig.filter(b=>b.x1<CW*0.55).sort((a,b)=>a.y0-b.y0||a.x0-b.x0)
    if(leftFig.length<2)return
    const lx=Math.max(...leftFig.map(b=>b.x1)),isNum=k=>/^\d{1,2}\s*[.)]?$/.test(text(k)),isKey=k=>KR.test(text(k))
    const rightK=reg.filter(k=>!gl[k].bl&&gl[k].bx.x0>=lx-6&&!isNum(k)&&!isKey(k)&&text(k).length>1)
    if(rightK.length<2)return
    const LBL=/^([А-ЯІЇЄA-Z]|\d{1,2})\s*[.)]\s*(.*)$/,right=[];const labeled=rightK.filter(k=>LBL.test(text(k))).length>=2
    rightK.forEach(k=>{const t=text(k),m=LBL.exec(t);if(labeled){if(m)right.push({t:m[2].trim(),im:'',lab:m[1]});else if(right.length)right[right.length-1].t+=' '+t}else right.push({t,im:'',lab:''})})
    const used=new Set(rightK),numK=reg.filter(k=>isNum(k)&&gl[k].bx.x1<=lx+6)
    const left=leftFig.map((b,i)=>{let lb='';const nk2=numK.find(k=>{const bb=gl[k].bx;return bb.x1<=b.x0+8&&bb.y1>=b.y0-10&&bb.y0<=b.y1+10});if(nk2!==undefined){lb=text(nk2).replace(/\D/g,'');used.add(nk2)}
      return{t:'',im:cropDev(b.x0-4,b.y0-4,b.x1+4,b.y1+4),lab:lb||String(i+1),_b:b}})
    let key=null;const kk=reg.find(isKey);if(kk!==undefined){const pairs=[...text(kk).matchAll(/(\d{1,2})\s*[-–—:.)]*\s*([А-ЯІЇЄA-Z])/g)];if(pairs.length>=2){key={};pairs.forEach(m=>{key[+m[1]]=m[2]});used.add(kk)}}
    used.forEach(k=>{gl[k].drop=1})
    qg.mq={left,right,key,rows:false,src:gl.slice(qk,qe+1).map(g=>g.t).join(' ')+' [зліва '+left.length+' зображень; справа '+right.length+' варіантів]'}
    qg.mqAt=qe;jobs.push(qg.mq)
   })
   // зображення фігур перерисовуємо у вищій роздільності — так надійніше читаються матриці та графи
   if(jobs.length){try{const k2=2,vp2=pg.getViewport({scale:SC*k2}),c2=document.createElement('canvas');c2.width=Math.ceil(vp2.width);c2.height=Math.ceil(vp2.height);const x2=c2.getContext('2d',{willReadFrequently:true});await pg.render({canvasContext:x2,viewport:vp2}).promise
    jobs.forEach(mq=>mq.left.forEach(it=>{const b=it._b;if(b){const im=cropDev((b.x0-4)*k2,(b.y0-4)*k2,(b.x1+4)*k2,(b.y1+4)*k2,x2);if(im)it.im=im;delete it._b}}))}catch(e){jobs.forEach(mq=>mq.left.forEach(it=>delete it._b))}}
  }
  await detectMatch()
  const bs=gl.map((g,k)=>k).filter(k=>gl[k].bl),WR=pg.view[2];
  bs.forEach((k,j)=>{const g=gl[k],rest=g.t.replace(OR,'');
   if(rest.length>14||/[A-Za-zА-Яа-яІіЇїЄєҐґ]{4,}/.test(rest))return;
   const hh=g.hh||11;let top=j>0?gl[bs[j-1]].y-.4*(gl[bs[j-1]].hh||11):g.y+(j+1<bs.length?Math.min(150,Math.max(14,g.y-gl[bs[j+1]].y)):80);
   let ref=null;for(let m=k-1;m>=0;m--){const o=gl[m];if(!o.bl&&o.t.length>10){ref=o;break}}
   const rh=ref?ref.hh:0,isQ=o=>!o.bl&&(o.t.length>10||(rh&&o.hh>=rh*.92)),bare=g.i.length===1||(rh&&g.i.slice(1).every(i=>i.h<rh*.92));
   for(let m=k-1;m>=0;m--){const o=gl[m];if(isQ(o)){top=Math.min(top,o.y-.4*o.hh);break}}
   if(!bare)top=Math.min(top,g.y+1.15*hh);
   const bot=g.y-.3*hh;if(top-bot<4)return;
   g.im=crop(g.i[0].x+g.i[0].w+1,top,WR,bot);
   if(bare)gl.forEach(o=>{if(!o.bl&&!isQ(o)&&o.y<=top&&o.y>=bot)o.drop=1})});
  gl.forEach(g=>{if(!g.bl&&!g.drop&&g.t.length>2){const z=g.i[g.i.length-1],x0=(()=>{let j=g.i.length>1?g.i.findIndex((_,k)=>k<3&&k<g.i.length-1&&/^\s*\d{1,3}\s*[.)]\s*$/.test(g.i.slice(0,k+1).map(i=>i.s).join('')))+1:0;return (j>0?g.i[j].x:g.i[0].x)-2})();g.im=crop(x0,g.y+1.15*g.hh,z.x+z.w+3,g.y-.45*g.hh)}});
  gl.forEach((g,gk)=>{if(!g.drop&&g.t&&!/^\d{1,3}$/.test(g.t))L.push({t:g.t,n:g.n,b:g.bc,h:g.lc,g:g.gc,r:g.rc,im:g.im||'',gp:g.gap});const q0=gl.find(x=>x.mq&&x.mqAt===gk);if(q0)L.push({t:'',n:0,b:0,h:0,g:0,r:0,im:'',gp:0,mq:q0.mq})})}
 let q=null,o=null;const Q=[],fin=()=>{if(q)Q.push(q)};
 const keyMap={};const L2=prepLines(L,keyMap);L2.forEach(l=>{(l=>{let m;if(l.mq){if(q){q.mq=l.mq;q.src+='\n'+(l.mq.src||'[відповідність]')}return}if(q&&!QR.test(l.t))q.src+='\n'+l.t;
  if((m=KR.exec(l.t))){if(q){q.k=m[1];o=null;q.kd=1}return}
  if((m=QR.exec(l.t))){fin();q={t:l.t.slice(m[0].length),src:l.t,no:+(m[0].match(/\d+/)||[0])[0],gp:l.gp?1:0,keep:l.ki?1:0,im:l.im?[l.im]:[],o:[],a:[],k:''};o=null;return}
  if(!q||q.kd)return;
  if((m=OR.exec(l.t))){o={t:l.t.slice(m[0].length),l:m[1]||'',n:l.n,b:l.b,h:l.h,g:l.g||0,r:l.r||0,im:(l.ki&&l.t.replace(OR,'').trim())?'':(l.im||''),sg:l.sg?1:0,sb:l.sb?1:0};q.o.push(o)}
  else if(o){if(l.im&&!o.im&&!o.t.trim())o.im=l.im;o.t+=' '+l.t;o.n+=l.n;o.b+=l.b;o.h+=l.h;o.g+=l.g||0;o.r+=l.r||0}else{q.t+=' '+l.t;if(l.im)q.im.push(l.im);if(l.gp)q.gp=1;if(l.ki)q.keep=1}})(l);if(l.nr&&q)q.nr=1});
 fin();
 const good=Q.map(q=>{q.o=q.o.map(x=>({t:x.t.replace(/\{\{([^{}]*)\}\}/g,'$1').trim(),l:x.l,im:x.im,c:false,s:x.sg?1:0,sb:x.sb?1:0,b:x.b/Math.max(x.n,1)>.5,h:x.h/Math.max(x.n,1)>.5,g:x.g/Math.max(x.n,1)>.5,r:x.r/Math.max(x.n,1)>.5})).filter(x=>x.t||x.im);return q}).filter(q=>q.t.trim());
 const sc=k=>good.filter(q=>{const c=q.o.filter(x=>x[k]).length;return q.o.length>1&&c>0&&c<q.o.length}).length,mc=k=>good.reduce((s,q)=>s+q.o.filter(x=>x[k]).length,0),NM={s:'стилі абзаців (правильна/неправильна відповідь)',h:'виділення маркером',g:'зелений колір',b:'жирний шрифт',r:'червоний колір'};
 const tot=good.reduce((s,q)=>s+q.o.length,0);let mk2='h',best=0;['s','h','g','b','r'].forEach(k=>{const s=sc(k);if(k==='r'&&mc(k)*2>tot)return;if(s>best||(s&&s===best&&mc(k)<mc(mk2))){best=s;mk2=k}});
 const how=best?NM[mk2]:'позначок правильних не знайдено';
 good.forEach(q=>{if(!q.k&&keyMap[q.no]&&q.o.length)q.k=keyMap[q.no];const ks=q.k&&q.o.length?keyIdx(q):null,ms=ks?null:[mk2,'s','h','g','b'].find(k=>{const c=q.o.filter(x=>x[k]).length;return c>0&&c<q.o.length});
  q.o.forEach((x,i)=>{x.c=ks?ks.has(i):(ms?!!x[ms]:false);delete x.b;delete x.h;delete x.g;delete x.r;delete x.s;delete x.sb});
  if(!q.o.length&&q.k)q.a=q.k.split(/[;|]/).map(s=>s.trim()).filter(Boolean);
  q.t=q.t.replace(/\s*<\/?pre>\s*/gi,'\n').trim();q.io=q.gp&&q.im.length?1:0;if(!q.io&&!q.keep)q.im=[];q.src=q.src.slice(0,1500);q.fl=0;delete q.gp;delete q.k;delete q.kd;q.id=uid()});
 const gp=[];let pv=0;good.forEach(q=>{if(pv&&q.no>pv+1)for(let x=pv+1;x<q.no&&gp.length<30;x++)gp.push(x);if(q.no)pv=q.no});return{qs:good,how,gaps:gp}}
const GL='αβχδεφγηιϕκλμνοπθρστυϖωξψζ',GU='ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ'
const SUB={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','(':'₍',')':'₎'},SUP={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','n':'ⁿ','i':'ⁱ'}
/** Мінімальне читання WMF-формул (Equation Editor): текст, символи шрифту Symbol, індекси й риска зверху. */
function wmfToText(u8){
  try{
    const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);let p=dv.getUint32(0,true)===0x9AC6CDD7?22:0;p+=18
    const objs=[],items=[],segs=[];let cur=null,px=0,py=0,ta=0,bad=false
    const add=o=>{let i=objs.findIndex(x=>x==null);if(i<0)i=objs.length;objs[i]=o}
    const put=(x,y,by,dx,upd)=>{ // посимвольне розміщення; dx — кроки між символами
      let cx=upd?px:x;const Y=upd?py:y,sz=(cur&&cur.h)||384
      for(let k=0;k<by.length;k++){const w=dx?dx[k]:0.5*sz;items.push({x:cx,y:Y,c:by[k],f:cur,w:w||0.5*sz,bl:(ta&24)===24});cx+=w}
      if(upd)px=cx}
    while(p+6<=u8.length){
      const size=dv.getUint32(p,true)*2,fn=dv.getUint16(p+4,true),b=p+6;if(size<6||fn===0)break
      if(fn===0x02FB){let name='';for(let k=b+18;k<p+size&&u8[k];k++)name+=String.fromCharCode(u8[k]);add({font:true,name,h:Math.abs(dv.getInt16(b,true)),cs:u8[b+12]})}
      else if([0x02FA,0x02FC,0x00F7,0x01F9,0x06FF].includes(fn))add({})
      else if(fn===0x012D){const o=objs[dv.getUint16(b,true)];if(o&&o.font)cur=o}
      else if(fn===0x01F0)objs[dv.getUint16(b,true)]=null
      else if(fn===0x012E)ta=dv.getUint16(b,true)
      else if(fn===0x0A32){const y=dv.getInt16(b,true),x=dv.getInt16(b+2,true),n=dv.getUint16(b+4,true),opt=dv.getUint16(b+6,true);let o=b+8;if(opt&6)o+=8
        const by=[...u8.slice(o,o+n)],dxo=o+((n+1)&~1);let dx=null;if(dxo+2*n<=p+size)dx=by.map((_,k)=>dv.getInt16(dxo+2*k,true));put(x,y,by,dx,(ta&1)!==0)}
      else if(fn===0x0521){const n=dv.getUint16(b,true),o=b+2,so=o+((n+1)&~1);put(dv.getInt16(so+2,true),dv.getInt16(so,true),[...u8.slice(o,o+n)],null,(ta&1)!==0)}
      else if(fn===0x0214){py=dv.getInt16(b,true);px=dv.getInt16(b+2,true)}
      else if(fn===0x0213){const y=dv.getInt16(b,true),x=dv.getInt16(b+2,true);segs.push([px,py,x,y]);px=x;py=y}
      else if(fn===0x0325){const n=dv.getInt16(b,true);for(let k=1;k<n;k++)segs.push([dv.getInt16(b+2+(k-1)*4,true),dv.getInt16(b+4+(k-1)*4,true),dv.getInt16(b+2+k*4,true),dv.getInt16(b+4+k*4,true)])}
      p+=size
    }
    if(!items.length)return null
    const dec=it=>{const f=it.f||{},c=it.c
      if(/symbol/i.test(f.name)||f.cs===2)return SYM[c]||(c>=97&&c<=122?GL[c-97]:c>=65&&c<=90?GU[c-65]:c>=32&&c<127?String.fromCharCode(c):(bad=true,'?'))
      if(/MT Extra/i.test(f.name)){const m={0x49:'∪'};if(m[c])return m[c];bad=true;return '?'}
      if(f.cs===204)try{return new TextDecoder('windows-1251').decode(new Uint8Array([c]))}catch(e){}
      return c===192?'A':String.fromCharCode(c)}
    const H=Math.max(...items.map(i=>(i.f&&i.f.h)||1)),base=i=>i.bl?i.y:i.y+0.8*((i.f&&i.f.h)||H)
    const big=items.filter(i=>((i.f&&i.f.h)||H)>=0.8*H).sort((a,b)=>base(a)-base(b)),B=base(big[Math.floor(big.length/2)])
    items.sort((a,b)=>a.x-b.x)
    const out=items.map(it=>{
      let t=dec(it);const sz=(it.f&&it.f.h)||H
      if(sz<0.8*H){const bl=base(it);const m=bl<B-0.25*H?SUP:bl>B+0.15*H?SUB:null;if(m)t=[...t].map(c=>m[c]||c).join('')}
      const cx=it.x+it.w*0.15,top=base(it)-0.9*sz
      if(segs.some(s=>Math.abs(s[1]-s[3])<3&&s[1]<=top+0.2*sz&&Math.min(s[0],s[2])-0.3*sz<=cx&&Math.max(s[0],s[2])>=cx))t=[...t].map(c=>c+'\u0305').join('')
      return t}).join('').replace(/\s+/g,' ').trim()
    return bad||!out?null:out
  }catch(e){return null}
}

const shrinkImg=(b64,ext)=>new Promise(res=>{const url='data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+b64;if(b64.length<220000)return res(url);const i=new Image();i.onload=()=>{const k=Math.min(1,800/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.85))};i.onerror=()=>res(url);i.src=url})
/** DOCX: стилі абзаців (зокрема «ПравВідповідь»/«НеправВідповідь»), кольори зі стилів, картинки, формули WMF, жовті пропуски, таблиці. */
async function parseDocx(f,cb){
 const z=await JSZip.loadAsync(await f.arrayBuffer()),rd=async n=>{const e=z.file(n);return e?new DOMParser().parseFromString(await e.async('string'),'application/xml'):null}
 const doc=await rd('word/document.xml');if(!doc)throw 0
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',RN='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const g=(e,n)=>e.getElementsByTagNameNS(W,n),at=(e,n)=>(e&&e.getAttributeNS(W,n))||'',kid=(e,n)=>e&&[...e.children].find(c=>c.namespaceURI===W&&c.localName===n)
 const num=await rd('word/numbering.xml'),sty=await rd('word/styles.xml'),rels=await rd('word/_rels/document.xml.rels')
 const ab={},nm={},cn={},lines=[],relMap={},ST={}
 const fv=(f,v)=>/lowerLetter/.test(f)?String.fromCharCode(97+(v-1)%26):/upperLetter/.test(f)?String.fromCharCode(65+(v-1)%26):/russian|ukrain|cyril/i.test(f)?(/upper/i.test(f)?CL[(v-1)%7].toUpperCase():CL[(v-1)%7]):v
 if(num){for(const a of g(num,'abstractNum')){const o={};for(const l of g(a,'lvl')){const v=n=>{const e=g(l,n)[0];return e?at(e,'val'):''};o[+at(l,'ilvl')]={f:v('numFmt')||'decimal',s:+(v('start')||1),t:v('lvlText')}}ab[at(a,'abstractNumId')]=o}
  for(const n of g(num,'num'))nm[at(n,'numId')]=at(g(n,'abstractNumId')[0],'val')}
 if(rels)for(const r of rels.getElementsByTagName('Relationship'))relMap[r.getAttribute('Id')]=r.getAttribute('Target')
 const rprops=pr=>{const o={};if(!pr)return o
  const b=kid(pr,'b');if(b)o.b=!/^(0|false|none)$/i.test(at(b,'val'))
  const hl=kid(pr,'highlight');if(hl)o.hl=!/^none$/i.test(at(hl,'val'))
  const sh=kid(pr,'shd');if(sh)o.shd=!/^(auto|ffffff|)$/i.test(at(sh,'fill'))
  const co=kid(pr,'color');if(co)o.color=at(co,'val')
  const u=kid(pr,'u');if(u)o.u=!/^none$/i.test(at(u,'val'))
  return o}
 if(sty)for(const s of g(sty,'style')){const id=at(s,'styleId'),bo=kid(s,'basedOn'),pp=kid(s,'pPr'),np=pp&&kid(pp,'numPr'),ni=np&&kid(np,'numId'),il=np&&kid(np,'ilvl')
  ST[id]={name:at(kid(s,'name'),'val'),base:bo?at(bo,'val'):'',rp:rprops(kid(s,'rPr')),n:ni?at(ni,'val'):'',l:il?+at(il,'val'):0}}
 const chain=id=>{const a=[];let k=id,n=0;while(k&&ST[k]&&n++<8){a.unshift(ST[k]);k=ST[k].base}return a}
 const effRp=id=>Object.assign({},...chain(id).map(s=>s.rp)),effNum=id=>{let r={n:'',l:0};for(const s of chain(id))if(s.n)r={n:s.n,l:s.l||0};return r}
 const hx=cv=>{const m=/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cv||'');if(!m)return[0,0];const[R,G,B]=[1,2,3].map(i=>parseInt(m[i],16));return[G>R+30&&G>B+30?1:0,R>G+60&&R>B+60?1:0]}
 const tbls=new Map(),tbOf=p=>{let e=p.parentNode;while(e&&!(e.namespaceURI===W&&e.localName==='tc')){if(e.localName==='body')return undefined;e=e.parentNode}
  if(!e)return undefined;const tr=e.parentNode,tbl=tr.parentNode;if(!tbls.has(tbl))tbls.set(tbl,tbls.size)
  return{t:tbls.get(tbl),r:[...tbl.children].filter(c=>c.localName==='tr').indexOf(tr),c:[...tr.children].filter(c=>c.localName==='tc').indexOf(e)}}
 const ps=g(doc,'p'),tot=ps.length;let k=0
 for(const p of ps){
  const pp=kid(p,'pPr'),sid=at(pp&&kid(pp,'pStyle'),'val'),sname=((ST[sid]&&ST[sid].name)||sid||'').toLowerCase()
  const isBad=/неправ|incorrect|wrong|false|хибн/.test(sname),isGood=!isBad&&/^(прав|вірн|correct|right|true)/.test(sname)
  {let e=p.parentNode,inb=false;while(e){if(e.localName==='txbxContent'){inb=true;break}e=e.parentNode}if(inb)continue}
  const prp=effRp(sid),np=pp&&kid(pp,'numPr');let nid='',lv=0
  if(np){nid=at(kid(np,'numId'),'val');lv=+at(kid(np,'ilvl'),'val')||0}else{const e=effNum(sid);nid=e.n;lv=e.l}
  let lab=''
  if(nid&&nid!=='0'&&ab[nm[nid]]){const L=ab[nm[nid]],c=cn[nid]||(cn[nid]=[]),d=L[lv]||{f:'decimal',s:1,t:'%'+(lv+1)+'.'}
   c.length=lv+1;c[lv]=c[lv]==null?d.s:c[lv]+1
   lab=d.f==='bullet'?'• ':d.t.replace(/%(\d)/g,(m,i)=>fv((L[i-1]||d).f,c[i-1]==null?1:c[i-1]))
   if(d.f!=='bullet'&&!/[.)\]]\s*$/.test(lab))lab+='.';lab+=' '}
  const tb=tbOf(p);let parts=[],n=0,b=0,h=0,gg=0,rr=0,first=true,imgs=[],nr=0,hasDr=false;const seen=new Set()
  const inBox=e=>{let x=e.parentNode;while(x&&x!==p){if(x.localName==='txbxContent')return true;x=x.parentNode}return false}
  const textOf=()=>{ // жовте виділення лише частини речення → пропуск {{слово}}
   const trimLen=x=>x.t.trim().length,totc=parts.reduce((s,x)=>s+trimLen(x),0),hlc=parts.filter(x=>x.hl).reduce((s,x)=>s+trimLen(x),0)
   if(hlc>0&&hlc<totc*0.9&&totc>8){let o='',i=0;while(i<parts.length){if(!parts[i].hl){o+=parts[i].t;i++;continue}let j=i,t='';while(j<parts.length&&parts[j].hl){t+=parts[j].t;j++}const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(t);o+=m[1]+(m[2]?'{{'+m[2]+'}}':'')+m[3];i=j}return o}
   return parts.map(x=>x.t).join('')}
  const fl=()=>{let t=textOf().replace(/\s+/g,' ').trim();if(imgs.length&&t.length<=24&&!/[A-Za-zА-Яа-яІіЇїЄєҐґ]{4,}/.test(t)&&!/[∪∩∈∉⊂⊄⊕=]/.test(t)&&!/^(?:[А-ЯІЇЄA-Z]|\d{1,2})\s*[.)]$/.test(t))t='';if(!t&&!imgs.length&&hasDr){t='[рисунок]';nr=1};hasDr=false
   if(t||imgs.length||(first&&lab.trim())){if(t||first||imgs.length){const gx=isGood?Math.max(gg,n,1):gg,rx=isBad?Math.max(rr,n,1):rr
    lines.push({t:(first?lab:'')+t,n:Math.max(n,t?1:0),b,h,g:gx,r:rx,im:imgs[0]||'',ki:imgs.length?1:0,gp:0,tb,nr,sg:isGood?1:0,sb:isBad?1:0});for(let q=1;q<imgs.length;q++)lines.push({t:'',n:0,b:0,h:0,g:0,r:0,im:imgs[q],ki:1,gp:0,tb});first=false}}
   parts=[];n=b=h=gg=rr=0;imgs=[];nr=0}
  for(const c of p.getElementsByTagName('*')){const ln=c.localName
   if(ln==='drawing'||ln==='pict'){if(!inBox(c))hasDr=true;continue}
   if(inBox(c))continue
   if(ln==='blip'||ln==='imagedata'){const rid=c.getAttributeNS(RN,ln==='blip'?'embed':'id');if(!rid||seen.has(rid)||!relMap[rid])continue;seen.add(rid)
    let path=relMap[rid].replace(/^\.\.\//,'');if(!path.startsWith('word/'))path='word/'+path;const file=z.file(path);if(!file)continue;const ext=path.split('.').pop().toLowerCase()
    if(ext==='wmf'){const tx=wmfToText(await file.async('uint8array'));parts.push({t:tx?' '+tx+' ':' [формула] ',hl:false});if(!tx)nr=1;n+=tx?tx.length:0}
    else if(ext==='emf'){parts.push({t:' [формула] ',hl:false});nr=1}
    else if(['png','jpg','jpeg','gif','webp'].includes(ext))imgs.push(await shrinkImg(await file.async('base64'),ext))
    continue}
   if(ln!=='t'&&ln!=='tab'&&ln!=='br')continue
   if(ln==='br'&&!/page|column/.test(at(c,'type'))){fl();continue}
   const r=c.parentNode;let rp=prp
   if(r&&r.localName==='r'){const pr=kid(r,'rPr'),rs=pr&&kid(pr,'rStyle');rp=Object.assign({},prp,rs?effRp(at(rs,'val')):{},rprops(pr))}
   const s=ln==='t'?c.textContent:' ',l=s.trim().length,hlf=!!(rp.hl||rp.shd),[fg,fr]=hx(rp.color)
   parts.push({t:s,hl:hlf});n+=l;if(rp.b)b+=l;if(hlf||rp.u)h+=l;if(fg)gg+=l;if(fr)rr+=l}
  fl()
  if(++k%300===0){cb&&cb(k,tot);await new Promise(r=>setTimeout(r))}}
 return parsePdf(f,cb,lines)}

export { parsePdf, parseDocx }

/** Відповідність у DOCX/PDF-тексті: таблиця з двох стовпців (текст і/або зображення), два списки (1,2,3 / А,Б,В) із ключем «Відповідь: 1-Б 2-А».
 *  Текстові пари без позначок → «лівий ‖ правий»; решта (зображення, позначки) → структура mq для importer. */
const mqLine=(mq,src)=>({t:'',n:0,b:0,h:0,g:0,r:0,im:'',gp:0,mq:{...mq,src}})
const parseKey=t=>{const m=[...t.matchAll(/(\d{1,2})\s*[-–—:.)]*\s*([А-ЯІЇЄA-Z])/g)];if(m.length<2)return null;const k={};m.forEach(x=>{k[+x[1]]=x[2]});return k}
function prepMatch(L){
  const out=[]
  const HDR=/^(термін|поняття|означення|визначення|term|definition|ліворуч|праворуч)(?![а-яіїєa-z])/i
  let i=0,lastQ=null
  while(i<L.length){
    const l=L[i]
    if(QR.test(l.t)&&!l.tb)lastQ=l
    if(l.tb&&lastQ&&MKW.test(lastQ.t)){
      let j=i;const rows={};while(j<L.length&&L[j].tb&&L[j].tb.t===l.tb.t){const r=L[j].tb.r,c=L[j].tb.c;const cell=((rows[r]??={})[c]??={t:'',im:''});cell.t=(cell.t+' '+L[j].t).trim();if(L[j].im&&!cell.im)cell.im=L[j].im;j++}
      const ok=c=>c&&(c.t||c.im),allRows=Object.keys(rows).map(Number).sort((a,b)=>a-b).map(r=>rows[r])
      const data=allRows.filter((r,k)=>!(k===0&&HDR.test((r[0]&&r[0].t)||'')&&HDR.test((r[1]&&r[1].t)||''))),cols=Math.max(...allRows.map(r=>Object.keys(r).length))
      const lc=data.filter(r=>ok(r[0])).map(r=>r[0]),rc=data.filter(r=>ok(r[1])).map(r=>r[1]),full=data.every(r=>ok(r[0])&&ok(r[1]))
      if(cols===2&&lc.length>=2&&rc.length>=2){
        const hasIm=lc.some(c=>c.im)||rc.some(c=>c.im),lm=lc.map(c=>/^(\d{1,2})\s*[.)]\s*([\s\S]*)$/.exec(c.t)),rm=rc.map(c=>/^([А-ЯІЇЄA-Z])\s*[.)]\s*([\s\S]*)$/.exec(c.t))
        const labeled=lm.some(Boolean)||rm.some(Boolean)
        if(!hasIm&&!labeled&&full){data.forEach(r=>out.push({...l,t:'o '+r[0].t+' ‖ '+r[1].t,tb:undefined,im:'',ki:0}));i=j;continue}
        let key=null,end=j;if(j<L.length&&KR.test(L[j].t)){key=parseKey(L[j].t);end=j+1}
        const left=lc.map((c,k)=>({t:lm[k]?lm[k][2].trim():c.t,im:c.im,lab:lm[k]?lm[k][1]:String(k+1)})),right=rc.map((c,k)=>({t:rm[k]?rm[k][2].trim():c.t,im:c.im,lab:rm[k]?rm[k][1]:''}))
        const byRow=!key&&!labeled&&full&&lc.length===rc.length
        out.push(mqLine({left,right,key,rows:byRow,rowsUnsure:hasIm},'[таблиця відповідності: '+data.length+' рядків]'));i=end;continue
      }
    }
    if(QR.test(l.t)&&MKW.test(l.t)&&!l.tb){
      let j=i+1;const left=[],right=[];let state=0,expL=1
      while(j<L.length){const x=L[j],t=x.t.trim(),mL=/^(\d{1,2})\s*[.)]\s*(.*)$/.exec(t),mR=/^([А-ЯІЇЄA-Z])\s*[.)]\s*(.*)$/.exec(t),setR=/^R\d?\s*=\s*[{∅]/.test(t)
        if(KR.test(t)||x.tb)break
        if(state===0){
          if(mL&&+mL[1]===expL){left.push({t:mL[2].trim(),im:x.im||'',lab:String(expL)});expL++;j++;continue}
          if(!t&&x.im){if(left.length&&!left[left.length-1].im)left[left.length-1].im=x.im;else left.push({t:'',im:x.im,lab:String(expL++)});j++;continue}
          if(x.im&&!mR){left.push({t,im:x.im,lab:String(expL++)});j++;continue}
          if(left.length&&!mR&&!setR&&!QR.test(t)&&!x.im){left[left.length-1].t+=' '+t;j++;continue}
        }
        if((mR||setR)&&left.length>=2&&right.length<14){state=1;right.push({t:mR?mR[2].trim():t,im:x.im||'',lab:mR?mR[1]:''});j++;continue}
        if(state===1&&right.length&&!QR.test(t)&&!mR){if(x.im&&!right[right.length-1].im)right[right.length-1].im=x.im;if(t)right[right.length-1].t+=' '+t;j++;continue}
        break}
      if(left.length>=2&&right.length>=2){
        let key=null,end=j;if(j<L.length&&KR.test(L[j].t)){key=parseKey(L[j].t);if(key)end=j+1}
        const hasIm=left.some(x=>x.im)||right.some(x=>x.im)
        if(!hasIm){
          out.push(l)
          left.forEach((lt,k)=>{const rl=key&&key[k+1]?right.find(x=>x.lab===key[k+1]):null;out.push({...l,t:'o '+lt.t+' ‖ '+(rl?rl.t:right[k]?right[k].t:''),im:'',tb:undefined,ki:0,g:0,r:0,h:0,b:0,nr:key&&rl?0:1})})
          if(key)right.filter(x=>!Object.values(key).includes(x.lab)).forEach(x=>out.push({...l,t:'o ‖ '+x.t,im:'',tb:undefined,ki:0,g:0,r:0,h:0,b:0,nr:0}))
        }else{out.push(l);out.push(mqLine({left,right,key,rows:false},'[відповідність із зображеннями: '+left.length+' / '+right.length+']'))}
        i=end;continue}
    }
    out.push(l);i++
  }
  return out
}
