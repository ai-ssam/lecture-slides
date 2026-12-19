/* ===================== PPTX 가져오기 =====================
   PPTX(압축된 XML 묶음)를 읽어 편집 가능한 슬라이드로 바꿈. 압축 풀기는 PPTX 내보내기 라이브러리에 든 JSZip 사용.
   shortcut: 글상자·사진·기본 도형·선·그룹·배경·메모·레이아웃 장식만 가져옴. 차트·SmartArt·표·동영상·EMF 그림·자유형은 건너뛰고 끝에 알려줌 */
const importPPTX=(()=>{
const RNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const kids=(e,n)=>e?[...e.children].filter(c=>c.localName===n):[];
const kid=(e,n)=>{if(e)for(const c of e.children)if(c.localName===n)return c;return null;};
const at=(e,p)=>{for(const n of p.split('/')){e=kid(e,n);if(!e)return null;}return e;};
const num=(e,a,d)=>{const v=e&&e.getAttribute(a);return v==null||v===''?d:+v;};
const attr=(e,a)=>e?e.getAttribute(a):null;
const rid=(e,a)=>e?(e.getAttributeNS(RNS,a)||e.getAttribute('r:'+a)):null;
const PRST={black:'000000',white:'FFFFFF',red:'FF0000',green:'008000',blue:'0000FF',yellow:'FFFF00',gray:'808080',grey:'808080',orange:'FFA500',purple:'800080'};
const MIME={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',jpe:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',bmp:'image/bmp',webp:'image/webp'};
const CJK=/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3040-\u30ff\u4e00-\u9fff]/;
const resolve=(base,t)=>{if(t.startsWith('/'))return t.slice(1);const ps=base.split('/');ps.pop();for(const s of t.split('/')){if(s==='..')ps.pop();else if(s&&s!=='.')ps.push(s);}return ps.join('/');};

/* ---- 색 ---- */
const hexRGB=h=>{h=String(h||'000000').replace('#','');if(h.length===3)h=h.replace(/./g,'$&$&');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)||0);};
const rgbHex=c=>'#'+c.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('').toUpperCase();
function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6;}return [h,s,l];}
function hsl2rgb(h,s,l){if(!s)return [l*255,l*255,l*255];const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=t=>{t=(t%1+1)%1;return 255*(t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p);};return [f(h+1/3),f(h),f(h-1/3)];}
const isClr=x=>/^(srgbClr|schemeClr|sysClr|prstClr|scrgbClr|hslClr)$/.test(x.localName);
function colorOf(e,C,ph){ // e 안의 색 요소 하나를 {c:'#RRGGBB',a} 로
  if(!e)return null;const c=[...e.children].find(isClr);return c?clr(c,C,ph):null;
}
function clr(c,C,ph){
  const n=c.localName,v=attr(c,'val');let rgb,a=1;
  if(n==='srgbClr')rgb=hexRGB(v);
  else if(n==='sysClr')rgb=hexRGB(attr(c,'lastClr')||(v==='window'?'FFFFFF':'000000'));
  else if(n==='prstClr')rgb=hexRGB(PRST[v]||'000000');
  else if(n==='scrgbClr')rgb=['r','g','b'].map(k=>255*Math.min(1,num(c,k,0)/100000));
  else if(n==='hslClr')rgb=hsl2rgb(num(c,'hue',0)/21600000,num(c,'sat',0)/100000,num(c,'lum',0)/100000);
  else if(v==='phClr'){if(!ph)return null;rgb=hexRGB(ph.c);a=ph.a;}
  else rgb=hexRGB(C.theme.colors[C.map[v]||v]||'000000');
  for(const m of c.children){
    const x=num(m,'val',0)/100000,k=m.localName;
    if(k==='alpha'){a=x;continue;}if(k==='alphaMod'){a*=x;continue;}
    if(k==='tint'){rgb=rgb.map(u=>u+(255-u)*(1-x));continue;}if(k==='shade'){rgb=rgb.map(u=>u*x);continue;}
    let [h,s,l]=rgb2hsl(...rgb);
    if(k==='lumMod')l*=x;else if(k==='lumOff')l=Math.min(1,Math.max(0,l+x));else if(k==='satMod')s=Math.min(1,s*x);else continue;
    rgb=hsl2rgb(h,s,l);
  }
  return {c:rgbHex(rgb),a};
}
// 채우기: undefined=지정 없음, null=채우기 없음, {c,a} 단색, {blip} 그림
function fillOfEl(e,C,ph){
  if(!e)return undefined;
  if(kid(e,'noFill'))return null;
  const sf=kid(e,'solidFill');if(sf)return colorOf(sf,C,ph);
  const gf=kid(e,'gradFill');if(gf){const st=kids(kid(gf,'gsLst'),'gs').map(g=>colorOf(g,C,ph)).filter(Boolean);if(st.length){C.approx('그라데이션 → 한 가지 색');const m=st.map(x=>hexRGB(x.c));return {c:rgbHex([0,1,2].map(i=>m.reduce((s,v)=>s+v[i],0)/m.length)),a:Math.min(...st.map(x=>x.a))};}}
  const pf=kid(e,'pattFill');if(pf)return colorOf(kid(pf,'fgClr'),C,ph);
  const bf=kid(e,'blipFill');if(bf)return {blip:bf};
  if(kid(e,'grpFill'))return C.grpFill;
  return undefined;
}
function styleFill(style,C){const fr=kid(style,'fillRef'),i=num(fr,'idx',0);if(!i)return null;const pc=colorOf(fr,C),el=i>=1001?C.theme.bgFill[i-1001]:C.theme.fill[i-1],f=fillOfEl(el,C,pc);return f===undefined?pc:f;}
function shapeLine(spPr,style,C){
  const ln=kid(spPr,'ln'),lr=kid(style,'lnRef'),li=num(lr,'idx',0),tln=li?C.theme.ln[li-1]:null;
  let f=fillOfEl(ln,C);if(f===undefined&&tln){const pc=colorOf(lr,C);f=fillOfEl(tln,C,pc);if(f===undefined)f=pc;}
  if(!f||f.blip)return null;
  const w=num(ln,'w',num(tln,'w',9525)),pd=kid(ln,'prstDash')||kid(tln,'prstDash'),dv=attr(pd,'val')||'solid';
  const end=n=>{const e=kid(ln,n);return !!e&&(attr(e,'type')||'none')!=='none';};
  return {c:f.c,a:f.a,w:Math.max(.75,w*C.S),dash:dv==='solid'?0:/^(sysDot|dot)$/.test(dv)?2:1,head:end('headEnd'),tail:end('tailEnd')};
}

