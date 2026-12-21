
/* ===================== HTML 가져오기 ===================== */
const SKIP=new Set(['SCRIPT','STYLE','SVG','NOSCRIPT','TEMPLATE','IFRAME','CANVAS','VIDEO','AUDIO','TEXTAREA','INPUT','SELECT','OPTION','BUTTON','HEAD']);
const INLINE=new Set(['B','I','EM','STRONG','SPAN','BR','A','CODE','SMALL','SUP','SUB','MARK','U','S','FONT','TIME','ABBR','WBR']);
const CANDS=['.reveal .slides section:not(:has(section))','section.slide','.slide','.slides > *','[data-slide]','body > section','main > section','.page','section'];
function isUnit(el){if(!el.textContent.trim())return false;for(const d of el.querySelectorAll('*'))if(!INLINE.has(d.tagName))return false;return true;}
function tagUnits(root){let n=0;const walk=el=>{for(const c of [...el.children]){if(SKIP.has(c.tagName.toUpperCase()))continue;if(isUnit(c))c.setAttribute('data-ls-id','t'+(++n));else walk(c);}};walk(root);return n;}
function countSel(doc,sel){try{return sel?doc.querySelectorAll(sel).length:1;}catch(e){return 0;}}
function detectSlides(doc){for(const s of CANDS){const n=countSel(doc,s);if(n>=2&&n<=300)return {sel:s,count:n};}return {sel:'',count:1};}
function openImportDialog(text,name){
  const doc=new DOMParser().parseFromString(text,'text/html'),det=detectSlides(doc);
  const m=modal('<h3>HTML 가져오기</h3><p>'+esc(name)+'</p><p>슬라이드를 <b id="ic">'+det.count+'</b>장으로 나눌 수 있어요. 나누는 기준(CSS 선택자)</p><input type="text" id="isel" value="'+esc(det.sel)+'" placeholder="예: .slide  (비우면 한 장으로 가져와요)"><p class="hint">글자 수정과 필기는 가져온 뒤에도 가능해요. 스타일·스크립트가 한 파일에 들어 있는 HTML이 가장 정확해요. 인터넷에서 불러오는 글꼴/라이브러리는 온라인일 때만 보여요.</p><div class="row"><button class="pri" id="iok">가져오기</button><button id="ino">취소</button></div>');
  $('#isel',m).addEventListener('input',()=>{$('#ic',m).textContent=countSel(doc,$('#isel',m).value.trim());});
  $('#ino',m).onclick=closeModal;
  $('#iok',m).onclick=()=>{const sel=$('#isel',m).value.trim();closeModal();doImport(text,name,sel);};
}
function doImport(text,name,sel){
  const doc=new DOMParser().parseFromString(text,'text/html');
  tagUnits(doc.body);
  const n=sel?countSel(doc,sel):1;if(sel&&!n){toast('선택자와 맞는 슬라이드가 없어요');return;}
  const hid=uid();P.htmls[hid]='<!DOCTYPE html>\n'+doc.documentElement.outerHTML;
  const news=[];for(let i=0;i<(sel?n:1);i++)news.push({id:uid(),type:'html',master:'none',bg:'#FFFFFF',htmlId:hid,sel:sel||'',pick:sel?i:-1,textEdits:{},objects:[],notes:'',label:name});
  snap();
  const only=P.slides.length===1&&P.slides[0].type==='blank'&&!P.slides[0].objects.length;
  if(only){P.slides=news;cur=0;}else{P.slides.splice(cur+1,0,...news);cur++;}
  go(cur);toast('HTML 슬라이드 '+news.length+'장을 가져왔어요');news.forEach(queueThumb);
}

