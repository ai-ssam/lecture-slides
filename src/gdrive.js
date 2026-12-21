/* ===================== 구글 드라이브 저장/열기 (OAuth, drive.file 권한) =====================
   shortcut: 앱이 만든 파일만 다룸(drive.file), 자동 저장 없음 · 다른 사람이 만든 .lecture는 열기 목록에 안 나옴(필요하면 Picker 추가) */
const GD_SCOPE='https://www.googleapis.com/auth/drive.file',GD_API='https://www.googleapis.com/drive/v3/files',GD_UP='https://www.googleapis.com/upload/drive/v3/files';
let gdTok=null,gdExp=0,gdMod=0;
const GD_DEFAULT_CLIENT='912511531665-k9cnf4gjsqgd7r609gmhjq9omv6e2ji2.apps.googleusercontent.com'; // 공개해도 안전한 값(원본 도메인으로 제한됨)
const gdClient=()=>lsGet('ls.gdClient')||GD_DEFAULT_CLIENT;
function gdLoadGis(){return new Promise((res,rej)=>{if(window.google&&google.accounts&&google.accounts.oauth2)return res();const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=res;s.onerror=()=>rej(new Error('구글 로그인 스크립트를 불러오지 못했어요 (인터넷 연결 확인)'));document.head.appendChild(s);});}
async function gdAuth(pick){
  if(!pick&&gdTok&&Date.now()<gdExp-60000)return gdTok;
  if(location.protocol==='file:'||location.origin==='null')throw new Error('구글 로그인은 웹 주소(https)로 열었을 때만 돼요. 파일을 더블클릭해서 연 상태에서는 「동기화 폴더」를 쓰세요');
  await gdLoadGis();
  return new Promise((res,rej)=>{
    const tc=google.accounts.oauth2.initTokenClient({client_id:gdClient(),scope:GD_SCOPE,callback:r=>{if(r.error)return rej(new Error('로그인 실패: '+(r.error_description||r.error)));gdTok=r.access_token;gdExp=Date.now()+(+r.expires_in||3600)*1000;res(gdTok);},error_callback:e=>rej(new Error('로그인 창이 닫혔어요 ('+(e&&e.type||'취소')+')'))});
    tc.requestAccessToken(pick?{prompt:'select_account'}:undefined);
  });
}
async function gdFetch(url,opt,retry=1){
  const t=await gdAuth(),r=await fetch(url,{...opt,headers:{...(opt&&opt.headers),Authorization:'Bearer '+t}});
  if(r.status===401&&retry){gdTok=null;return gdFetch(url,opt,0);}
  if(!r.ok){let m='';try{m=(await r.json()).error.message;}catch(e){}const e=new Error(m||('드라이브 오류 '+r.status));e.status=r.status;throw e;}
  return r;
}
async function gdSave(){
  const data=serialize(),name=safeName(P.title)+'.lecture';
  try{
    toast('드라이브에 저장 중…');
    let r=null;
    if(P.gdId){
      try{
        const m=await(await gdFetch(GD_API+'/'+P.gdId+'?fields=modifiedTime')).json();
        if(gdMod&&Date.parse(m.modifiedTime)!==gdMod&&!confirm('⚠ 드라이브의 이 파일이 다른 곳에서 바뀌었어요.\n지금 저장하면 그쪽 변경이 사라져요.\n\n확인: 덮어쓰기 · 취소: 저장 안 함'))return toast('저장을 취소했어요');
        await gdFetch(GD_API+'/'+P.gdId+'?fields=id',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
        r=await gdFetch(GD_UP+'/'+P.gdId+'?uploadType=media&fields=id,modifiedTime',{method:'PATCH',headers:{'Content-Type':'application/json'},body:data});
      }catch(e){if(e.status!==404)throw e;P.gdId=null;}
    }
    if(!r){
      const b='ls'+Date.now(),meta={name,mimeType:'application/json',appProperties:{app:'lecture-slides'}};
      if(gdFolder)meta.parents=[gdFolder.id];
      const post=()=>gdFetch(GD_UP+'?uploadType=multipart&fields=id,modifiedTime',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:'--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+b+'\r\nContent-Type: application/json\r\n\r\n'+data+'\r\n--'+b+'--'});
      try{r=await post();}catch(e){if(!(gdFolder&&e.status===404))throw e;toast('저장 폴더를 찾을 수 없어 「내 드라이브」에 저장해요');gdSetFolder(null);delete meta.parents;r=await post();}
    }
    const j=await r.json();P.gdId=j.id;gdMod=Date.parse(j.modifiedTime);addRecentGd(j.id,name);
    dirty=false;$('#dirty').textContent='저장됨';setTimeout(()=>{if(!dirty)$('#dirty').textContent='';},2500);
    toast('구글 드라이브에 저장했어요: '+name);
  }catch(err){toast('드라이브 저장 실패: '+(err&&err.message||err));}
}
async function gdOpenId(id){
  const text=await(await gdFetch(GD_API+'/'+id+'?alt=media')).text(),meta=await(await gdFetch(GD_API+'/'+id+'?fields=modifiedTime,name')).json();
  openText(text,null);P.gdId=id;gdMod=Date.parse(meta.modifiedTime);fileHandle=null;addRecentGd(id,meta.name||P.title);
}
/* ---- 저장 폴더 고르기 (Google Picker: 고른 폴더에만 접근 권한이 생김) ---- */
const GD_API_KEY='AIzaSyCoKsF8QkxRkugdd_ti1P1K2_lueUXcH5c'; // Picker용 API 키(웹사이트 제한: ai-ssam-web-slides.vercel.app, docs.google.com)
const GD_APP_ID=GD_DEFAULT_CLIENT.split('-')[0]; // 클라우드 프로젝트 번호
let gdFolder=null;try{gdFolder=JSON.parse(lsGet('ls.gdFolder')||'null');}catch(e){}
function gdSetFolder(f){gdFolder=f;lsSet('ls.gdFolder',f?JSON.stringify(f):'');const b=$('#bGdFolder'),r=$('#bGdRoot');if(b)b.textContent='☁ 저장 폴더: '+(f?f.name:'내 드라이브')+' ▸';if(r)r.hidden=!f;}
function gdLoadPicker(){return new Promise((res,rej)=>{const err=()=>rej(new Error('폴더 선택 창을 불러오지 못했어요 (인터넷 연결 확인)')),go=()=>gapi.load('picker',{callback:res,onerror:err});if(window.gapi&&gapi.load)return go();const s=document.createElement('script');s.src='https://apis.google.com/js/api.js';s.onload=go;s.onerror=err;document.head.appendChild(s);});}
async function gdPickFolder(){
  try{
    const key=lsGet('ls.gdKey')||GD_API_KEY;if(!key){toast('폴더 고르기는 아직 준비 중이에요 (API 키 등록 필요)');return;}
    const tok=await gdAuth();await gdLoadPicker();
    const view=new google.picker.DocsView(google.picker.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder');
    const f=await new Promise(res=>new google.picker.PickerBuilder().addView(view).setOAuthToken(tok).setDeveloperKey(key).setAppId(GD_APP_ID).setTitle('저장할 폴더를 고르세요').setCallback(d=>{if(d.action===google.picker.Action.PICKED)res(d.docs[0]);else if(d.action===google.picker.Action.CANCEL)res(null);}).build().setVisible(true));
    if(!f)return;
    gdSetFolder({id:f.id,name:f.name});
    if(P.gdId&&confirm('지금 프로젝트도 「'+f.name+'」 폴더로 옮길까요?')){
      const m=await(await gdFetch(GD_API+'/'+P.gdId+'?fields=parents')).json();
      await gdFetch(GD_API+'/'+P.gdId+'?addParents='+encodeURIComponent(f.id)+'&removeParents='+encodeURIComponent((m.parents||[]).join(','))+'&fields=id',{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'});
      toast('「'+f.name+'」 폴더로 옮겼어요');
    }else toast('이제 드라이브에 새로 저장하면 「'+f.name+'」 폴더에 들어가요');
  }catch(e){toast('폴더를 고를 수 없어요: '+(e&&e.message||e));}
}
async function gdOpenList(){
  try{
    const q=encodeURIComponent("trashed=false and appProperties has { key='app' and value='lecture-slides' }");
    const j=await(await gdFetch(GD_API+'?q='+q+'&orderBy=modifiedTime desc&pageSize=50&fields=files(id,name,modifiedTime)')).json();
    const fs=j.files||[];
    const m=modal('<h3>☁ 구글 드라이브에서 열기</h3>'+(fs.length?'<table>'+fs.map(f=>'<tr><td><button class="gdf" data-id="'+esc(f.id)+'" style="border:0;background:none;text-align:left;cursor:pointer;color:var(--ink)">'+esc(f.name.replace(/\.lecture$/,''))+'</button></td><td style="color:var(--mut)">'+esc(new Date(f.modifiedTime).toLocaleString())+'</td></tr>').join('')+'</table>':'<p class="hint">이 프로그램으로 드라이브에 저장한 프로젝트가 아직 없어요.</p>')+'<div class="row"><button id="gdX">닫기</button></div>','gd');
    m.addEventListener('click',async e=>{
      if(e.target.id==='gdX'){closeModal();return;}
      const b=e.target.closest('.gdf');if(!b)return;
      if(dirty&&!confirm('저장하지 않은 변경이 있어요. 그래도 열까요?'))return;
      try{toast('여는 중…');await gdOpenId(b.dataset.id);closeModal();}
      catch(err){toast('열 수 없어요: '+err.message);}
    });
  }catch(err){toast('드라이브 오류: '+(err&&err.message||err));}
}
gdSetFolder(gdFolder);$('#bGdFolder').onclick=gdPickFolder;$('#bGdRoot').onclick=()=>{gdSetFolder(null);toast('이제 「내 드라이브」 맨 위에 저장해요');};
$('#bGdSave').onclick=gdSave;$('#bGdOpen').onclick=gdOpenList;$('#bGdSwitch').onclick=async()=>{gdTok=null;gdMod=0;try{await gdAuth(true);toast('로그인했어요 · 이 계정의 드라이브에 저장돼요');}catch(e){toast(e.message);}};