/* ---- 테마·글자 스타일 ---- */
function readTheme(doc){
  const T={colors:{},major:{},minor:{},fill:[],ln:[],bgFill:[]};if(!doc)return T;
  const cs=doc.getElementsByTagNameNS('*','clrScheme')[0];
  if(cs)for(const c of cs.children){const x=c.firstElementChild;if(x)T.colors[c.localName]=x.localName==='sysClr'?(attr(x,'lastClr')||'000000'):(attr(x,'val')||'000000');}
  for(const k of ['major','minor']){const f=doc.getElementsByTagNameNS('*',k+'Font')[0];if(!f)continue;const hang=kids(f,'font').find(x=>attr(x,'script')==='Hang');T[k]={latin:attr(kid(f,'latin'),'typeface')||'',ea:attr(kid(f,'ea'),'typeface')||(hang?attr(hang,'typeface'):'')||''};}
  const fs=doc.getElementsByTagNameNS('*','fmtScheme')[0];
  if(fs){T.fill=[...(kid(fs,'fillStyleLst')||{children:[]}).children];T.ln=[...(kid(fs,'lnStyleLst')||{children:[]}).children];T.bgFill=[...(kid(fs,'bgFillStyleLst')||{children:[]}).children];}
  return T;
}
const typeface=(e,C,cjk)=>{
  if(!e)return null;const pick=n=>{const f=attr(kid(e,n),'typeface');if(!f)return null;const m=/^\+(mj|mn)-(lt|ea|cs)$/.exec(f);if(!m)return f;const t=C.theme[m[1]==='mj'?'major':'minor'];return (m[2]==='ea'?t.ea:t.latin)||t.latin||null;};
  return cjk?(pick('ea')||pick('latin')):(pick('latin')||pick('ea'));
};
function readText(tb,chain,bodyChain,C,isTitle,ownN){ // ownN: chain 앞쪽 몇 개까지가 도형 자신의 서식인지(그 뒤 기본값보다 도형 스타일 글자색이 먼저)
  // chain: lstStyle 비슷한 요소들(lvlNpPr를 가짐) 우선순위 순 · bodyChain: bodyPr 우선순위 순
  const bp=k=>{for(const b of bodyChain){const v=attr(b,k);if(v!=null)return v;}return null;};
  const bkid=k=>{for(const b of bodyChain){const v=kid(b,k);if(v)return v;}return null;};
  const ins={l:+(bp('lIns')??91440)*C.S,t:+(bp('tIns')??45720)*C.S,r:+(bp('rIns')??91440)*C.S,b:+(bp('bIns')??45720)*C.S};
  const na=bkid('normAutofit'),scale=na?num(na,'fontScale',100000)/100000:1;
  const out={paras:[],ins,anchor:bp('anchor')||'t',wrap:bp('wrap')!=='none',spAuto:!!bkid('spAutoFit'),rot:num(bodyChain[0],'rot',0)};
  const counters={};
  for(const p of kids(tb,'p')){
    const pPr=kid(p,'pPr'),lvl=num(pPr,'lvl',0),lv=chain.map(ls=>kid(ls,'lvl'+(lvl+1)+'pPr')),pc=[pPr,...lv].filter(Boolean),own=[pPr,...lv.slice(0,ownN)].filter(Boolean);
    const pa=k=>{for(const x of pc){const v=attr(x,k);if(v!=null)return v;}return null;};
    const pk=(...ns)=>{for(const x of pc)for(const n of ns){const v=kid(x,n);if(v)return v;}return null;};
    const dr=pc.map(x=>kid(x,'defRPr')).filter(Boolean),drOwn=own.map(x=>kid(x,'defRPr')).filter(Boolean);
    const ls=pk('lnSpc');let lh=null;if(ls){const pct=at(ls,'spcPct'),pts=at(ls,'spcPts');if(pct)lh={pct:num(pct,'val',100000)/100000};else if(pts)lh={pts:num(pts,'val',0)/100};}
    const bu=pk('buNone','buChar','buAutoNum');let bullet='';
    if(bu&&bu.localName==='buChar')bullet=(attr(bu,'char')||'•')+' ';
    else if(bu&&bu.localName==='buAutoNum'){const t=attr(bu,'type')||'arabicPeriod',n=(counters[lvl]=(counters[lvl]||num(bu,'startAt',1)-1)+1);bullet=(/alphaLc/.test(t)?String.fromCharCode(96+n):/alphaUc/.test(t)?String.fromCharCode(64+n):n)+(/ParenR/.test(t)?') ':/ParenBoth/.test(t)?') ':'. ');}
    for(const k in counters)if(+k>lvl)delete counters[k];
    if(!bu||bu.localName!=='buAutoNum')delete counters[lvl];
    const runs=[];
    const prop=(rPr,t)=>{
      const rc=[rPr,...dr].filter(Boolean),ra=k=>{for(const x of rc){const v=attr(x,k);if(v!=null)return v;}return null;};
      const fc=x=>{const f=kid(x,'solidFill');if(f)return colorOf(f,C);if(kid(x,'gradFill'))return fillOfEl(x,C);return null;};
      let c=null;for(const x of [rPr,...drOwn].filter(Boolean)){c=fc(x);if(c)break;}
      if(!c)c=C.fontColor;if(!c)for(const x of rc){c=fc(x);if(c)break;}
      if(!c)c=colorOf({children:[{localName:'schemeClr',getAttribute:k=>k==='val'?'tx1':null,children:[]}]},C);
      const cjk=CJK.test(t);let ff=null;for(const x of rc){ff=typeface(x,C,cjk);if(ff)break;}
      if(!ff){const th=C.theme[isTitle?'major':'minor'];ff=(cjk?th.ea:th.latin)||th.latin||null;}
      const hl=kid(rPr,'highlight'),cap=ra('cap');
      return {t:cap==='all'?t.toUpperCase():t,sz:+(ra('sz')??1800)/100*scale,b:/^(1|true)$/.test(ra('b')||''),i:/^(1|true)$/.test(ra('i')||''),u:(ra('u')||'none')!=='none',s:(ra('strike')||'noStrike')!=='noStrike',c:c.c,a:c.a,ff,hl:hl?colorOf(hl,C):null};
    };
    for(const r of p.children){
      if(r.localName==='r'||r.localName==='fld'){const t=(kid(r,'t')||{textContent:''}).textContent;if(t)runs.push(prop(kid(r,'rPr'),t));}
      else if(r.localName==='br')runs.push(prop(kid(r,'rPr'),'\n'));
    }
    const end=prop(kid(p,'endParaRPr'),' ');
    if(bullet&&runs.length)runs.unshift({...runs[0],t:'   '.repeat(lvl)+bullet,hl:null,u:false,s:false});
    out.paras.push({algn:pa('algn')||'l',lh,runs,end});
  }
  return out;
}