/* ===================== 화면 캡처 ===================== */
// 스크롤 캡처 이어붙이기: 앞 프레임과 겹치는 위치(dy)를 행별 밴드 평균 밝기로 찾아 새로 보인 아랫부분만 붙임.
// 위·아래 고정 영역(머리글·바닥글)은 처음 스크롤 때 자동으로 찾아 한 번만 넣음. 스크롤바처럼 따로 움직이는 좁은 부분은 밴드 2개를 빼고 비교해 무시.
function makeStitcher(w,h,maxH=16000){
  const NB=16,bw=w/NB;
  const feat=img=>{const d=img.data,f=new Float32Array(h*NB);for(let y=0;y<h;y++)for(let b=0;b<NB;b++){let s=0,c=0;const x1=Math.floor((b+1)*bw);for(let x=Math.floor(b*bw);x<x1;x+=2){const i=(y*w+x)*4;s+=d[i]*.299+d[i+1]*.587+d[i+2]*.114;c++;}f[y*NB+b]=c?s/c:0;}return f;};
  const rowd=(fa,ya,fb,yb)=>{let s=0,m1=0,m2=0;for(let b=0;b<NB;b++){const v=Math.abs(fa[ya*NB+b]-fb[yb*NB+b]);s+=v;if(v>m1){m2=m1;m1=v;}else if(v>m2)m2=v;}return (s-m1-m2)/(NB-2);};
  const slice=(img,y0,y1)=>y1>y0?new ImageData(new Uint8ClampedArray(img.data.buffer.slice(y0*w*4,y1*w*4)),w,y1-y0):null;
  let pf=null,prev=null,first=null,last=null,T=-1,B=0,parts=[],body=0,full=false;
  const height=()=>T<0?h:T+body+B;
  return {
    height,
    push(img){
      if(full)return {s:'full',H:height()};
      const f=feat(img);
      if(!pf){pf=f;prev=first=last=img;return {s:'start',H:h};}
      let t=T,b=B;
      if(T<0){t=0;while(t<h&&rowd(f,t,pf,t)<1)t++;if(t>=h)return {s:'same',H:h};b=0;while(b<h-t&&rowd(f,h-1-b,pf,h-1-b)<1)b++;t=Math.min(t,Math.floor(h*.4));b=Math.min(b,Math.floor(h*.4));}
      const m0=t,m1=h-b,mid=m1-m0;if(mid<40)return {s:'nomatch',H:height()};
      let s0=0,n0=0;for(let y=m0;y<m1;y+=2){s0+=rowd(f,y,pf,y);n0++;}if(s0/n0<1)return {s:'same',H:height()};
      const minOv=Math.max(20,Math.floor(mid*.15));let best=-1,bs=1e9;
      for(let dy=1;dy<=mid-minOv;dy++){let s=0,n=0;for(let y=m0;y<m1-dy;y+=2){s+=rowd(f,y,pf,y+dy);n++;if(n>16&&s/n>bs*2+2)break;}const sc=s/n;if(sc<bs){bs=sc;best=dy;}}
      if(best<0||bs>3)return {s:'nomatch',H:height()};
      if(T<0){T=t;B=b;parts=[slice(prev,T,h-B)];body=h-T-B;}
      if(T+body+best+B>maxH){full=true;return {s:'full',H:height()};}
      parts.push(slice(img,m1-best,m1));body+=best;pf=f;prev=last=img;
      return {s:'add',dy:best,H:height()};
    },
    result(){
      const c=document.createElement('canvas');c.width=w;c.height=height();const g=c.getContext('2d');
      if(T<0){g.putImageData(first,0,0);return c;}
      let y=0;const top=slice(first,0,T);if(top){g.putImageData(top,0,0);}y=T;
      for(const p of parts){if(p){g.putImageData(p,0,y);y+=p.height;}}
      const bt=slice(last,h-B,h);if(bt)g.putImageData(bt,0,y);
      return c;
    }
  };
}
let capLast=null,capCursor=lsGet('ls.capCursor')==='never'?'never':'always'; // 이번 접속 동안 마지막으로 찍은 영역(영상 좌표) — Enter로 다시 찍기
async function startCapture(){
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia)){$('#fImg').click();return;} // 휴대폰·태블릿: 화면 캡처 대신 사진 앨범의 스크린샷 불러오기
  let stream;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:10,cursor:capCursor},audio:false});}catch(e){toast('캡처를 취소했어요');return;}
  const track=stream.getVideoTracks()[0];
  if(capCursor==='never'&&!(track.getSettings&&track.getSettings().cursor==='never'))setTimeout(()=>toast('이 브라우저는 커서 빼기를 지원하지 않아요 · 커서를 영역 밖에 두고 「지연」으로 찍어 보세요'),300);
  const v=document.createElement('video');v.srcObject=stream;v.muted=true;v.playsInline=true;await v.play().catch(()=>{});
  let adjust=lsGet('ls.capAdjust')==='1',delay=+(lsGet('ls.capDelay')||0),stepMode=lsGet('ls.capStep')==='1',deco=lsGet('ls.capDeco')==='1';
  const ov=document.createElement('div');ov.id='cap';
  ov.innerHTML='<div class="capbar"><b>찍을 영역을 드래그하세요</b>'
    +'<label title="드래그한 뒤 조절점으로 영역을 다듬고 Enter로 찍어요"><input type="checkbox" id="capAdj"'+(adjust?' checked':'')+'> 다듬고 찍기</label>'
    +'<label title="메뉴처럼 마우스를 떼면 사라지는 화면을 찍을 때">지연 <select id="capDelay"><option value="0">없음</option><option value="3">3초</option><option value="5">5초</option></select></label>'
    +'<label title="찍을 때마다 새 슬라이드를 만들고 「1단계, 2단계…」 제목을 붙여요"><input type="checkbox" id="capStep"'+(stepMode?' checked':'')+'> 단계 캡처</label>'
    +'<label title="찍은 이미지에 얇은 테두리와 그림자를 바로 넣어요"><input type="checkbox" id="capDeco"'+(deco?' checked':'')+'> 테두리·그림자</label>'
    +'<span class="sp"></span>'+('documentPictureInPicture' in window?'<button id="cappip" title="항상 위에 뜨는 작은 캡처 창을 열어요. 찍을 화면을 보면서 바로 찍을 수 있어요">📌 작은 창</button>':'')+'<button id="capscroll" title="찍을 화면을 천천히 아래로 스크롤하면 이어붙여 긴 이미지 한 장으로 만들어요. 영역을 다듬어 두면 그 영역만">↕ 스크롤 캡처</button><button id="capall" title="Space">전체 캡처</button><button id="caprep" title="Enter · 마지막에 찍은 영역을 다시 찍어요">같은 영역 다시</button><span id="capn">0장</span><button id="capx" title="Esc">닫기</button></div>'
    +'<div class="capsel">'+['nw','n','ne','e','se','s','sw','w'].map(h=>'<i data-h="'+h+'"></i>').join('')+'<button type="button" class="capgo">찍기 (Enter)</button></div>'
    +'<div class="caprec"><span class="rt"></span><button type="button" id="recok">완료 (Enter)</button><button type="button" id="recsplit" title="슬라이드 크기로 잘라 여러 장으로 넣어요">슬라이드로 나눠 완료</button><button type="button" id="recno">취소 (Esc)</button></div><div class="capprev"><canvas></canvas></div>'
    +'<div class="capsz"></div><div class="capcd"></div><div class="flash"></div>'
    +'<div class="captray"><span class="ph">찍은 이미지가 여기 쌓여요 · ✕로 바로 지울 수 있어요</span></div>';
  ov.insertBefore(v,ov.firstChild);document.body.appendChild(ov);
  const sel=$('.capsel',ov),szEl=$('.capsz',ov),cdEl=$('.capcd',ov),flash=$('.flash',ov),tray=$('.captray',ov),rep=$('#caprep',ov);
  $('#capDelay',ov).value=String(delay);
  let n=0,area=null,drag=null,cd=null,pip=null,pipEls=null,rec=null;const shots=[];
  const surface=(track.getSettings&&track.getSettings().displaySurface)||'';
  const pipMsg=()=>{if(!pipEls)return;pipEls.n.textContent=n+'장';pipEls.a.textContent=rec?'스크롤 완료':'전체 캡처';pipEls.rep.textContent=rec?'나눠서 완료':'같은 영역 다시';pipEls.rep.disabled=!rec&&!capLast;pipEls.s.textContent=rec?rec.msg:surface==='monitor'?'화면 전체를 공유 중이라 이 창도 찍혀요':'찍을 화면을 띄워 두고 누르세요';};const title0=document.title;
  const geo=()=>{const r=v.getBoundingClientRect(),vw=v.videoWidth||1,vh=v.videoHeight||1,sc=Math.min(r.width/vw,r.height/vh);return {sc,vw,vh,ox:r.left+(r.width-vw*sc)/2,oy:r.top+(r.height-vh*sc)/2};};
  const toV=e=>{const g=geo();return {x:clamp((e.clientX-g.ox)/g.sc,0,g.vw),y:clamp((e.clientY-g.oy)/g.sc,0,g.vh)};};
  const norm=(x1,y1,x2,y2)=>({x:Math.min(x1,x2),y:Math.min(y1,y2),w:Math.abs(x2-x1),h:Math.abs(y2-y1)});
  const fit=a=>{const g=geo();const x=clamp(a.x,0,g.vw),y=clamp(a.y,0,g.vh);return {x,y,w:Math.min(a.w,g.vw-x),h:Math.min(a.h,g.vh-y)};};
  const full=()=>({x:0,y:0,w:v.videoWidth,h:v.videoHeight});
  const showSel=(a,edit)=>{
    if(!a){sel.style.display='none';szEl.style.display='none';return;}
    const g=geo(),l=g.ox+a.x*g.sc,t=g.oy+a.y*g.sc,h=a.h*g.sc;
    Object.assign(sel.style,{display:'block',left:l+'px',top:t+'px',width:a.w*g.sc+'px',height:h+'px'});
    sel.classList.toggle('adj',!!edit);sel.classList.toggle('up',t+h>innerHeight-130);
    szEl.style.display='block';szEl.textContent=Math.round(a.w)+' × '+Math.round(a.h);szEl.style.left=l+'px';szEl.style.top=Math.max(46,t-24)+'px';
  };
  const updRep=()=>{rep.disabled=!capLast;};updRep();
  // 지연 캡처 중엔 이 창이 가려져 영상이 멈출 수 있어 ImageCapture로 최신 화면을 받음 (화면이 멈춰 있으면 0.5초 뒤 영상으로 대체)
  const frame=async()=>{
    if((delay||pip||document.hidden)&&window.ImageCapture&&track.readyState==='live'){
      try{const b=await Promise.race([new ImageCapture(track).grabFrame(),new Promise((_,j)=>setTimeout(j,500))]);if(b&&b.width)return {src:b,sx:b.width/(v.videoWidth||b.width),sy:b.height/(v.videoHeight||b.height)};}catch(e){}
    }
    return {src:v,sx:1,sy:1};
  };
  const grab=async a=>{
    a=fit(a);a={x:Math.round(a.x),y:Math.round(a.y),w:Math.round(a.w),h:Math.round(a.h)};
    if(a.w<6||a.h<6)return;
    const f=await frame(),c=document.createElement('canvas');c.width=Math.round(a.w*f.sx);c.height=Math.round(a.h*f.sy);
    c.getContext('2d').drawImage(f.src,a.x*f.sx,a.y*f.sy,a.w*f.sx,a.h*f.sy,0,0,c.width,c.height);
    if(f.src!==v&&f.src.close)f.src.close();
    flash.style.transition='none';flash.style.opacity='.8';requestAnimationFrame(()=>{flash.style.transition='opacity .35s';flash.style.opacity='0';});
    capLast=a;updRep();if(!adjust){area=null;showSel(null);}
    await place(c);
  };
  const place=async(c,o={})=>{
    const url=c.toDataURL('image/png'),info=await addImage(url,{step:stepMode&&!o.split,newSlide:!!o.split,deco:deco?DECO_BUILTIN.img[0].style:null});shots.push(info);n++;$('#capn',ov).textContent=n+'장';
    const ph=$('.ph',tray);if(ph)ph.remove();
    const t=document.createElement('div');t.className='ct';t.innerHTML='<img alt="찍은 이미지 '+n+'"><button type="button" title="이 이미지 지우기">✕</button>';$('img',t).src=url;
    $('button',t).onclick=()=>{if(removeShot(info)){t.remove();shots.splice(shots.indexOf(info),1);n--;$('#capn',ov).textContent=n+'장';pipMsg();}};
    tray.appendChild(t);tray.scrollLeft=tray.scrollWidth;
    if(pipEls){pipMsg();pipEls.th.src=url;pipEls.th.hidden=false;}
  };
  const stopCd=()=>{if(!cd)return false;clearTimeout(cd);cd=null;cdEl.style.display='none';document.title=title0;pipMsg();return true;};
  const shoot=a=>{
    if(cd||rec||!a)return;if(!delay)return grab(a);
    let k=delay;const tick=()=>{if(k<=0){stopCd();grab(a);return;}cdEl.style.display='flex';cdEl.textContent=k;document.title=k+'초 뒤 캡처…';if(pipEls)pipEls.s.textContent=k+'초 뒤 캡처…';k--;cd=setTimeout(tick,1000);};tick();
  };
  // 스크롤 캡처: 프레임이 바뀔 때마다 받아(MediaStreamTrackProcessor, 이 창이 가려져도 계속) 이어붙임
  const hud=$('.caprec',ov),prevBox=$('.capprev',ov),prevC=$('.capprev canvas',ov);
  const recUI=()=>{hud.style.display=rec?'flex':'none';prevBox.style.display=rec?'block':'none';ov.classList.toggle('recording',!!rec);if(rec)$('.rt',hud).textContent=rec.msg;pipMsg();};
  const recMsg=r=>{
    rec.msg=(r.s==='nomatch'?'⚠ 너무 빨라요 · 조금 위로 올렸다가 천천히 다시 내려 주세요':r.s==='full'?'최대 길이에 닿았어요 · 완료를 누르세요':'찍을 화면에서 천천히 아래로 스크롤하세요')+' · 높이 '+r.H+'px';
    if(r.s==='add'&&Date.now()-(rec.pv||0)>400){rec.pv=Date.now();const res=rec.st.result();prevC.width=140;prevC.height=Math.max(1,Math.round(res.height*140/res.width));prevC.getContext('2d').drawImage(res,0,0,prevC.width,prevC.height);}
    recUI();
  };
  const stopRec=()=>{if(!rec)return;rec.stop=true;if(rec.rd)rec.rd.cancel().catch(()=>{});if(rec.t2)rec.t2.stop();clearInterval(rec.timer);rec=null;showSel(null);recUI();};
  const startScroll=async()=>{
    if(rec||cd)return;
    if(!pip&&'documentPictureInPicture' in window)await openPip(); // 찍을 화면으로 가도 상태와 완료 버튼이 보이게
    const f0=fit(adjust&&area?area:full()),a={x:Math.round(f0.x),y:Math.round(f0.y),w:Math.round(f0.w),h:Math.round(f0.h)};
    if(a.w<40||a.h<80){toast('영역이 너무 작아요');return;}
    area=null;showSel(a,false);rec={a,st:null,msg:'찍을 화면에서 천천히 아래로 스크롤하세요',stop:false};
    const cv=document.createElement('canvas'),cg=cv.getContext('2d',{willReadFrequently:true}),r0=rec;
    const proc=(src,sw)=>{
      if(r0.stop)return;
      const sx=sw/(v.videoWidth||sw),w=Math.round(a.w*sx),h=Math.round(a.h*sx);
      if(!r0.st){cv.width=w;cv.height=h;r0.st=makeStitcher(w,h);}
      if(cv.width!==w||cv.height!==h)return; // 공유 화면 크기가 바뀐 프레임은 건너뜀
      cg.drawImage(src,a.x*sx,a.y*sx,a.w*sx,a.h*sx,0,0,w,h);
      recMsg(r0.st.push(cg.getImageData(0,0,w,h)));
    };
    proc(v,v.videoWidth); // 지금 보이는 화면이 시작점
    let ok=false;
    if(window.MediaStreamTrackProcessor){try{const t2=track.clone(),rd=new MediaStreamTrackProcessor({track:t2}).readable.getReader();r0.t2=t2;r0.rd=rd;ok=true;
      (async()=>{try{while(!r0.stop){const {value,done}=await rd.read();if(done||!value)break;try{proc(value,value.displayWidth);}finally{value.close();}}}catch(e){}})();}catch(e){}}
    if(!ok)r0.timer=setInterval(()=>proc(v,v.videoWidth),150);
    recUI();
  };
  const finishRec=async split=>{
    if(!rec)return;const st=rec.st;stopRec();if(!st)return;
    const c=st.result();
    flash.style.transition='none';flash.style.opacity='.8';requestAnimationFrame(()=>{flash.style.transition='opacity .35s';flash.style.opacity='0';});
    if(!split){await place(c);return;}
    const ch=Math.round(c.width*(H-48)/(W-48));
    for(let y=0;y<c.height;y+=ch){const hh=Math.min(ch,c.height-y);if(hh<20)break;const p=document.createElement('canvas');p.width=c.width;p.height=hh;p.getContext('2d').drawImage(c,0,y,c.width,hh,0,0,c.width,hh);await place(p,{split:true});}
  };
  const onResize=()=>showSel(area,adjust&&area&&!drag);
  // 항상 위 작은 창 (Document Picture-in-Picture, Chrome/Edge): 다른 화면을 보면서 바로 찍기
  const openPip=async()=>{
    if(pip){pip.focus();return;}
    try{pip=await documentPictureInPicture.requestWindow({width:320,height:140});}catch(e){toast('작은 창을 열 수 없어요: '+e.message);pip=null;return;}
    const d=pip.document;d.title='캡처';
    const st=d.createElement('style');st.textContent='body{margin:0;font:13px/1.4 system-ui,"Malgun Gothic",sans-serif;background:#1C2026;color:#fff;display:flex;flex-direction:column;gap:8px;padding:10px;box-sizing:border-box;height:100vh;user-select:none}.r{display:flex;gap:6px;align-items:center}button{flex:1;padding:8px 6px;border-radius:6px;border:1px solid #4b5563;background:#2A3038;color:#fff;font:inherit;cursor:pointer}button.go{background:#F97316;border-color:#F97316;font-weight:700}button:disabled{opacity:.4;cursor:default}#s{color:#9CA3AF;flex:1;font-size:12px}img{height:34px;max-width:70px;object-fit:contain;background:#fff;border-radius:3px}';
    d.head.appendChild(st);
    d.body.innerHTML='<div class="r"><span id="s"></span><img id="th" alt="마지막으로 찍은 이미지" hidden><b id="n">0장</b></div><div class="r"><button class="go" id="a" title="Space">전체 캡처</button><button id="r" title="Enter">같은 영역 다시</button></div><div class="r"><button id="x" title="Esc">캡처 끝내기</button></div>';
    pipEls={s:d.getElementById('s'),n:d.getElementById('n'),th:d.getElementById('th'),rep:d.getElementById('r'),a:d.getElementById('a')};
    pipEls.a.onclick=()=>rec?finishRec(false):shoot(full());pipEls.rep.onclick=()=>rec?finishRec(true):capLast&&shoot(capLast);d.getElementById('x').onclick=close;
    d.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();if(!rec)shoot(full());}else if(e.code==='Enter'){e.preventDefault();if(rec)finishRec(false);else if(capLast)shoot(capLast);}else if(e.code==='Escape'){if(rec)stopRec();else close();}});
    pip.addEventListener('pagehide',()=>{pip=null;pipEls=null;});
    pipMsg();
  };
  const close=()=>{stopCd();stopRec();if(pip){try{pip.close();}catch(e){}pip=null;pipEls=null;}stream.getTracks().forEach(t=>t.stop());ov.remove();document.removeEventListener('keydown',onKey,true);removeEventListener('resize',onResize);
    const last=shots[shots.length-1];if(!last)return;
    // 마지막 이미지를 골라 둬서 바로 번호·화살표로 표시할 수 있게
    setTool('select');if(!editMaster){const k=P.slides.findIndex(x=>x.id===last.sid);if(k>=0)go(k);}setSel([last.oid]);renderStage();renderInspector();
    toast(n+'장 캡처했어요 · 번호(N)·화살표(A)로 바로 표시해 보세요');};
  const onKey=e=>{
    if(rec){if(e.code==='Escape'){e.preventDefault();e.stopPropagation();stopRec();toast('스크롤 캡처를 취소했어요');}else if(e.code==='Enter'||e.code==='NumpadEnter'){e.preventDefault();e.stopPropagation();finishRec(false);}return;}
    const inField=e.target.closest&&e.target.closest('.capbar select,.capbar input');
    if(e.code==='Escape'){e.preventDefault();e.stopPropagation();if(stopCd())return;if(adjust&&area){area=null;showSel(null);return;}close();return;}
    if(inField)return;
    if(e.code==='Space'){e.preventDefault();e.stopPropagation();shoot(full());}
    else if(e.code==='Enter'||e.code==='NumpadEnter'){e.preventDefault();e.stopPropagation();if(adjust&&area)shoot(area);else if(capLast){area=capLast;showSel(area,false);shoot(capLast);}}
  };
  document.addEventListener('keydown',onKey,true);addEventListener('resize',onResize);
  track.addEventListener('ended',close);
  $('#capx',ov).onclick=close;$('#capscroll',ov).onclick=startScroll;$('#recok',ov).onclick=()=>finishRec(false);$('#recsplit',ov).onclick=()=>finishRec(true);$('#recno',ov).onclick=stopRec;if($('#cappip',ov))$('#cappip',ov).onclick=openPip;$('#capall',ov).onclick=()=>shoot(full());
  rep.onclick=()=>{if(!capLast)return;if(adjust){area=fit(capLast);showSel(area,true);}else{area=capLast;showSel(area,false);}shoot(capLast);};
  $('.capgo',ov).onclick=e=>{e.stopPropagation();shoot(area);};
  $('#capAdj',ov).onchange=e=>{e.target.blur();adjust=e.target.checked;lsSet('ls.capAdjust',adjust?'1':'0');area=null;showSel(null);};
  $('#capStep',ov).onchange=e=>{e.target.blur();stepMode=e.target.checked;lsSet('ls.capStep',stepMode?'1':'0');};
  $('#capDeco',ov).onchange=e=>{e.target.blur();deco=e.target.checked;lsSet('ls.capDeco',deco?'1':'0');};
  $('#capDelay',ov).onchange=e=>{delay=+e.target.value;lsSet('ls.capDelay',String(delay));e.target.blur();};
  ov.addEventListener('pointerdown',e=>{
    if(e.target.closest('.capbar,.captray,.capgo,.caprec')||cd||rec)return;
    if(document.activeElement&&ov.contains(document.activeElement))document.activeElement.blur();
    const p=toV(e),h=e.target.dataset&&e.target.dataset.h;
    if(adjust&&area&&h)drag={k:h,p0:p,a0:{...area}};
    else if(adjust&&area&&e.target===sel)drag={k:'move',p0:p,a0:{...area}};
    else{drag={k:'new',p0:p};area=null;}
    ov.setPointerCapture(e.pointerId);e.preventDefault();
  });
  ov.addEventListener('pointermove',e=>{
    if(!drag)return;const p=toV(e),a0=drag.a0,g=geo();
    if(drag.k==='new')area=norm(drag.p0.x,drag.p0.y,p.x,p.y);
    else if(drag.k==='move')area={...a0,x:clamp(a0.x+p.x-drag.p0.x,0,g.vw-a0.w),y:clamp(a0.y+p.y-drag.p0.y,0,g.vh-a0.h)};
    else{let x1=a0.x,y1=a0.y,x2=a0.x+a0.w,y2=a0.y+a0.h;const k=drag.k;if(k.includes('w'))x1=p.x;if(k.includes('e'))x2=p.x;if(k.includes('n'))y1=p.y;if(k.includes('s'))y2=p.y;area=norm(x1,y1,x2,y2);}
    showSel(area,drag.k!=='new');
  });
  ov.addEventListener('pointerup',()=>{
    if(!drag)return;const k=drag.k;drag=null;
    if(!area||area.w<6||area.h<6){area=null;showSel(null);return;}
    if(adjust)showSel(area,true);
    else if(k==='new')shoot(area);
  });
}

