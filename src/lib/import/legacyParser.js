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
function prepLines(L,keyMap){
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
   its.push({s:sy(i.str),bl:/^[o•○●□■◦▪‣\uF000-\uF0FF]$/.test(sy(i.str).trim()),x:t[4],y:t[5],w:i.width,h,g:gr[0],r:gr[1],b:/bold|black|heavy|semibold|demi/i.test(nm),l:R.some(r=>cx>=r[0]-2&&cx<=r[2]+2&&cy>=r[1]-2&&cy<=r[3]+2)})});
  const crop=(xa,ya,xb,yb)=>{if(!cvx)return'';try{const[a,b]=pdfjsLib.Util.applyTransform([xa,ya],vp.transform),[c,d]=pdfjsLib.Util.applyTransform([xb,yb],vp.transform),X=Math.max(0,Math.floor(Math.min(a,c))),Y=Math.max(0,Math.floor(Math.min(b,d))),W=Math.min(cvx.canvas.width-X,Math.ceil(Math.abs(c-a))),H=Math.min(cvx.canvas.height-Y,Math.ceil(Math.abs(d-b)));if(W<4||H<4)return'';
   const id=cvx.getImageData(X,Y,W,H),dd=id.data;for(let k=0;k<dd.length;k+=4){const v=(dd[k]>200&&dd[k+1]>200&&dd[k+2]<170)?255:Math.min(dd[k],dd[k+1],dd[k+2]);dd[k]=dd[k+1]=dd[k+2]=v}let x0=W,y0=H,x1=-1,y1=-1;
   for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){const k=(yy*W+xx)*4;if(Math.min(dd[k],dd[k+1],dd[k+2])<235){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;if(yy>y1)y1=yy}}
   if(x1<0)return'';const pw=x1-x0+9,ph=y1-y0+9,c2=document.createElement('canvas');c2.width=pw;c2.height=ph;const k2=c2.getContext('2d');k2.fillStyle='#fff';k2.fillRect(0,0,pw,ph);k2.putImageData(id,4-x0,4-y0,x0,y0,x1-x0+1,y1-y0+1);return c2.toDataURL(pw*ph<60000?'image/png':'image/jpeg',.85)}catch(e){return''}};
  its.sort((a,b)=>b.y-a.y||a.x-b.x);let cur=null;const gl=[];
  its.forEach(i=>{if(cur&&Math.abs(i.y-cur.y)<((i.bl||cur.bl)?i.h*.9:Math.max(2,i.h*.4))){cur.i.push(i);cur.bl=cur.bl||i.bl}else{cur={y:i.y,bl:i.bl,i:[i]};gl.push(cur)}});
  gl.forEach(g=>{g.i.sort((a,b)=>a.x-b.x);let t='',n=0,bc=0,lc=0,gc=0,rc=0,e=null,pv=null;g.gap=0;
   g.i.forEach(i=>{const k=i.s.trim().length;if(e!==null&&i.x-e>i.h*.15&&!/\s$/.test(t)&&!/^\s/.test(i.s))t+=' ';if(e!==null&&i.x-e>i.h*.5&&!pv.bl)g.gap=1;t+=i.s;e=i.x+i.w;pv=i;n+=k;if(i.b)bc+=k;if(i.l)lc+=k;if(i.g)gc+=k;if(i.r)rc+=k});
   g.t=t.replace(/\s+/g,' ').trim();g.n=n;g.bc=bc;g.lc=lc;g.gc=gc;g.rc=rc;g.hh=Math.max(...g.i.map(i=>i.h));g.bl=g.i[0].bl;if(g.bl){if(g.i[0].g)g.gc=g.n;else if(g.i[0].r)g.rc=g.n}});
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
  gl.forEach(g=>{if(!g.drop&&g.t&&!/^\d{1,3}$/.test(g.t))L.push({t:g.t,n:g.n,b:g.bc,h:g.lc,g:g.gc,r:g.rc,im:g.im||'',gp:g.gap})})}
 let q=null,o=null;const Q=[],fin=()=>{if(q)Q.push(q)};
 const keyMap={};const L2=prepLines(L,keyMap);L2.forEach(l=>{let m;if(q&&!QR.test(l.t))q.src+='\n'+l.t;
  if((m=KR.exec(l.t))){if(q){q.k=m[1];o=null;q.kd=1}return}
  if((m=QR.exec(l.t))){fin();q={t:l.t.slice(m[0].length),src:l.t,no:+(m[0].match(/\d+/)||[0])[0],gp:l.gp?1:0,im:l.im?[l.im]:[],o:[],a:[],k:''};o=null;return}
  if(!q||q.kd)return;
  if((m=OR.exec(l.t))){o={t:l.t.slice(m[0].length),l:m[1]||'',n:l.n,b:l.b,h:l.h,g:l.g||0,r:l.r||0,im:l.im||''};q.o.push(o)}
  else if(o){o.t+=' '+l.t;o.n+=l.n;o.b+=l.b;o.h+=l.h;o.g+=l.g||0;o.r+=l.r||0}else{q.t+=' '+l.t;if(l.im)q.im.push(l.im);if(l.gp)q.gp=1}});
 fin();
 const good=Q.map(q=>{q.o=q.o.map(x=>({t:x.t.trim(),l:x.l,im:x.im,c:false,b:x.b/Math.max(x.n,1)>.5,h:x.h/Math.max(x.n,1)>.5,g:x.g/Math.max(x.n,1)>.5,r:x.r/Math.max(x.n,1)>.5})).filter(x=>x.t||x.im);return q}).filter(q=>q.t.trim());
 const sc=k=>good.filter(q=>{const c=q.o.filter(x=>x[k]).length;return q.o.length>1&&c>0&&c<q.o.length}).length,mc=k=>good.reduce((s,q)=>s+q.o.filter(x=>x[k]).length,0),NM={h:'виділення маркером',g:'зелений колір',b:'жирний шрифт',r:'червоний колір'};
 const tot=good.reduce((s,q)=>s+q.o.length,0);let mk2='h',best=0;['h','g','b','r'].forEach(k=>{const s=sc(k);if(k==='r'&&mc(k)*2>tot)return;if(s>best||(s&&s===best&&mc(k)<mc(mk2))){best=s;mk2=k}});
 const how=best?NM[mk2]:'позначок правильних не знайдено';
 good.forEach(q=>{if(!q.k&&keyMap[q.no]&&q.o.length)q.k=keyMap[q.no];const ks=q.k&&q.o.length?keyIdx(q):null,ms=ks?null:[mk2,'h','g','b'].find(k=>{const c=q.o.filter(x=>x[k]).length;return c>0&&c<q.o.length});
  q.o.forEach((x,i)=>{x.c=ks?ks.has(i):(ms?!!x[ms]:false);delete x.b;delete x.h;delete x.g;delete x.r});
  if(!q.o.length&&q.k)q.a=q.k.split(/[;|]/).map(s=>s.trim()).filter(Boolean);
  q.t=q.t.replace(/\s*<\/?pre>\s*/gi,'\n').trim();q.io=q.gp&&q.im.length?1:0;if(!q.io)q.im=[];q.src=q.src.slice(0,1500);q.fl=0;delete q.gp;delete q.k;delete q.kd;q.id=uid()});
 const gp=[];let pv=0;good.forEach(q=>{if(pv&&q.no>pv+1)for(let x=pv+1;x<q.no&&gp.length<30;x++)gp.push(x);if(q.no)pv=q.no});return{qs:good,how,gaps:gp}}