/* ---- 도형 → 강의슬라이드 객체 ---- */
const ALIGN={l:'left',ctr:'center',r:'right',just:'left',dist:'center'};
function textObj(T,box,C,box2){
  // box2: 글상자 바탕 {fill,line,radius}
  const runs=[];T.paras.forEach((p,i)=>{if(i){const pr=runs[runs.length-1]||p.end;runs.push({...pr,t:'\n',hl:null});}if(p.runs.length)runs.push(...p.runs);else if(i===0)runs.push({...p.end,t:''});});
  const text=runs.map(r=>r.t).join('');if(!text.trim())return null;
  const pt2px=12700*C.S,tally=k=>{const m=new Map();for(const r of runs){if(r.t==='\n')continue;const v=r[k];m.set(v,(m.get(v)||0)+r.t.length);}let best=null,bn=-1;for(const [v,n] of m)if(n>bn){bn=n;best=v;}return best;};
  const base={sz:tally('sz'),c:tally('c'),b:tally('b'),i:tally('i'),u:tally('u'),s:tally('s'),ff:tally('ff')};
  for(const r of runs)if(r.ff)C.fonts.add(r.ff);
  const p0=T.paras.find(p=>p.runs.length)||T.paras[0],lh=p0&&p0.lh?(p0.lh.pct!=null?1.2*p0.lh.pct:Math.max(.8,p0.lh.pts/(base.sz||18))):1.2;
  const o={id:uid(),t:'text',x:box.x,y:box.y,text,size:(base.sz||18)*pt2px,color:base.c||'#000000',bold:base.b?1:0,italic:base.i?1:0,underline:base.u?1:0,strike:base.s?1:0,align:ALIGN[p0?p0.algn:'l']||'left',lh,font:'sans',outline:0,outlineC:'#FFFFFF',shadow:0,
    bg:'#FFFFFF',bgA:0,boxW:0,boxC:'#000000',boxR:0,boxPad:0,padX:T.ins.l,padY:T.ins.t,fw:Math.max(8,box.w)};
  if(base.ff)o.ff=base.ff;
  const rr=[];let diff=false;
  for(const r of runs){const x={t:r.t};if(Math.abs(r.sz-base.sz)>.01){x.z=r.sz*pt2px;diff=true;}if(r.c!==base.c){x.c=r.c;diff=true;}if(r.b!==base.b){x.b=r.b?1:0;diff=true;}if(r.i!==base.i){x.i=r.i?1:0;diff=true;}if(r.u!==base.u){x.u=r.u?1:0;diff=true;}if(r.s!==base.s){x.s=r.s?1:0;diff=true;}if(r.hl){x.bg=r.hl.c;diff=true;}
    const l=rr[rr.length-1];if(l&&RUN_KEYS.every(k=>l[k]===x[k]))l.t+=x.t;else rr.push(x);}
  if(diff)o.runs=rr;
  if(box2&&(box2.fill||box2.line)){
    if(box2.fill){o.bg=box2.fill.c;o.bgA=box2.fill.a;}
    if(box2.line){o.boxW=box2.line.w;o.boxC=box2.line.c;}
    if(box2.sh)o.bsh=1;o.boxR=box2.radius||0;o.fh=Math.max(8,box.h);o.va=T.anchor==='ctr'?'m':T.anchor==='b'?'b':'t';
  }else{
    if(!T.wrap){delete o.fw;const m=textMetrics(o);o.x=o.align==='center'?box.x+(box.w-m.w)/2:o.align==='right'?box.x+box.w-m.w:box.x;}
    const m=textMetrics(o);if(T.anchor==='ctr')o.y=box.y+(box.h-m.h)/2;else if(T.anchor==='b')o.y=box.y+box.h-m.h;
  }
  return o;
}
const radiusOf=(geom,box)=>{const prst=attr(geom,'prst');if(prst!=='roundRect'&&prst!=='round2SameRect'&&prst!=='round1Rect'&&prst!=='snipRoundRect')return 0;const gd=kids(kid(geom,'avLst'),'gd')[0],adj=gd?+(/val\s+(-?\d+)/.exec(attr(gd,'fmla'))||[0,16667])[1]:16667;return Math.max(0,Math.min(.5,adj/100000))*Math.min(box.w,box.h);};
function rotPt(x,y,cx,cy,deg){const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r),dx=x-cx,dy=y-cy;return [cx+dx*c-dy*s,cy+dx*s+dy*c];}