/* ===================== 발표 ===================== */
let pres=null;
const PTOOLS=[['none','커서','Esc'],['pen','펜','P'],['hl','형광펜','H'],['rect','사각형','R'],['ellipse','원','O'],['arrow','화살표','A'],['laser','레이저','L'],['erase','지우개','E']];
const INKTOOLS=['pen','hl','rect','ellipse','arrow','erase'];
const PCOL=['#E23B2E','#2563EB','#16A34A','#F59E0B','#111111','#FFFFFF'];
const inkOf=sid=>pres.ink[sid]||(pres.ink[sid]=[]);
const presSlide=()=>P.slides[pres.idx];
function startPresent(mode,from){
  if(pres)return;if(editMaster){toast('마스터 편집을 먼저 끝내 주세요');return;}
  pres={idx:clamp(from,0,P.slides.length-1),tool:'none',color:PCOL[0],width:5,ink:{},blank:null,aud:null,t0:Date.now(),mode,draft:null,drag:null,ending:false,timer:null};
  const el=$('#pres');el.hidden=false;el.className=mode;
  el.innerHTML='<div id="pmain"><div id="pboxOuter"><div id="pbox"><div id="pstage"></div><svg id="pink" viewBox="0 0 1280 '+H+'"></svg><div id="plaser"></div><div id="pblank"></div></div></div><div id="pcount"></div><div id="ptools"><div class="bar">'
    +PTOOLS.map(t=>'<button data-pt="'+t[0]+'" title="'+t[1]+' ('+t[2]+')">'+t[1]+'</button>').join('')
    +'<span class="vs"></span>'+PCOL.map(c=>'<button class="c" data-pc="'+c+'" style="background:'+c+'" title="색"></button>').join('')
    +'<span class="vs"></span><button data-pa="thin" title="[">가늘게</button><button data-pa="thick" title="]">굵게</button>'
    +'<span class="vs"></span><button data-pa="undo" title="Ctrl+Z">되돌리기</button><button data-pa="clear" title="C">필기 지우기</button><button data-pa="black" title="B">검은 화면</button><button data-pa="end" title="Esc">끝내기</button></div></div></div>'
    +'<aside id="pside"><div class="cap">경과 시간 (클릭하면 0부터)</div><div id="ptimer">00:00</div><div class="cap">다음 슬라이드</div><div id="pnext"><div class="r"></div></div><div class="cap">발표자 메모</div><div id="pnotes"></div><div class="cap" id="paudst"></div><div><button data-pa="aud">청중 창 다시 열기</button></div></aside>';
  fitP();
  const pink=$('#pink'),pbox=$('#pbox');
  const ppt=e=>{const r=pbox.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H};};
  pink.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;const p=ppt(e),t=pres.tool;pink.setPointerCapture(e.pointerId);
    if(t==='erase'){pres.drag={k:'erase'};eraseAt(p);return;}
    if(t==='pen'||t==='hl'){pres.drag={k:'free',pts:[[p.x,p.y]]};pres.draft=penObj(pres.drag.pts);}
    else pres.drag={k:'shape',start:p};
    drawInk();
  });
  pink.addEventListener('pointermove',e=>{
    const d=pres.drag;if(!d)return;const p=ppt(e);
    if(d.k==='erase'){eraseAt(p);return;}
    if(d.k==='free'){const l=d.pts[d.pts.length-1];if(Math.hypot(p.x-l[0],p.y-l[1])>1.5)d.pts.push([p.x,p.y]);}
    else{pres.draft=shapeObj(pres.tool,d.start,p,e.shiftKey);}
    drawInk();
  });
  const up=()=>{
    const d=pres&&pres.drag;if(!d)return;pres.drag=null;
    if(pres.draft){const b=bbox(pres.draft),ok=pres.draft.t==='pen'||(pres.draft.t==='arrow'?Math.hypot(pres.draft.x2-pres.draft.x1,pres.draft.y2-pres.draft.y1)>6:(b.w>4&&b.h>4));if(ok)inkOf(presSlide().id).push(pres.draft);}
    pres.draft=null;drawInk();sendInk();
  };
  pink.addEventListener('pointerup',up);pink.addEventListener('pointercancel',up);
  pbox.addEventListener('pointermove',e=>{
    if(pres.tool!=='laser')return;const p=ppt(e),l=$('#plaser');l.style.display='block';l.style.left=p.x+'px';l.style.top=p.y+'px';audSend({t:'laser',x:p.x,y:p.y,on:true});
  });
  pbox.addEventListener('pointerleave',()=>{$('#plaser').style.display='none';audSend({t:'laser',on:false});});
  pbox.addEventListener('click',e=>{if(pres.tool==='none'&&presSlide().type!=='html'&&!pres.blank&&e.target.closest('#pbox'))showP(pres.idx+1);});
  $('#pres').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.pt)setPTool(b.dataset.pt);
    else if(b.dataset.pc){pres.color=b.dataset.pc;if(!INKTOOLS.includes(pres.tool)||pres.tool==='erase')setPTool('pen');markPButtons();}
    else if(b.dataset.pa)presAction(b.dataset.pa);
    if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  };
  $('#ptimer').onclick=()=>{pres.t0=Date.now();};
  pres.timer=setInterval(tickP,1000);tickP();
  if(mode==='single'){const r=$('#pres').requestFullscreen&&$('#pres').requestFullscreen();if(r&&r.catch)r.catch(()=>{});}
  if(mode==='presenter')openAudience();
  setPTool('none');showP(pres.idx);
}
function fitP(){
  if(!pres)return;const m=$('#pmain');if(!m)return;
  const s=Math.min(m.clientWidth/W,m.clientHeight/H),o=$('#pboxOuter');
  o.style.width=W*s+'px';o.style.height=H*s+'px';o.style.left=(m.clientWidth-W*s)/2+'px';o.style.top=(m.clientHeight-H*s)/2+'px';$('#pbox').style.transform='scale('+s+')';
}
function tickP(){
  if(!pres)return;const t=Math.floor((Date.now()-pres.t0)/1000),mm=String(Math.floor(t/60)).padStart(2,'0'),ss=String(t%60).padStart(2,'0');
  const el=$('#ptimer');if(el)el.textContent=mm+':'+ss;
  const st=$('#paudst');if(st&&pres.mode==='presenter')st.textContent=(pres.aud&&!pres.aud.closed)?'청중 창 연결됨 (더블클릭하면 전체화면)':'⚠ 청중 창이 닫혀 있어요';
}
function penObj(pts){return pres.tool==='hl'?{id:uid(),t:'pen',pts,stroke:'#FFE066',sw:26,alpha:.4}:{id:uid(),t:'pen',pts,stroke:pres.color,sw:pres.width,alpha:1};}
function shapeObj(t,a,b,shift){
  if(t==='arrow'){let x2=b.x,y2=b.y;if(shift){const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),an=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);x2=a.x+Math.cos(an)*L;y2=a.y+Math.sin(an)*L;}return {id:uid(),t:'arrow',x1:a.x,y1:a.y,x2,y2,stroke:pres.color,sw:pres.width,head:1,dash:0};}
  const r=normRect(a,b,shift);return {id:uid(),t,...r,stroke:pres.color,sw:pres.width,fill:pres.color,fillA:0,radius:0,dash:0};
}
function eraseAt(p){const l=inkOf(presSlide().id),n=l.length;pres.ink[presSlide().id]=l.filter(o=>!hitObj(o,p.x,p.y,12));if(pres.ink[presSlide().id].length!==n){drawInk();sendInk();}}
function drawInk(){if(!pres)return;$('#pink').innerHTML=annotations(inkOf(presSlide().id))+(pres.draft?annItem(pres.draft):'');}
function paintP(){const s=presSlide();paintSlide($('#pstage'),s,null,{interactFrame:pres.tool==='none'});}
function showP(i){
  i=clamp(i,0,P.slides.length-1);pres.idx=i;pres.drag=null;pres.draft=null;
  paintP();drawInk();$('#pcount').textContent=(i+1)+' / '+P.slides.length;
  if(pres.mode==='presenter'){
    $('#pnotes').textContent=presSlide().notes||'(메모 없음)';
    const nx=P.slides[i+1],r=$('#pnext .r');
    if(nx){r.style.display='block';paintSlide(r,nx,null,{thumb:true});}else{r.style.display='none';}
  }
  syncAud();
}
function markPButtons(){
  $$('#ptools [data-pt]').forEach(b=>b.classList.toggle('on',b.dataset.pt===pres.tool));
  $$('#ptools [data-pc]').forEach(b=>b.classList.toggle('on',b.dataset.pc===pres.color));
}
function setPTool(t){
  pres.tool=t;pres.drag=null;pres.draft=null;markPButtons();
  $('#pink').classList.toggle('on',INKTOOLS.includes(t));
  $('#pbox').style.cursor=t==='none'?'default':(t==='laser'?'none':'crosshair');
  if(t!=='laser'){$('#plaser').style.display='none';audSend({t:'laser',on:false});}
  paintP();drawInk();
}
function setBlank(m){pres.blank=pres.blank===m?null:m;const b=$('#pblank');b.style.display=pres.blank?'block':'none';b.style.background=pres.blank==='w'?'#fff':'#000';audSend({t:'blank',mode:pres.blank});}
function presAction(a){
  const sid=presSlide().id;
  if(a==='undo'){inkOf(sid).pop();drawInk();sendInk();}
  else if(a==='clear'){pres.ink[sid]=[];drawInk();sendInk();}
  else if(a==='black')setBlank('b');
  else if(a==='thin'){pres.width=Math.max(1,pres.width-2);toast('굵기 '+pres.width);}
  else if(a==='thick'){pres.width=Math.min(40,pres.width+2);toast('굵기 '+pres.width);}
  else if(a==='end')endPresent();
  else if(a==='aud')openAudience();
}
function presKey(e){
  if(pres.ending)return;
  const c=e.code,ctrl=e.ctrlKey||e.metaKey;
  const nav=d=>{e.preventDefault();if(pres.blank)setBlank(pres.blank);showP(pres.idx+d);};
  if(ctrl&&c==='KeyZ'){e.preventDefault();presAction('undo');return;}
  if(ctrl)return;
  if(['ArrowRight','ArrowDown','PageDown','Space','Enter'].includes(c)){nav(1);return;}
  if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(c)){nav(-1);return;}
  if(c==='Home'){nav(-1e9);return;}if(c==='End'){nav(1e9);return;}
  const tk={KeyP:'pen',KeyH:'hl',KeyR:'rect',KeyO:'ellipse',KeyA:'arrow',KeyL:'laser',KeyE:'erase'};
  if(tk[c]){e.preventDefault();setPTool(pres.tool===tk[c]?'none':tk[c]);return;}
  if(c==='KeyC'){presAction('clear');return;}
  if(c==='KeyB'){setBlank('b');return;}
  if(c==='KeyW'){setBlank('w');return;}
  if(c==='BracketLeft'){presAction('thin');return;}if(c==='BracketRight'){presAction('thick');return;}
  const m=c.match(/^(?:Digit|Numpad)([1-6])$/);if(m){pres.color=PCOL[+m[1]-1];if(pres.tool==='none'||pres.tool==='laser'||pres.tool==='erase')setPTool('pen');else markPButtons();return;}
  if(c==='Escape'){e.preventDefault();if(pres.blank)setBlank(pres.blank);else if(pres.tool!=='none')setPTool('none');else endPresent();}
}
function endPresent(){
  if(!pres||pres.ending)return;
  const n=Object.values(pres.ink).reduce((a,l)=>a+l.length,0);
  if(!n){closePresent(false);return;}
  pres.ending=true;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  const m=modal('<h3>발표를 끝낼까요?</h3><p>이번 발표에서 필기한 내용이 '+n+'개 있어요.</p><div class="row"><button class="pri" id="e1">필기를 슬라이드에 남기기</button><button id="e2">필기 버리기</button><button id="e3">계속 발표</button></div>');
  m.parentNode.dataset.sticky='1';
  $('#e1',m).onclick=()=>{closeModal();closePresent(true);};
  $('#e2',m).onclick=()=>{closeModal();closePresent(false);};
  $('#e3',m).onclick=()=>{closeModal();pres.ending=false;if(pres.mode==='single'){const r=$('#pres').requestFullscreen&&$('#pres').requestFullscreen();if(r&&r.catch)r.catch(()=>{});}fitP();};
}
function closePresent(save){
  const p=pres;clearInterval(p.timer);
  if(save){snap();for(const sid in p.ink){const s=P.slides.find(x=>x.id===sid);if(s)p.ink[sid].forEach(o=>s.objects.push(o));}}
  audSend({t:'end'});try{if(p.aud&&!p.aud.closed)p.aud.close();}catch(e){}
  pres=null;const el=$('#pres');el.hidden=true;el.innerHTML='';
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  go(clamp(p.idx,0,P.slides.length-1));
}
document.addEventListener('fullscreenchange',()=>{if(pres&&pres.mode==='single'&&!document.fullscreenElement&&!pres.ending)endPresent();else fitP();});
window.addEventListener('resize',()=>{fitP();});
/* 청중 창 */
function audSend(m){const a=pres&&pres.aud;if(a&&!a.closed){try{a.postMessage(Object.assign({ls:1},m),'*');}catch(e){}}}
function slim(s){return JSON.parse(JSON.stringify(s,(k,v)=>k[0]==='_'?undefined:v));}
function syncAud(){if(!pres)return;const s=presSlide();audSend({t:'show',n:pres.idx,total:P.slides.length,slide:slim(s),html:s.type==='html'?P.htmls[s.htmlId]:null,ink:inkOf(s.id),blank:pres.blank});}
function sendInk(){if(!pres)return;audSend({t:'ink',sid:presSlide().id,ink:inkOf(presSlide().id)});}
function openAudience(){
  if(!pres)return;
  const url=location.href.split('#')[0]+'#aud';
  const w=window.open(url,'lsAudience','popup=yes,width=1024,height=576');
  if(!w){toast('팝업이 막혔어요. 주소창 오른쪽에서 팝업을 허용해 주세요');return;}
  pres.aud=w;
  try{if(window.getScreenDetails){window.getScreenDetails().then(d=>{const ext=d.screens.find(s=>!s.isPrimary);if(ext&&w&&!w.closed){w.moveTo(ext.availLeft,ext.availTop);w.resizeTo(ext.availWidth,ext.availHeight);}}).catch(()=>{});}}catch(e){}
}
window.addEventListener('message',e=>{
  const m=e.data;if(!m||m.ls!==1||IS_AUD)return;
  if(m.t==='ready'&&pres&&e.source===pres.aud){audSend({t:'init',assets:P.assets,masters:P.masters||[],ratio:P.ratio||'16:9'});syncAud();}
});
/* 청중 창 쪽 */
function initAudience(){
  document.body.classList.add('aud-mode');document.title='청중 화면';
  const a=$('#aud');
  a.innerHTML='<div id="audBoxOuter"><div id="audBox"><div id="audStage"></div><svg id="audInk" viewBox="0 0 1280 '+H+'"></svg><div id="audLaser"></div><div id="audBlank"></div></div></div><div id="audMsg">발표자 화면과 연결하는 중…<br>이 창을 더블클릭하면 전체화면이 돼요</div>';
  const fit=()=>{const s=Math.min(innerWidth/W,innerHeight/H),o=$('#audBoxOuter');o.style.width=W*s+'px';o.style.height=H*s+'px';o.style.left=(innerWidth-W*s)/2+'px';o.style.top=(innerHeight-H*s)/2+'px';$('#audBox').style.transform='scale('+s+')';};
  fit();addEventListener('resize',fit);
  addEventListener('dblclick',()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});});
  let curId=null;
  addEventListener('message',e=>{
    const m=e.data;if(!m||m.ls!==1||e.source!==window.opener)return;
    if(m.t==='init'){P.assets=m.assets||{};P.masters=m.masters||[];applyRatio(m.ratio||'16:9');fit();}
    else if(m.t==='show'){
      $('#audMsg').style.display='none';
      if(m.html)P.htmls[m.slide.htmlId]=m.html;
      curId=m.slide.id;paintSlide($('#audStage'),m.slide,null,{interactFrame:false,idx:m.n,total:m.total});
      $('#audInk').innerHTML=annotations(m.ink||[]);audBlank(m.blank);
    }
    else if(m.t==='ink'){if(m.sid===curId)$('#audInk').innerHTML=annotations(m.ink||[]);}
    else if(m.t==='laser'){const l=$('#audLaser');if(m.on){l.style.display='block';l.style.left=m.x+'px';l.style.top=m.y+'px';}else l.style.display='none';}
    else if(m.t==='blank')audBlank(m.mode);
    else if(m.t==='end'){window.close();}
  });
  function audBlank(mode){const b=$('#audBlank');b.style.display=mode?'block':'none';b.style.background=mode==='w'?'#fff':'#000';}
  if(window.opener)window.opener.postMessage({ls:1,t:'ready'},'*');
  else $('#audMsg').innerHTML='이 창은 발표자 화면에서 열어야 해요.<br>편집 화면의 「발표자 보기」 버튼을 눌러주세요.';
}