async function parseDocx(f,cb){
 
 const z=await JSZip.loadAsync(await f.arrayBuffer()),rd=async n=>{const e=z.file(n);return e?new DOMParser().parseFromString(await e.async('string'),'application/xml'):null};
 const doc=await rd('word/document.xml');if(!doc)throw 0;
 const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',g=(e,n)=>e.getElementsByTagNameNS(W,n),at=(e,n)=>(e&&e.getAttributeNS(W,n))||'';
 const num=await rd('word/numbering.xml'),sty=await rd('word/styles.xml'),ab={},nm={},ss={},cn={},lines=[];
 const fv=(f,v)=>/lowerLetter/.test(f)?String.fromCharCode(97+(v-1)%26):/upperLetter/.test(f)?String.fromCharCode(65+(v-1)%26):/russian|ukrain|cyril/i.test(f)?(/upper/i.test(f)?CL[(v-1)%7].toUpperCase():CL[(v-1)%7]):v;
 if(num){for(const a of g(num,'abstractNum')){const o={};for(const l of g(a,'lvl')){const v=n=>{const e=g(l,n)[0];return e?at(e,'val'):''};o[+at(l,'ilvl')]={f:v('numFmt')||'decimal',s:+(v('start')||1),t:v('lvlText')}}ab[at(a,'abstractNumId')]=o}
  for(const n of g(num,'num'))nm[at(n,'numId')]=at(g(n,'abstractNumId')[0],'val')}
 if(sty)for(const s of g(sty,'style')){const np=g(s,'numPr')[0];if(np){const ni=g(np,'numId')[0],il=g(np,'ilvl')[0];ss[at(s,'styleId')]={n:at(ni,'val'),l:il?+at(il,'val'):0}}}
 const hx=cv=>{const m=/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cv);if(!m)return[0,0];const[R,G,B]=[1,2,3].map(i=>parseInt(m[i],16));return[G>R+30&&G>B+30?1:0,R>G+60&&R>B+60?1:0]};
 const flag=r=>{const pr=r&&g(r,'rPr')[0];if(!pr)return[0,0,0,0];const on=n=>{const e=g(pr,n)[0];return e&&!/^(0|false|none)$/i.test(at(e,'val'))?1:0};
  const sh=g(pr,'shd')[0],cv=at(g(pr,'color')[0],'val');
  return[on('b'),(on('highlight')||(sh&&!/^(auto|ffffff|)$/i.test(at(sh,'fill'))?1:0))?1:0,...hx(cv)]};
 const ps=g(doc,'p'),tot=ps.length;let k=0;
 for(const p of ps){
  let lab='',nid='',lv=0;const pp=g(p,'pPr')[0],np=pp&&g(pp,'numPr')[0];
  if(np){nid=at(g(np,'numId')[0],'val');lv=+at(g(np,'ilvl')[0],'val')||0}
  else if(pp){const s=ss[at(g(pp,'pStyle')[0],'val')];if(s){nid=s.n;lv=s.l}}
  if(nid&&nid!=='0'&&ab[nm[nid]]){const L=ab[nm[nid]],c=cn[nid]||(cn[nid]=[]),d=L[lv]||{f:'decimal',s:1,t:'%'+(lv+1)+'.'};
   c.length=lv+1;c[lv]=c[lv]==null?d.s:c[lv]+1;
   lab=d.f==='bullet'?'• ':d.t.replace(/%(\d)/g,(m,i)=>fv((L[i-1]||d).f,c[i-1]==null?1:c[i-1]));
   if(d.f!=='bullet'&&!/[.)\]]\s*$/.test(lab))lab+='.';lab+=' '}
  let t='',n=0,b=0,h=0,gg=0,rr=0,first=true;
  const fl=()=>{t=t.replace(/\s+/g,' ').trim();if(t){lines.push({t:(first?lab:'')+t,n,b,h,g:gg,r:rr});first=false}t='';n=b=h=gg=rr=0};
  for(const c of p.getElementsByTagName('*')){const ln=c.localName;if(ln!=='t'&&ln!=='tab'&&ln!=='br')continue;if(ln==='br'&&!/page|column/.test(at(c,'type'))){fl();continue}const[fb,fh,fg,fr]=flag(c.parentNode),s=ln==='t'?c.textContent:' ',l=s.trim().length;t+=s;n+=l;if(fb)b+=l;if(fh)h+=l;if(fg)gg+=l;if(fr)rr+=l}
  fl();
  if(++k%300===0){cb&&cb(k,tot);await new Promise(r=>setTimeout(r))}}
 return parsePdf(f,cb,lines)}

export { parsePdf, parseDocx }