async function picObj(pic,box,C,xf){
  const bf=kid(pic,'blipFill'),blip=kid(bf,'blip');if(!blip)return null;
  const svg=blip.getElementsByTagNameNS('*','svgBlip')[0];let id=rid(svg,'embed')||rid(blip,'embed');
  if(!id){C.skip('링크된 그림');return null;}
  const fx={};
  for(const e of blip.children){
    if(e.localName==='duotone'){const cs=[...e.children].filter(isClr).map(x=>clr(x,C));if(cs.length===2)fx.duo=cs;}
    else if(e.localName==='clrChange'){const f=[...(kid(e,'clrFrom')||{children:[]}).children].find(isClr),t=[...(kid(e,'clrTo')||{children:[]}).children].find(isClr);if(f&&t)fx.chg={f:clr(f,C),t:clr(t,C)};}
    else if(e.localName==='grayscl')fx.gray=1;
  }
  const hasFx=Object.keys(fx).length>0;
  let aid=await C.asset(hasFx?rid(blip,'embed'):id,hasFx?fx:null);
  if(!aid&&svg){aid=await C.asset(rid(blip,'embed'),hasFx?fx:null);}
  if(!aid)return null;

  const sr=kid(bf,'srcRect'),cr=k=>Math.max(0,num(sr,k,0)/100000),am=kid(blip,'alphaModFix');
  const spPr=kid(pic,'spPr'),line=shapeLine(spPr,kid(pic,'style'),C),geom=kid(spPr,'prstGeom');
  const o={id:uid(),t:'img',src:aid,x:box.x,y:box.y,w:Math.max(1,box.w),h:Math.max(1,box.h),bw:line?line.w:0,bc:line?line.c:'#111111',radius:attr(geom,'prst')==='ellipse'?Math.min(box.w,box.h)/2:radiusOf(geom,box),shadow:at(spPr,'effectLst/outerShdw')?2:0,opacity:am?num(am,'amt',100000)/100000:1,flip:xf.flipH?1:0};
  let rot=xf.rot;if(xf.flipV){rot+=180;o.flip=o.flip?0:1;}if(rot%360)o.rot=((rot%360)+360)%360;
  if(sr&&(cr('l')||cr('t')||cr('r')||cr('b')))o.crop={l:cr('l'),t:cr('t'),r:cr('r'),b:cr('b')};
  const nv=at(pic,'nvPicPr/nvPr');if(nv&&(kid(nv,'videoFile')||kid(nv,'audioFile')||nv.getElementsByTagNameNS('*','media')[0]))C.skip('동영상·소리 (첫 화면 그림만)');
  return o;
}
function xfrmOf(e){const x=kid(e,'xfrm');if(!x)return null;const off=kid(x,'off'),ext=kid(x,'ext');if(!off||!ext)return null;return {x:num(off,'x',0),y:num(off,'y',0),cx:num(ext,'cx',0),cy:num(ext,'cy',0),rot:num(x,'rot',0)/60000,flipH:attr(x,'flipH')==='1',flipV:attr(x,'flipV')==='1',x0:x};}
const boxOf=(xf,tf)=>({x:tf.a*xf.x+tf.b,y:tf.c*xf.y+tf.d,w:xf.cx*tf.a,h:xf.cy*tf.c});