/* ===================== 단축키/도움말 ===================== */
function showHelp(){
  modal('<h3>단축키</h3><table>'
  +'<tr><th>편집</th><td><kbd>V</kbd> 선택 <kbd>R</kbd> 둥근사각 <kbd>H</kbd> 형광 <kbd>B</kbd> 번호사각 <kbd>O</kbd> 원 <kbd>L</kbd> 직선 <kbd>A</kbd> 화살표 <kbd>N</kbd> 번호 <kbd>T</kbd> 글자 <kbd>M</kbd> 모자이크 <kbd>P</kbd> 펜</td></tr>'
  +'<tr><th>즐겨찾기</th><td><kbd>1</kbd>~<kbd>9</kbd> 해당 스타일로 도구 전환 (도형을 선택해 둔 상태면 그 도형에 스타일 적용)</td></tr>'
  +'<tr><th>도형</th><td>꺾인 화살표(<kbd>K</kbd>): 끌면 ㄱ자로 그려지고, 선 가운데 ○를 끌면 굴절점 추가, 굴절점을 더블클릭하면 삭제(이웃 점과 가로·세로로 자동 맞춤, <kbd>Shift</kbd>는 반듯하게) · 그린 도형은 선택된 채로 남아 조절점으로 크기·회전, 안쪽을 끌어 이동 · 다른 곳을 누르면 선택이 풀리고 새로 그려요 · 이미지 자르기 중에는 틀 안쪽(손 모양)을 끌면 그림만 틀 안에서 옮겨요 · <kbd>Delete</kbd> 삭제 · 방향키 1px 이동(Shift 10px) · <kbd>Ctrl</kbd>+<kbd>C</kbd>/<kbd>V</kbd> 복사 · <kbd>Ctrl</kbd>+<kbd>D</kbd> 복제 · 더블클릭 글자/번호 수정 · <kbd>Shift</kbd>+클릭 또는 빈 곳 드래그로 여러 개 선택 · <kbd>Ctrl</kbd>+<kbd>A</kbd> 전체 · <kbd>Ctrl</kbd>+<kbd>G</kbd> 그룹 · <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd> 그룹 풀기 · 선택하면 위쪽에 생기는 동그란 점을 끌어 회전 (<kbd>Shift</kbd>: 15°씩)</td></tr>'
  +'<tr><th>패널</th><td><kbd>Alt</kbd>+<kbd>1</kbd> 왼쪽 목록 접기/펴기 · <kbd>Alt</kbd>+<kbd>2</kbd> 오른쪽 도구 접기/펴기 · 패널 사이 경계선을 드래그하면 폭 조절(더블클릭: 기본 폭) · 목록 아래 작게/보통/크게로 섬네일 크기 · 설정은 자동 기억</td></tr>'
  +'<tr><th>배치</th><td><kbd>]</kbd>/<kbd>[</kbd> 한 단계 앞/뒤 · <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>]</kbd>/<kbd>[</kbd> 맨 앞/맨 뒤 · <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>C</kbd>/<kbd>V</kbd> 스타일 복사/붙여넣기 · <kbd>Alt</kbd>+클릭 잠긴 도형 선택 · 드래그 중 <kbd>Alt</kbd> 스냅 잠시 끄기</td></tr>'
  +'<tr><th>화면</th><td><kbd>Ctrl</kbd>+휠 또는 <kbd>Ctrl</kbd>+<kbd>+</kbd>/<kbd>-</kbd> 확대·축소 · <kbd>Ctrl</kbd>+<kbd>0</kbd> 맞춤 · <kbd>Ctrl</kbd>+<kbd>1</kbd> 실제 크기(100%) · 아래쪽 %칸에 숫자 직접 입력 · <kbd>Space</kbd>+드래그 또는 휠 버튼 드래그로 이동</td></tr>'
  +'<tr><th>꾸미기</th><td>글자/이미지를 고르면 오른쪽에 <b>아이콘 버튼</b>(그림자·외곽선·배경띠 / 테두리·둥근 모서리·그림자·반전·반투명)과 <b>기본 세트</b>가 떠요. 「＋ 내 꾸미기 저장」으로 이름 붙여 저장하고, 칩을 누르면 적용 · ✎ 이름 변경 · × 삭제. 세밀한 값은 「자세히」</td></tr>'
  +'<tr><th>메뉴</th><td>「저장 ▾ → ☁ 저장 폴더」에서 구글 드라이브 저장 폴더를 고르면 기억해요 · 「열기 ▾」 최근 항목에 드라이브 파일(☁)도 나와요 · <b>저장</b>은 편집용 원본(.lecture)이고, 「저장 ▾」 아래쪽에 완성본(PNG · PDF · PowerPoint) 내보내기가 있어요. 「캡처 ▾」에서 이미지를 새 슬라이드로 넣을지 현재 슬라이드에 얹을지 고르고, 「🖼 이미지 삽입」은 이미지 파일을 현재 슬라이드에 넣고, 「열기 ▾」에는 HTML·PDF 가져오기가 있어요. PowerPoint로 저장하면 도형·글자·이미지가 편집 가능한 개체로 들어가고, 모자이크가 있는 슬라이드는 이미지가 한 장으로 합쳐져요</td></tr>'
  +'<tr><th>PPTX</th><td>「열기 ▾ → PPTX 가져오기」 또는 파일을 끌어다 놓으면 PowerPoint 파일을 편집할 수 있는 슬라이드로 가져와요. 글상자·사진·도형·선·그룹·배경·발표자 메모·레이아웃 장식(마스터)을 가져오고, 표·차트·SmartArt·동영상은 건너뛰며 끝에 알려줘요. 컴퓨터에 없는 글꼴은 기본 고딕으로 보여요</td></tr>'
  +'<tr><th>캡처</th><td>영역 드래그로 바로 찍기 · <kbd>Space</kbd> 화면 전체 · <kbd>Enter</kbd> 같은 영역 다시 · 「다듬고 찍기」를 켜면 조절점으로 영역을 고친 뒤 <kbd>Enter</kbd> · 「지연」 3/5초 · 「단계 캡처」는 찍을 때마다 새 슬라이드에 「1단계, 2단계…」 제목 · 「테두리·그림자」 자동 꾸미기 · 닫으면 마지막 이미지가 선택돼 바로 번호·화살표로 표시 · 「↕ 스크롤 캡처」는 찍을 화면을 천천히 아래로 스크롤하면 이어붙여 긴 이미지로 만들고(머리글·바닥글은 한 번만), 「슬라이드로 나눠 완료」로 여러 장에 나눠 넣어요 · 「📌 작은 창」은 항상 위에 떠서 다른 화면을 보면서 바로 찍어요(Chrome/Edge) · 아래 목록의 ✕로 방금 찍은 이미지 지우기 · <kbd>Esc</kbd> 닫기 · 「캡처 ▾」에서 마우스 커서를 함께 찍을지 고를 수 있어요 · 휴대폰·태블릿에서는 캡처 버튼이 「사진·스크린샷」 불러오기로 바뀌어요 · 「캡처 ▾」의 <b>이미지 품질</b>(원본/고화질/작게)은 캡처·붙여넣기·삽입 모두에 적용되고, 「지금 프로젝트 이미지 줄이기」로 이미 넣은 이미지도 줄일 수 있어요</td></tr>'
  +'<tr><th>📁 폴더</th><td>「📁 폴더」에서 Google Drive·OneDrive·Dropbox 동기화 폴더를 연결하면 저장(Ctrl+S)·자동 저장이 그 폴더로 가고 목록에서 바로 열어요. 설정(즐겨찾기·내 꾸미기·화면)도 파일로 내보내고 불러올 수 있어요. 다른 기기에서 파일이 바뀌면 경고해요</td></tr>'
  +'<tr><th>마스터</th><td>오른쪽 패널 「마스터 만들기/편집」 · 글자에 <kbd>{n}</kbd> 쪽번호, <kbd>{total}</kbd> 전체 쪽수 · 이미지 선택 후 「배경으로 만들기」</td></tr>'
  +'<tr><th>슬라이드</th><td><kbd>PageUp</kbd>/<kbd>PageDown</kbd> 이동 · 방향키(선택 없을 때) · <kbd>E</kbd> HTML 글자 편집</td></tr>'
  +'<tr><th>붙여넣기</th><td><kbd>Ctrl</kbd>+<kbd>V</kbd> 이미지/HTML 코드 · 파일을 창에 끌어놓아도 돼요 (이미지, .html, .lecture)</td></tr>'
  +'<tr><th>파일</th><td><kbd>Ctrl</kbd>+<kbd>S</kbd> 저장 · <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> 다른 이름 · <kbd>Ctrl</kbd>+<kbd>P</kbd> 인쇄/PDF · <kbd>Ctrl</kbd>+<kbd>Z</kbd>/<kbd>Y</kbd> 되돌리기/다시</td></tr>'
  +'<tr><th>발표 시작</th><td><kbd>F5</kbd> 처음부터 · <kbd>Shift</kbd>+<kbd>F5</kbd> 현재부터</td></tr>'
  +'<tr><th>발표 중</th><td><kbd>→</kbd><kbd>Space</kbd> 다음 · <kbd>←</kbd> 이전 · <kbd>P</kbd> 펜 · <kbd>H</kbd> 형광펜 · <kbd>R</kbd> 사각형 · <kbd>O</kbd> 원 · <kbd>A</kbd> 화살표 · <kbd>L</kbd> 레이저 · <kbd>E</kbd> 지우개 · <kbd>C</kbd> 필기 지우기 · <kbd>B</kbd> 검은 화면 · <kbd>W</kbd> 흰 화면 · <kbd>1</kbd>~<kbd>6</kbd> 색 · <kbd>[</kbd><kbd>]</kbd> 굵기 · <kbd>Esc</kbd> 도구 해제/종료</td></tr>'
  +'</table><p class="hint">한글 입력 상태에서도 단축키는 동작해요. 캡처는 위쪽 「캡처」 버튼이나 Win+Shift+S 후 Ctrl+V 를 쓰세요.</p><div class="row"><button class="pri" id="hOk">닫기</button></div>');
  $('#hOk').onclick=closeModal;
}
document.addEventListener('keydown',e=>{
  if(IS_AUD||e.isComposing)return;
  if(pres){presKey(e);return;}
  if($('#modals').firstChild){if(e.key==='Escape')closeModal();return;}
  if($('#cap'))return;
  const t=e.target,tn=t&&t.tagName,c=e.code,ctrl=e.ctrlKey||e.metaKey;
  const typing=(tn==='INPUT'&&!['color','range','checkbox'].includes(t.type))||tn==='TEXTAREA'||(t&&t.isContentEditable);
  if(e.altKey&&!ctrl&&!typing&&(c==='Digit1'||c==='Digit2')){e.preventDefault();togglePanel(c==='Digit1'?'lc':'rc');return;}
  if(ctrl&&c==='KeyP'){e.preventDefault();showPrintDialog();return;}
  if(ctrl&&c==='KeyS'){e.preventDefault();saveProject(e.shiftKey);return;}
  if(typing)return;
  if(ctrl&&c==='KeyZ'){e.preventDefault();e.shiftKey?doRedo():doUndo();return;}
  if(ctrl&&c==='KeyY'){e.preventDefault();doRedo();return;}
  if(ctrl&&e.altKey&&c==='KeyC'){e.preventDefault();copyStyle();return;}
  if(ctrl&&e.altKey&&c==='KeyV'){e.preventDefault();pasteStyle();return;}
  if(ctrl&&(c==='Equal'||c==='NumpadAdd')){e.preventDefault();zoomAt(1.25);return;}
  if(ctrl&&(c==='Minus'||c==='NumpadSubtract')){e.preventDefault();zoomAt(1/1.25);return;}
  if(ctrl&&(c==='Digit0'||c==='Numpad0')){e.preventDefault();zoomFit();return;}
  if(ctrl&&(c==='Digit1'||c==='Numpad1')){e.preventDefault();zoom100();return;}
  if(ctrl&&e.shiftKey&&(c==='BracketRight'||c==='BracketLeft')){e.preventDefault();doAct(c==='BracketRight'?'front':'back');return;}
  if(ctrl&&(c==='KeyC'||c==='KeyX')){return;}
  if(ctrl&&c==='KeyA'){e.preventDefault();setSel(curSlide().objects.filter(o=>!o.locked).map(o=>o.id));renderUI();renderInspector();return;}
  if(ctrl&&c==='KeyG'){e.preventDefault();doAct(e.shiftKey?'ungrp':'grp');return;}
  if(ctrl&&c==='KeyD'){const l=selList();if(l.length){e.preventDefault();snap();const ns=dupObjs(l,24,24);curSlide().objects.push(...ns);setSel(ns.map(o=>o.id));renderStage();renderInspector();}return;}
  if(ctrl)return;
  if(c==='BracketRight'||c==='BracketLeft'){if(sel){e.preventDefault();doAct(c==='BracketRight'?'fwd':'bwd');}return;}
  if((tn==='SELECT'||(tn==='INPUT'&&t.type==='range'))&&c.startsWith('Arrow'))return;
  if(c==='F5'){e.preventDefault();startPresent('single',e.shiftKey?cur:0);return;}
  const m=c.match(/^(?:Digit|Numpad)([1-9])$/);if(m){applyPreset(+m[1]-1);return;}
  const tk={KeyV:'select',KeyR:'rect',KeyO:'ellipse',KeyL:'line',KeyA:'arrow',KeyK:'elbow',KeyN:'num',KeyT:'text',KeyM:'mosaic',KeyP:'pen'};
  if(c==='KeyB'&&!ctrl&&!e.altKey){e.preventDefault();setTool('rect');toolVar='nbox';Object.assign(ST.rect,clone(RECT_VAR.nbox));markTools();markFavs();renderInspector();return;}
  if(c==='KeyH'&&!ctrl&&!e.altKey){e.preventDefault();setTool('rect');toolVar='hl';Object.assign(ST.rect,clone(RECT_VAR.hl));markTools();markFavs();renderInspector();return;}
  if(c==='KeyR'&&!ctrl&&!e.altKey){e.preventDefault();setTool('rect');toolVar='round';Object.assign(ST.rect,clone(RECT_VAR.round));markTools();markFavs();renderInspector();return;}
  if(tk[c]){e.preventDefault();setTool(tk[c]);return;}
  if(c==='KeyE'){toggleTextEdit();return;}
  if(c==='Delete'||c==='Backspace'){if(sel){e.preventDefault();deleteSel();}return;}
  if(c==='Escape'&&cropId){cropId=null;renderUI();renderInspector();return;}
  if(c==='Enter'&&cropId){cropId=null;renderUI();renderInspector();return;}
  if(c==='Escape'){if(editText)toggleTextEdit();else if(sel){sel=null;renderUI();renderInspector();}else setTool('select');return;}
  if(c==='PageDown'){e.preventDefault();go(cur+1);return;}if(c==='PageUp'){e.preventDefault();go(cur-1);return;}
  if(c==='Home'){go(0);return;}if(c==='End'){go(P.slides.length-1);return;}
  if(c.startsWith('Arrow')){
    const l=selList().filter(o=>!o.locked);e.preventDefault();
    if(l.length){if(Date.now()-lastSnap>600)snap();const st=e.shiftKey?10:1,dx=c==='ArrowLeft'?-st:c==='ArrowRight'?st:0,dy=c==='ArrowUp'?-st:c==='ArrowDown'?st:0;for(const o of l)moveObj(o,cloneObj(o),dx,dy);renderStage();}
    else go(cur+(c==='ArrowRight'||c==='ArrowDown'?1:-1));
  }
});

/* ===================== 시작 ===================== */
function initEditor(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){document.body.classList.add('nocap');$('#bCap').textContent='📷 사진·스크린샷';$('#bCap').title='화면 캡처 대신 사진 앨범의 스크린샷을 불러와요';}(()=>{const pr=$('#pres');let sw=null,sd=0;
  pr.addEventListener('pointerdown',e=>{sw=(e.pointerType==='touch'&&pres&&pres.tool==='none'&&!pres.blank)?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;},true);
  pr.addEventListener('pointerup',e=>{if(!sw||e.pointerId!==sw.id||!pres)return;const dx=e.clientX-sw.x,dy=e.clientY-sw.y;sw=null;const ax=Math.abs(dx),ay=Math.abs(dy);if(Math.max(ax,ay)<50)return;sd=Date.now();showP(pres.idx+((ay>ax?dy<0:dx<0)?1:-1));},true);
  pr.addEventListener('click',e=>{if(Date.now()-sd<500){e.stopPropagation();e.preventDefault();}},true);
})();initResizers();$('#hLb').onclick=()=>togglePanel('lc');$('#hRb').onclick=()=>togglePanel('rc');$('#bFoldT').onclick=()=>toggleFold('tc');$('#bFoldF').onclick=()=>toggleFold('fc');document.addEventListener('pointerdown',e=>{if(ov&&!e.target.closest('#thumbs,#inspector,.hdl,.modal,.ddm')){ov=null;applyLayout();}},true);
  applyRatio(P.ratio||'16:9');renderFavs();fitStage();new ResizeObserver(fitStage).observe($('#viewport'));
  renderAll();setTool('select');
  $('#title').addEventListener('input',e=>{P.title=e.target.value;markDirty();});
  $('#bNew').onclick=()=>{if(dirty&&!confirm('저장하지 않은 변경이 있어요. 새로 시작할까요?'))return;loadProject({format:'lecture-slides',title:'제목 없는 강의',slides:[blankSlide()],assets:{},htmls:{},presets:P.presets});fileHandle=null;};
  $('#bOpen').onclick=openProject;$('#bSave').onclick=()=>saveProject(false);$('#bSaveAs').onclick=()=>saveProject(true);
  $('#bCap').onclick=()=>{if(editMaster){toast('마스터 편집을 먼저 끝내 주세요');return;}startCapture();};
  $('#mbDone').onclick=exitMaster;
  $('#bSnap').onclick=()=>{snapOn=!snapOn;lsSet('ls.snap',snapOn?'1':'0');updateStatus();toast(snapOn?'스냅 켬: 도형이 가장자리·중앙에 달라붙어요':'스냅 끔');};
  $('#zIn').onclick=()=>zoomAt(1.25);$('#zOut').onclick=()=>zoomAt(1/1.25);$('#zFit').onclick=zoomFit;$('#z100').onclick=zoom100;
  const zi=$('#zPct');zi.onfocus=()=>zi.select();zi.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){const v=parseFloat(String(zi.value).replace('%',''));if(v>0)zoomTo(v/100);zi.blur();updateStatus();}else if(e.key==='Escape'){zi.blur();updateStatus();}};zi.onblur=()=>updateStatus();
  /* 드롭다운 메뉴 공통 */
  document.addEventListener('click',e=>{const t=e.target.closest('[data-dd]');const id=t&&t.dataset.dd;document.querySelectorAll('.ddm').forEach(m=>{if(m.id===id)m.hidden=!m.hidden;else m.hidden=true;});if(!t&&e.target.closest('.ddm'))return;});
  document.querySelectorAll('.ddm').forEach(m=>m.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('.ddh'))setTimeout(()=>{m.hidden=true;},0);}));
  $('#bOpenFolder').onclick=showFolder;
  const setPM=v=>{pasteMode=v;lsSet('ls.pasteMode',v);$('#pmNew').textContent=(v==='new'?'✔ ':'　')+'새 슬라이드로 넣기';$('#pmHere').textContent=(v==='here'?'✔ ':'　')+'현재 슬라이드에 얹기';$('#bCapDd').title='이미지 넣는 위치: '+(v==='new'?'새 슬라이드':'현재 슬라이드');};
  const setIQ=v=>{imgQ=v;lsSet('ls.imgQ',v);for(const k in IMG_Q)$('#iq_'+k).textContent=(k===v?'✔ ':'　')+IMG_Q[k];};for(const k in IMG_Q)$('#iq_'+k).onclick=()=>setIQ(k);setIQ(imgQ);
  const setCur=v=>{capCursor=v;lsSet('ls.capCursor',v);$('#cur_always').textContent=(v==='always'?'✔ ':'　')+'함께 찍기';$('#cur_never').textContent=(v==='never'?'✔ ':'　')+'빼고 찍기 (Chrome·Edge 일부)';};$('#cur_always').onclick=()=>setCur('always');$('#cur_never').onclick=()=>setCur('never');setCur(capCursor);$('#bShrink').onclick=shrinkAllImages;
  $('#pmNew').onclick=()=>setPM('new');$('#pmHere').onclick=()=>setPM('here');setPM(lsGet('ls.pasteMode')==='here'?'here':'new');
  const expWarn=fn=>()=>{if(dirty)toast('참고: 편집용 원본은 아직 저장 전이에요 (Ctrl+S)');fn();};
  new MutationObserver(()=>{$('#stHint').title=$('#stHint').textContent;}).observe($('#stHint'),{childList:true,characterData:true,subtree:true});
  $('#bImg').onclick=()=>$('#fImg').click();
  $('#fImg').addEventListener('change',async e=>{const fs=[...e.target.files];e.target.value='';await addImageFiles(fs);});
  $('#bHtml').onclick=()=>{
    const m=modal('<h3>HTML 가져오기</h3><p>Claude나 Gemini가 만든 HTML 파일을 고르거나, 코드를 붙여넣으세요.</p><div class="row"><button class="pri" id="hFile">HTML 파일 선택</button></div><p class="hint">또는 코드 붙여넣기</p><textarea id="hTxt" placeholder="<!DOCTYPE html> ..."></textarea><div class="row"><button id="hGo">붙여넣은 코드로 가져오기</button><button id="hNo">취소</button></div>');
    $('#hFile',m).onclick=()=>$('#fHtml').click();$('#hNo',m).onclick=closeModal;
    $('#hGo',m).onclick=()=>{const t=$('#hTxt',m).value;if(!t.trim())return;openImportDialog(t,'붙여넣은 HTML');};
  };
  $('#fHtml').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(f)openImportDialog(await readFileText(f),f.name);});
  $('#bPdf').onclick=()=>$('#fPdf').click();
  $('#fPdf').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)openPdfDialog(f);});
  $('#bPng').onclick=expWarn(exportPNG);$('#bPrint').onclick=expWarn(showPrintDialog);$('#bPptx').onclick=expWarn(()=>exportPPTX());$('#bUndo').onclick=doUndo;$('#bRedo').onclick=doRedo;$('#bHelp').onclick=showHelp;
  $('#bPlay').onclick=()=>startPresent('single',cur);$('#bPresenter').onclick=()=>startPresent('presenter',cur);
  $('#toolbar').addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(!b)return;setTool(b.dataset.tool);if(b.dataset.var){toolVar=b.dataset.var;Object.assign(ST.rect,clone(RECT_VAR[toolVar]));markTools();markFavs();renderInspector();}});
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
  offerRestore();
  $('#bFolder').onclick=showFolder;idb.get('dir').then(h=>{dirHandle=h||null;updateFolderBtn();}).catch(()=>{});
  addEventListener('focus',()=>showExtBanner(false));document.addEventListener('visibilitychange',()=>{if(!document.hidden)showExtBanner(false);});
}
if(IS_AUD)initAudience();else initEditor();