// 도형 트리 하나를 객체들로. ph=true면 자리 표시자(개체 틀)는 레이아웃/마스터에서 위치·서식을 이어받음, 레이아웃·마스터에서는 자리 표시자를 건너뜀
async function walkTree(tree,C,tf,out,gid){
  for(const el of tree.children){
    const n=el.localName;
    if(n==='AlternateContent'){const alt=kid(el,'Fallback')||kid(el,'Choice');if(alt)await walkTree(alt,C,tf,out,gid);continue;}
    if(n==='grpSp'){
      const gx=kid(el,'grpSpPr'),x=kid(gx,'xfrm');let t2=tf;
      if(x){const off=kid(x,'off'),ext=kid(x,'ext'),co=kid(x,'chOff'),ce=kid(x,'chExt'),kx=num(ce,'cx',0)?num(ext,'cx',0)/num(ce,'cx',1):1,ky=num(ce,'cy',0)?num(ext,'cy',0)/num(ce,'cy',1):1;
        t2={a:tf.a*kx,b:tf.a*(num(off,'x',0)-num(co,'x',0)*kx)+tf.b,c:tf.c*ky,d:tf.c*(num(off,'y',0)-num(co,'y',0)*ky)+tf.d};
        if(num(x,'rot',0))C.approx('회전한 그룹 → 회전 없이');}
      const pf=C.grpFill;const gf=fillOfEl(gx,C);if(gf!==undefined&&gf!==C.grpFill)C.grpFill=gf;
      await walkTree(el,C,t2,out,gid||uid());C.grpFill=pf;continue;
    }
    if(n==='graphicFrame'){const u=attr(at(el,'graphic/graphicData'),'uri')||'';C.skip(/table/.test(u)?'표':/chart/.test(u)?'차트':/diagram/.test(u)?'SmartArt':'개체(OLE 등)');continue;}
    if(n==='contentPart'){C.skip('잉크(펜) 그림');continue;}
    if(n!=='sp'&&n!=='pic'&&n!=='cxnSp')continue;
    const nv=kid(el,n==='sp'?'nvSpPr':n==='pic'?'nvPicPr':'nvCxnSpPr'),ph=at(nv,'nvPr/ph');
    if(ph&&!C.slideMode)continue; // 레이아웃·마스터의 개체 틀은 틀일 뿐
    const pi=ph?C.phOf(ph):null;
    const spPr=kid(el,'spPr'),style=kid(el,'style');
    let xf=xfrmOf(spPr)||(pi&&(xfrmOf(kid(pi.lay,'spPr'))||xfrmOf(kid(pi.mas,'spPr'))));
    if(!xf)continue;
    const box=boxOf(xf,tf),objs=[];
    if(n==='pic'){const o=await picObj(el,box,C,xf);if(o)objs.push(o);}
    else{
      const geom=kid(spPr,'prstGeom')||(pi&&(kid(kid(pi.lay,'spPr'),'prstGeom'))),prst=attr(geom,'prst')||(n==='cxnSp'?'line':'rect');
      if(kid(spPr,'custGeom')){C.skip('자유형 도형');}
      let fill=fillOfEl(spPr,C);if(fill===undefined&&pi)fill=fillOfEl(kid(pi.lay,'spPr'),C);if(fill===undefined)fill=styleFill(style,C);
      if(fill&&fill.blip){const o=await picObj({children:[fill.blip],localName:'pic'},box,C,xf).catch(()=>null);if(o)objs.push(o);fill=null;}
      if(fill&&fill.a<=0)fill=null;
      const line=shapeLine(spPr,style,C);
      const isLine=n==='cxnSp'||/^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/.test(prst);
      if(isLine){
        if(line){if(/^(bent|curved)/.test(prst))C.approx('꺾인 연결선 → 직선');
          let x1=box.x,y1=box.y,x2=box.x+box.w,y2=box.y+box.h;if(xf.flipH)[x1,x2]=[x2,x1];if(xf.flipV)[y1,y2]=[y2,y1];
          if(xf.rot){const cx=box.x+box.w/2,cy=box.y+box.h/2;[x1,y1]=rotPt(x1,y1,cx,cy,xf.rot);[x2,y2]=rotPt(x2,y2,cx,cy,xf.rot);}
          if(line.head&&!line.tail){[x1,x2]=[x2,x1];[y1,y2]=[y2,y1];}
          objs.push({id:uid(),t:'arrow',x1,y1,x2,y2,stroke:line.c,sw:line.w,dash:line.dash,head:line.head&&line.tail?2:(line.head||line.tail)?1:0});}
      }else{
        const txb=kid(el,'txBody');let T=null;
        if(txb){
          const isTitle=pi&&/title/i.test(pi.type),chain=[kid(txb,'lstStyle')];
          if(pi){chain.push(at(pi.lay,'txBody/lstStyle'),at(pi.mas,'txBody/lstStyle'),pi.txStyle);}else chain.push(C.otherStyle,C.defStyle);
          const fr=kid(style,'fontRef');C.fontColor=fr?colorOf(fr,C):null;
          const ch=chain.filter(Boolean);T=readText(txb,ch,[kid(txb,'bodyPr'),pi&&at(pi.lay,'txBody/bodyPr'),pi&&at(pi.mas,'txBody/bodyPr')].filter(Boolean),C,isTitle,pi?ch.length:(kid(txb,'lstStyle')?1:0));
          C.fontColor=null;
        }
        const hasText=T&&T.paras.some(p=>p.runs.some(r=>r.t.trim()));
        const boxy=/^(rect|roundRect|round2SameRect|round1Rect|snipRoundRect|flowChartProcess|flowChartAlternateProcess)$/.test(prst);
        const radius=radiusOf(geom,box),sh=at(spPr,'effectLst/outerShdw')?1:0;
        if(hasText&&boxy){const o=textObj(T,box,C,{fill,line,radius,sh});if(o)objs.push(o);}
        else{
          if(fill||line){
            if(prst==='ellipse'||prst==='flowChartConnector')objs.push({id:uid(),t:'ellipse',x:box.x,y:box.y,w:box.w,h:box.h,stroke:line?line.c:'#000000',sw:line?line.w:0,fill:fill?fill.c:'#FFFFFF',fillA:fill?fill.a:0,dash:line?line.dash:0,shadow:sh});
            else if(prst==='mathMultiply'){const c=fill||line,gd=kids(kid(geom,'avLst'),'gd')[0],adj=gd?+(/val\s+(-?\d+)/.exec(attr(gd,'fmla'))||[0,23520])[1]:23520,ix=box.w*.2402,iy=box.h*.2402,sw=Math.max(1,Math.min(box.w,box.h)*adj/100000); // 표준 모양 정의: 팔 중심선은 가로·세로 24%~76%
              objs.push({id:uid(),t:'arrow',x1:box.x+ix,y1:box.y+iy,x2:box.x+box.w-ix,y2:box.y+box.h-iy,stroke:c.c,sw,dash:0,head:0},{id:uid(),t:'arrow',x1:box.x+box.w-ix,y1:box.y+iy,x2:box.x+ix,y2:box.y+box.h-iy,stroke:c.c,sw,dash:0,head:0});}
            else{if(!boxy&&!kid(spPr,'custGeom'))C.approx('특수 모양('+prst+') → 사각형');
              objs.push({id:uid(),t:'rect',x:box.x,y:box.y,w:box.w,h:box.h,stroke:line?line.c:'#000000',sw:line?line.w:0,fill:fill?fill.c:'#FFFFFF',fillA:fill?fill.a:0,dash:line?line.dash:0,radius,shadow:sh});}
          }
          if(hasText){const o=textObj(T,box,C,null);if(o)objs.push(o);}
        }
        if(xf.rot)for(const o of objs)if(o.t!=='arrow')o.rot=((xf.rot%360)+360)%360;
      }
    }
    for(const o of objs){if(gid)o.gid=gid;out.push(o);}
  }
}