/* ===================== PDF 가져오기 (pdf.js) ===================== */
let pdfReady=false;
function initPdfJs(){
  if(pdfReady)return true;if(!window.pdfjsLib)return false;
  const w=document.getElementById('pdfWorkerSrc');
  pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([w.textContent],{type:'text/javascript'}));
  pdfReady=true;return true;
}
function parsePageRange(str,n){
  str=(str||'').trim();if(!str)return Array.from({length:n},(_,i)=>i+1);
  const set=new Set();
  for(const part of str.split(',')){
    const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)continue;
    let a=+m[1],b=m[2]?+m[2]:a;if(a>b)[a,b]=[b,a];
    for(let i=Math.max(1,a);i<=Math.min(n,b);i++)set.add(i);
  }
  return [...set].sort((x,y)=>x-y);
}
async function openPdfDialog(file){
  if(!initPdfJs()){toast('PDF 모듈을 불러오지 못했어요');return;}
  let pdf;
  try{pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;}
  catch(err){toast('PDF를 열 수 없어요: '+(err&&err.message||err));return;}
  const n=pdf.numPages;
  const m=modal('<h3>PDF 가져오기</h3><p>'+esc(file.name)+' · 총 <b>'+n+'</b>쪽</p>'
    +'<p>가져올 쪽 (비우면 전체, 예: 1-5, 8)</p><input type="text" id="pgr" placeholder="전체">'
    +'<p>화질</p><select id="pgq"><option value="1.5">보통 (파일이 작아요)</option><option value="2.2" selected>선명 (권장)</option><option value="3">아주 선명 (파일이 커요)</option></select>'
    +'<p class="hint">쪽마다 슬라이드 한 장으로 들어오고, 그 위에 도형·모자이크·글자·필기를 올릴 수 있어요. PDF 안의 원래 글자는 수정되지 않아요.</p>'
    +'<div class="row"><button class="pri" id="pgo">가져오기</button><button id="pno">취소</button></div>');
  m.parentNode.dataset.sticky='1';
  $('#pno',m).onclick=()=>{closeModal();pdf.destroy();};
  $('#pgo',m).onclick=async()=>{
    const pages=parsePageRange($('#pgr',m).value,n),q=+$('#pgq',m).value;
    if(!pages.length){toast('가져올 쪽을 확인해 주세요');return;}
    if(pages.length>60&&!confirm(pages.length+'쪽은 많은 편이라 파일이 커질 수 있어요. 계속할까요?'))return;
    m.innerHTML='<h3>PDF 가져오는 중…</h3><p id="pgp">0 / '+pages.length+'</p>';
    const news=[];
    try{
      for(let i=0;i<pages.length;i++){
        const page=await pdf.getPage(pages[i]),v1=page.getViewport({scale:1});
        const fit=Math.min(W/v1.width,H/v1.height),vw=v1.width*fit,vh=v1.height*fit;
        const vp=page.getViewport({scale:fit*q}),c=document.createElement('canvas');
        c.width=Math.round(vp.width);c.height=Math.round(vp.height);
        const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
        await page.render({canvasContext:g,viewport:vp}).promise;
        const url=c.toDataURL('image/jpeg',0.92),aid=uid();P.assets[aid]=url;
        const sl=blankSlide();sl.objects.push({id:uid(),t:'img',src:aid,x:(W-vw)/2,y:(H-vh)/2,w:vw,h:vh});sl.label='PDF '+pages[i]+'쪽';sl.master='none';news.push(sl);
        const pp=document.getElementById('pgp');if(pp)pp.textContent=(i+1)+' / '+pages.length;
        page.cleanup();
      }
    }catch(err){closeModal();toast('PDF 변환 중 오류: '+(err&&err.message||err));pdf.destroy();return;}
    pdf.destroy();snap();
    const only=P.slides.length===1&&P.slides[0].type==='blank'&&!P.slides[0].objects.length;
    if(only){P.slides=news;cur=0;}else{P.slides.splice(cur+1,0,...news);cur++;}
    closeModal();go(cur);toast('PDF '+news.length+'쪽을 슬라이드로 가져왔어요');
  };
}