function phIndex(doc){
  const m={idx:{},type:{}};if(!doc)return m;
  for(const sp of doc.getElementsByTagNameNS('*','sp')){const ph=at(sp,'nvSpPr/nvPr/ph');if(!ph)continue;const i=attr(ph,'idx'),t=attr(ph,'type')||'body';if(i!=null&&!(i in m.idx))m.idx[i]=sp;if(!(t in m.type))m.type[t]=sp;}
  return m;
}
const MTYPE=t=>t==='ctrTitle'?'title':/^(subTitle|obj|body|tbl|chart|dgm|media|clipArt|pic)$/.test(t)?'body':t;

async function importPPTX(file){
  if(typeof JSZip==='undefined'){toast('압축 모듈을 불러오지 못했어요');return;}
  if(dirty&&!confirm('저장하지 않은 변경이 있어요. PPTX를 새 프로젝트로 열까요?'))return;
  toast('PPTX 여는 중…');
  let zip;try{zip=await JSZip.loadAsync(file);}catch(e){toast('PPTX 파일을 열 수 없어요: '+e.message);return;}
  const xmlCache={};
  const xml=async p=>{if(p in xmlCache)return xmlCache[p];const f=zip.file(p);const d=f?new DOMParser().parseFromString(await f.async('string'),'application/xml'):null;return xmlCache[p]=d;};
  const relsOf=async p=>{const d=await xml(p.replace(/[^/]+$/,'')+'_rels/'+p.split('/').pop()+'.rels'),m={};if(d)for(const r of d.documentElement.children)m[attr(r,'Id')]={t:attr(r,'TargetMode')==='External'?null:resolve(p,attr(r,'Target')||''),type:(attr(r,'Type')||'').split('/').pop()};return m;};
  const pres=await xml('ppt/presentation.xml');if(!pres){toast('PowerPoint 파일이 아니에요');return;}
  const pr=pres.documentElement,presRels=await relsOf('ppt/presentation.xml');
  const sz=at(pr,'sldSz'),cx=num(sz,'cx',12192000),cy=num(sz,'cy',6858000),asp=cx/cy;
  let rk='16:9',bd=9;for(const k in RATIOS){const d=Math.abs(W/RATIOS[k].h-asp);if(d<bd){bd=d;rk=k;}}
  const HH=RATIOS[rk].h,S=Math.min(W/cx,HH/cy),tf0={a:S,b:(W-cx*S)/2,c:S,d:(HH-cy*S)/2};
  const report={skip:new Map(),approx:new Map()},fonts=new Set(),assets={},assetByPath={};
  const tally=(m,k)=>{if(!m.has(k))m.set(k,new Set());m.get(k).add(curNo);};let curNo=0;
  const defStyle=at(pr,'defaultTextStyle');
  const masters={},parts={};
  const partCtx=async(path,kind)=>{ // 마스터·레이아웃·슬라이드 공통 정보
    if(parts[path])return parts[path];
    const doc=await xml(path),rels=await relsOf(path);const P0={path,doc,rels};
    if(kind==='master'){const th=Object.values(rels).find(r=>r.type==='theme');P0.theme=readTheme(th&&await xml(th.t));const cm=at(doc.documentElement,'clrMap');P0.map={};if(cm)for(const a of cm.attributes)P0.map[a.name]=a.value;P0.ph=phIndex(doc);P0.tx=at(doc.documentElement,'txStyles');}
    return parts[path]=P0;
  };
  // 그림 효과를 픽셀로 입힘: clrChange(한 색 투명) → 회색조 → duotone(어두운 색~밝은 색으로 다시 칠함)
  const applyFx=async(url,fx)=>{
    const im=await loadImgURL(url),c=document.createElement('canvas');c.width=im.naturalWidth||1;c.height=im.naturalHeight||1;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
    const id=g.getImageData(0,0,c.width,c.height),d=id.data;
    if(fx.chg){const f=hexRGB(fx.chg.f.c),t=hexRGB(fx.chg.t.c),ta=Math.round(fx.chg.t.a*255);for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-f[0])<=12&&Math.abs(d[i+1]-f[1])<=12&&Math.abs(d[i+2]-f[2])<=12){d[i]=t[0];d[i+1]=t[1];d[i+2]=t[2];d[i+3]=Math.min(d[i+3],ta);}}
    if(fx.gray||fx.duo){const a=fx.duo?hexRGB(fx.duo[0].c):[0,0,0],b=fx.duo?hexRGB(fx.duo[1].c):[255,255,255];for(let i=0;i<d.length;i+=4){const l=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;d[i]=a[0]+(b[0]-a[0])*l;d[i+1]=a[1]+(b[1]-a[1])*l;d[i+2]=a[2]+(b[2]-a[2])*l;}}
    g.putImageData(id,0,0);return c.toDataURL('image/png');
  };
  const asset=async(rels,id,fx)=>{
    const r=rels[id];if(!r||!r.t){tally(report.skip,'링크된 그림');return null;}
    const key=r.t+(fx?'|'+JSON.stringify(fx):'');
    if(key in assetByPath)return assetByPath[key];
    if(!fx)return rawAsset(r);
    const raw=await asset(rels,id,null);if(!raw)return assetByPath[key]=null;
    try{const aid=uid();assets[aid]=await applyFx(assets[raw],fx);return assetByPath[key]=aid;}catch(e){tally(report.approx,'그림 색 효과 → 원래 그림');return assetByPath[key]=raw;}
  };
  const rawAsset=async(r)=>{
    const ext=(r.t.split('.').pop()||'').toLowerCase(),mime=MIME[ext],f=zip.file(r.t);
    if(!mime||!f){tally(report.skip,'지원하지 않는 그림 형식('+ext.toUpperCase()+')');return assetByPath[r.t]=null;}
    let url;
    if(ext==='svg'){const d=new DOMParser().parseFromString(await f.async('string'),'image/svg+xml'),r0=d.documentElement,vb=(attr(r0,'viewBox')||'').split(/[\s,]+/).map(Number);
      if(vb.length===4&&(!r0.getAttribute('width')||/%/.test(r0.getAttribute('width')))){r0.setAttribute('width',vb[2]);r0.setAttribute('height',vb[3]);}
      url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(d));}
    else url='data:'+mime+';base64,'+await f.async('base64');
    if(ext!=='svg'&&imgQ!=='orig'&&url.length>300000){try{url=await shrinkImage(url,imgQ);}catch(e){}}
    const aid=uid();assets[aid]=url;return assetByPath[r.t]=aid;
  };
  const mkC=(part,mp,slideMode,phOf)=>({S,theme:mp.theme,map:{...mp.map},slideMode,phOf,fonts,defStyle,otherStyle:mp.tx&&kid(mp.tx,'otherStyle'),
    asset:(id,fx)=>asset(part.rels,id,fx),skip:k=>tally(report.skip,k),approx:k=>tally(report.approx,k),grpFill:undefined,fontColor:null});
  const bgOf=async(doc,C)=>{
    const bg=at(doc.documentElement,'cSld/bg');if(!bg)return undefined;
    let f;const p=kid(bg,'bgPr');if(p)f=fillOfEl(p,C);else{const br=kid(bg,'bgRef');if(br){const i=num(br,'idx',0),pc=colorOf(br,C),el=i>=1001?C.theme.bgFill[i-1001]:C.theme.fill[i-1];f=fillOfEl(el,C,pc);if(f===undefined)f=pc;}}
    if(f&&f.blip){const blip=kid(f.blip,'blip'),aid=blip&&await C.asset(rid(blip,'embed'));return aid?{img:{id:uid(),t:'img',src:aid,x:0,y:0,w:W,h:HH,bw:0,bc:'#111111',radius:0,shadow:0,opacity:1,flip:0,locked:1}}:undefined;}
    return f||undefined;
  };
  // 레이아웃(+그 마스터) 하나를 강의슬라이드 마스터 하나로
  const masterFor=async layPath=>{
    if(masters[layPath])return masters[layPath];
    const lay=await partCtx(layPath,'layout'),mRel=Object.values(lay.rels).find(r=>r.type==='slideMaster'),mp=await partCtx(mRel.t,'master');
    lay.master=mp;lay.ph=phIndex(lay.doc);
    const objs=[],Cm=mkC(mp,mp,false,null),Cl=mkC(lay,mp,false,null);
    const lo=at(lay.doc.documentElement,'clrMapOvr/overrideClrMapping');if(lo)for(const a of lo.attributes)Cl.map[a.name]=a.value;
    const bg=(await bgOf(lay.doc,Cl))??(await bgOf(mp.doc,Cm));
    if(bg&&bg.img)objs.push(bg.img);
    if(attr(lay.doc.documentElement,'showMasterSp')!=='0')await walkTree(at(mp.doc.documentElement,'cSld/spTree'),Cm,tf0,objs,null);
    await walkTree(at(lay.doc.documentElement,'cSld/spTree'),Cl,tf0,objs,null);
    const name=attr(at(lay.doc.documentElement,'cSld'),'name')||('레이아웃 '+(Object.keys(masters).length+1));
    return masters[layPath]={id:uid(),name,bg:bg&&bg.c?bg.c:'#FFFFFF',type:'blank',objects:objs,notes:'',zorder:1,_lay:lay};
  };
  const ids=kids(at(pr,'sldIdLst'),'sldId').map(e=>presRels[rid(e,'id')]).filter(r=>r&&r.t);
  const slides=[];
  for(let i=0;i<ids.length;i++){
    curNo=i+1;toast('PPTX 가져오는 중… '+curNo+' / '+ids.length);
    const sp=await partCtx(ids[i].t,'slide'),lr=Object.values(sp.rels).find(r=>r.type==='slideLayout');
    const m=lr?await masterFor(lr.t):null,lay=m&&m._lay,mp=lay&&lay.master;
    if(!mp){continue;}
    const phOf=ph=>{const type=attr(ph,'type')||'body',idx=attr(ph,'idx'),mt=MTYPE(type);
      const l=(idx!=null&&lay.ph.idx[idx])||lay.ph.type[type]||null,ms=mp.ph.type[mt]||(l&&mp.ph.type[MTYPE(attr(at(l,'nvSpPr/nvPr/ph'),'type')||'body')])||null;
      return {type,lay:l,mas:ms,txStyle:mp.tx&&kid(mp.tx,mt==='title'?'titleStyle':mt==='body'?'bodyStyle':'otherStyle')};};
    const C=mkC(sp,mp,true,phOf);
    const so=at(sp.doc.documentElement,'clrMapOvr/overrideClrMapping');if(so)for(const a of so.attributes)C.map[a.name]=a.value;
    const objs=[],bg=await bgOf(sp.doc,C);
    if(bg&&bg.img)objs.push(bg.img);
    await walkTree(at(sp.doc.documentElement,'cSld/spTree'),C,tf0,objs,null);
    const s={id:uid(),type:'blank',bg:m.bg,objects:objs,notes:'',zorder:1};
    if(attr(sp.doc.documentElement,'showMasterSp')==='0'){s.master='none';}else s.master=m.id;
    if(bg&&bg.c){s.bg=bg.c;s.bgOwn=1;}else if(bg&&bg.img)s.bgOwn=1;
    const nr=Object.values(sp.rels).find(r=>r.type==='notesSlide');
    if(nr){const nd=await xml(nr.t);if(nd)for(const x of nd.getElementsByTagNameNS('*','sp')){if(attr(at(x,'nvSpPr/nvPr/ph'),'type')==='body'){s.notes=kids(kid(x,'txBody'),'p').map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n').trim();break;}}}
    if(attr(sp.doc.documentElement,'show')==='0')tally(report.approx,'숨긴 슬라이드 → 보이는 슬라이드');
    slides.push(s);
  }
  if(!slides.length){toast('가져올 슬라이드가 없어요');return;}
  const ms=Object.values(masters).filter(m=>slides.some(s=>s.master===m.id)).map(m=>{const x={...m};delete x._lay;return x;});
  const title=file.name.replace(/\.pptx$/i,'');
  loadProject({format:'lecture-slides',version:1,title,ratio:rk,slides,masters:ms,assets,htmls:{}});
  fileHandle=null;markDirty();toast('PPTX를 가져왔어요 · 슬라이드 '+slides.length+'장');
  // 글꼴이 이 컴퓨터에 있는지: 대체 글꼴과 너비가 같으면 없음
  const cv=document.createElement('canvas').getContext('2d'),wd=f=>{cv.font=f;return cv.measureText('가나다라 ABCabc 123').width;};
  const missing=[...fonts].filter(f=>['monospace','serif'].every(g=>Math.abs(wd('40px "'+f.replace(/"/g,'')+'",'+g)-wd('40px '+g))<.5));
  const list=(m,head)=>m.size?'<h4>'+head+'</h4><ul>'+[...m].map(([k,v])=>'<li>'+esc(k)+' <span style="color:var(--mut)">('+[...v].slice(0,12).join(', ')+([...v].length>12?' …':'')+'번 슬라이드)</span></li>').join('')+'</ul>':'';
  const html='<h3>PPTX 가져오기 결과</h3><p>슬라이드 '+slides.length+'장, 레이아웃 '+ms.length+'개(마스터로), 그림 '+Object.keys(assets).length+'개를 가져왔어요.</p>'
    +list(report.skip,'가져오지 못한 것')+list(report.approx,'모양이 조금 달라진 것')
    +(missing.length?'<h4>이 컴퓨터에 없는 글꼴</h4><p>'+missing.map(esc).join(', ')+' — 설치하면 원래 모양에 가까워져요. 지금은 기본 고딕으로 보여요.</p>':'')
    +'<p class="hint">저장하지 않은 새 프로젝트예요. 「저장」으로 .lecture 파일로 저장하세요.</p><div class="row"><button id="pxOk">확인</button></div>';
  const md=modal(html,'pptx');md.addEventListener('click',e=>{if(e.target.id==='pxOk')closeModal();});
  return {slides:slides.length,masters:ms.length,assets:Object.keys(assets).length,skip:[...report.skip.keys()],approx:[...report.approx.keys()],missing};
}
$('#bPptxIn').onclick=()=>$('#fPptx').click();
$('#fPptx').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)importPPTX(f);});
return importPPTX;
})();
