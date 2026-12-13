
import { supabase } from './src/lib/supabase.js';
import { getRememberedAccounts, rememberAccount, forgetAccount } from './src/services/device-accounts.js';
import { startPresence, stopPresence } from './src/services/presence.js';
import { publishVideo } from './services/video-upload.js';
import { createNotification } from './services/notifications.js';
import { sendDirectMessage, listDirectMessages, sendFriendRequest, setPrivateNickname, getMyStreaks } from './services/messaging.js';
import { followChannel, unfollowChannel, toggleVideoLike, publishChannelPost, saveWatchPosition } from './services/community.js';
import { saveVideoDraft, saveChapters, addCaption, addDub, createVideoPoll } from './services/creator.js';
import { listFamilyLinks, inviteFamilyMember, updateFamilyControls, requestExtraTime, recordActiveSeconds } from './services/family.js';
import { scheduleLive, createDevicePairCode } from './services/live.js';
import { submitReport, listModerationQueue } from './services/moderation.js';
import { recordRecapEvent, getAnnualRecap } from './services/recap.js';
import { renderIcons } from './components/icons.js';
const $=s=>document.querySelector(s);const $=s=>document.querySelectorAll(s);
renderIcons();
function openModal(id){$('#'+id).classList.add('show')}function closeModal(id){$('#'+id).classList.remove('show')}
$$('[data-close]').forEach(b=>b.addEventListener('click',()=>closeModal(b.dataset.close)));
$$('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target===m)closeModal(m.id)}));
let authMode='login';
function setMode(mode='login'){
 authMode='login';
 $('#authPassword').value='';
 $('#authStatus').textContent='';
 $('#authSend').textContent='Giriş yap';
 $('#accountHeading').textContent='FLAME hesabına giriş yap';
 $('#loginMode').className='action';
 $('#displayNameRow').hidden=true;
 $('#authEmailRow').hidden=true;
 $('#authEmail').required=false;
 $('#authPassword').autocomplete='current-password';
 renderRememberedAccounts();
}
function renderRememberedAccounts(){
 const root=$('#rememberedAccounts');const accounts=getRememberedAccounts();
 if(!accounts.length){root.style.display='none';root.innerHTML='';return;}
 root.style.display='block';
 root.innerHTML='<b>Bu cihazda kullanılan hesaplar</b>'+accounts.map(a=>'<button type="button" data-account-email="'+escapeHtml(a.email)+'" data-account-username="'+escapeHtml(a.username)+'" style="display:flex;width:100%;justify-content:space-between;align-items:center;background:#242424;border:0;border-radius:8px;padding:10px;margin-top:7px;color:white;text-align:left"><span>@'+escapeHtml(a.username)+'<small style="display:block;color:#aaa">'+escapeHtml(a.email)+'</small></span><span>Seç</span></button>').join('');
 root.querySelectorAll('[data-account-email]').forEach(b=>b.addEventListener('click',()=>{$('#authUsername').value=b.dataset.accountUsername;$('#authEmail').value=b.dataset.accountEmail;$('#authPassword').focus();}));
}
$('#loginMode').addEventListener('click',()=>setMode('login'));
async function renderAccount(session){
 const signed=!!session;$('#authForm').hidden=signed;$('#signedInPanel').hidden=!signed;
 if(signed){
  let {data:profile}=await supabase.from('profiles').select('username,display_name,is_founder,is_verified,is_developer').eq('id',session.user.id).maybeSingle();
  const label=profile?.display_name||session.user.email;
  $('#signedInText').textContent=label+' (@'+(profile?.username||'kullanıcı')+')'+(profile?.is_founder?' · FLAME Kurucusu':'')+(profile?.is_verified?' · Mavi tik':'')+(profile?.is_developer?' · Geliştirici tiki':'');
  $('#accountBtn').textContent=label.length>12?label.slice(0,11)+'…':label;
  $('#accountBtn').title='Hesabım';$('#openAdminPanel').hidden=!profile?.is_founder;
  startPresence();
 }else{stopPresence();$('#accountBtn').textContent='Giriş yap';$('#accountBtn').title='FLAME hesabına giriş yap';$('#openAdminPanel').hidden=true;}
}
$('#accountBtn').addEventListener('click',async()=>{const {data:{session}}=await supabase.auth.getSession();await renderAccount(session);if(!session)setMode('login');openModal('accountModal')});
$('#authSend').addEventListener('click',async()=>{
 const identity=$('#authUsername').value.trim();
 const password=$('#authPassword').value;
 if(!identity){$('#authStatus').textContent='Kullanıcı adını veya e-posta adresini yaz.';return;}
 if(password.length<8){$('#authStatus').textContent='Şifre en az 8 karakter olmalı.';return;}
 $('#authSend').disabled=true;$('#authStatus').textContent='Giriş yapılıyor…';
 try{
  let result;
  if(identity.includes('@')){
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) throw new Error('E-posta adresi geçerli değil.');
   result=await supabase.auth.signInWithPassword({email:identity.toLowerCase(),password});
  }else{
   const response=await fetch('https://ymvengayvadnsfuzcmuc.supabase.co/functions/v1/username-login',{
    method:'POST',headers:{'Content-Type':'application/json','apikey':'sb_publishable_CaQu_oWtVHtfODin6XlJeg_j7nxjhNL'},
    body:JSON.stringify({username:identity,password})
   });
   const payload=await response.json();
   if(!response.ok)throw new Error(payload.error||'Kullanıcı adı veya şifre hatalı.');
   result=await supabase.auth.setSession({access_token:payload.access_token,refresh_token:payload.refresh_token});
  }
  if(result.error)throw result.error;
  const session=result.data.session;
  const {data:profile}=await supabase.from('profiles').select('username').eq('id',session.user.id).maybeSingle();
  rememberAccount({username:profile?.username||identity,email:session.user.email||''});
  await renderAccount(session);
  $('#authStatus').textContent='Giriş başarılı.';
  setTimeout(()=>closeModal('accountModal'),650);
 }catch(error){$('#authStatus').textContent='Giriş yapılamadı: '+(error.message||'Beklenmeyen hata');}
 finally{$('#authSend').disabled=false;}
});
$('#authSignOut').addEventListener('click',async()=>{const {error}=await supabase.auth.signOut();if(error){$('#signedInText').textContent='Çıkış yapılamadı: '+error.message;return;}await renderAccount(null);setMode('login');$('#authUsername').value='';$('#authPassword').value='';closeModal('accountModal')});
supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>renderAccount(session))});
(async()=>{const {data:{session}}=await supabase.auth.getSession();await renderAccount(session)})();

let adminProfiles=[];
$('#openAdminPanel').addEventListener('click',async()=>{closeModal('accountModal');openModal('adminModal');await loadAdminPanel();});
async function loadAdminPanel(){
 $('#adminStatus').textContent='';$('#adminUsers').textContent='Hesaplar yükleniyor…';
 const {data,error}=await supabase.from('profiles').select('id,username,display_name,is_founder,is_verified,is_developer,last_seen_at').order('created_at',{ascending:true}).limit(500);
 if(error){$('#adminUsers').textContent='Hesaplar yüklenemedi: '+error.message;return;}
 adminProfiles=data||[];renderAdminUsers();
 const now=Date.now(),active=adminProfiles.filter(p=>p.last_seen_at&&now-Date.parse(p.last_seen_at)<5*60*1000).length;
 $('#activeCount').textContent=active;$('#offlineCount').textContent=adminProfiles.length-active;$('#totalCount').textContent=adminProfiles.length; 
 const {data:logs,error:logError}=await supabase.from('flame_admin_audit_log').select('action,details,created_at').order('created_at',{ascending:false}).limit(8);
 $('#adminAudit').textContent=logError?'İşlem geçmişi yüklenemedi.':(logs||[]).map(x=>new Date(x.created_at).toLocaleString('tr')+' — '+x.action+' — '+JSON.stringify(x.details)).join('\n')||'Henüz işlem yok.';
}
function renderAdminUsers(){
 const q=$('#adminUserSearch').value.trim().toLocaleLowerCase('tr');
 const rows=adminProfiles.filter(p=>((p.username||'')+' '+(p.display_name||'')).toLocaleLowerCase('tr').includes(q));
 $('#adminUsers').innerHTML=rows.map(p=>'<label style="display:flex;gap:10px;align-items:center;padding:8px;border-bottom:1px solid #292929"><input type="checkbox" class="admin-user-check" value="'+p.id+'"><span><b>'+escapeHtml(p.display_name||p.username||'Kullanıcı')+'</b> <span class="muted">@'+escapeHtml(p.username||'')+'</span>'+(p.is_founder?' · Kurucu':'')+(p.is_verified?' · Mavi tik':'')+(p.is_developer?' · Geliştirici tiki':'')+'</span></label>').join('')||'Eşleşen hesap bulunamadı.';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
$('#adminUserSearch').addEventListener('input',renderAdminUsers);
$('#inviteUser').addEventListener('click',async()=>{
 const email=$('#inviteEmail').value.trim().toLowerCase(),username=$('#inviteUsername').value.trim().replace(/^@/,'').toLowerCase(),display_name=$('#inviteDisplayName').value.trim()||username;
 $('#inviteUser').disabled=true;$('#inviteStatus').textContent='Davet hazırlanıyor…';
 try{
  const {data:{session}}=await supabase.auth.getSession();
  const {data,error}=await supabase.functions.invoke('invite-user',{body:{email,username,display_name}});
  if(error)throw error;
  $('#inviteStatus').textContent='Davet e-postası gönderildi: '+data.email;
  $('#inviteEmail').value='';$('#inviteUsername').value='';$('#inviteDisplayName').value='';
  await loadAdminPanel();
 }catch(e){$('#inviteStatus').textContent=e.message||'Davet gönderilemedi.';}
 finally{$('#inviteUser').disabled=false;}
});
$('#applyFeature').addEventListener('click',async()=>{
 const ids=[...$('.admin-user-check:checked')].map(x=>x.value);
 const key=$('#featureKey').value.trim(),label=$('#featureLabel').value.trim();
 let config;try{config=JSON.parse($('#featureConfig').value||'{}');}catch(e){$('#adminStatus').textContent='JSON ayarları geçerli değil.';return;}
 if(!ids.length){$('#adminStatus').textContent='Önce en az bir hesap seç.';return;}
 if(!/^[a-z][a-z0-9_]{1,63}$/.test(key)||label.length<2){$('#adminStatus').textContent='Özellik anahtarı ve adı geçerli olmalı.';return;}
 if(!config||Array.isArray(config)||typeof config!=='object'){$('#adminStatus').textContent='Ayarlar JSON nesnesi olmalı.';return;}
 $('#applyFeature').disabled=true;$('#adminStatus').textContent='Özellik atanıyor…';
 const {data:{user}}=await supabase.auth.getUser();
 const rows=ids.map(user_id=>({user_id,feature_key:key,feature_label:label,config,is_enabled:$('#featureEnabled').checked,assigned_by:user.id}));
 const {error}=await supabase.from('flame_account_features').insert(rows);
 if(error){$('#adminStatus').textContent='İşlem başarısız: '+error.message;$('#applyFeature').disabled=false;return;}
 const {error:logError}=await supabase.from('flame_admin_audit_log').insert({actor_id:user.id,action:'account_feature_assigned',details:{feature_key:key,feature_label:label,target_count:ids.length,enabled:$('#featureEnabled').checked}});
 $('#applyFeature').disabled=false;
 $('#adminStatus').textContent=logError?'Özellikler atandı; işlem kaydı yazılamadı.':'Özellik '+ids.length+' hesaba uygulandı.';
 await loadAdminPanel();
});

$('#uploadTop').addEventListener('click',()=>openModal('uploadModal'));
$('#explore').addEventListener('click',()=>$('#grid').scrollIntoView({behavior:'smooth'}));
function playCard(card){const p=$('#player');p.pause();p.src=card.dataset.src;p.poster=card.dataset.poster||'';$('#playerTitle').textContent=card.dataset.title;$('#playerInfoTitle').textContent=card.dataset.title;openModal('playerModal');p.load();p.play().catch(()=>{});}
$$('.video-card').forEach(c=>c.addEventListener('click',e=>{if(e.target.closest('.more'))return;playCard(c)}));
$('#playerModal').addEventListener('click',e=>{if(e.target.classList.contains('modal'))$('#player').pause()});
function filter(){const q=$('#search').value.toLocaleLowerCase('tr');const kind=$('.chip.active')?.dataset.filter||'all';let count=0;$$('.video-card').forEach(c=>{const ok=(kind==='all'||c.dataset.kind===kind||kind==='popular')&&c.dataset.title.toLocaleLowerCase('tr').includes(q);c.style.display=ok?'':'none';if(ok)count++});$('#empty').style.display=count?'none':'block'}
$$('.chip').forEach(b=>b.addEventListener('click',()=>{$$('.chip').forEach(x=>x.classList.remove('active'));b.classList.add('active');filter()}));
$('#search').addEventListener('input',filter);$('#searchBtn').addEventListener('click',filter);
let videoUrl='',coverUrl='';
$('#videoFile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;if(videoUrl)URL.revokeObjectURL(videoUrl);videoUrl=URL.createObjectURL(f);$('#videoPreview').innerHTML='';const v=document.createElement('video');v.controls=true;v.src=videoUrl;$('#videoPreview').append(v);});
$('#coverFile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;if(coverUrl)URL.revokeObjectURL(coverUrl);coverUrl=URL.createObjectURL(f);$('#coverPreview').innerHTML='';const img=document.createElement('img');img.src=coverUrl;img.alt='Seçilen kapak';$('#coverPreview').append(img);});
async function loadPublishedVideos(){
 const grid=$('#grid'),empty=$('#noVideos');
 const {data,error}=await supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,published_at').eq('visibility','public').not('published_at','is',null).order('published_at',{ascending:false}).limit(36);
 if(error){empty.style.display='block';empty.innerHTML='<h2>Videolar yüklenemedi</h2><p class="muted">'+escapeHtml(error.message)+'</p>';return;}
 const videos=data||[];
 grid.innerHTML=videos.map(v=>'<article class="video-card" data-src="'+escapeHtml(v.video_url||'')+'" data-title="'+escapeHtml(v.title)+'" data-poster="'+escapeHtml(v.thumbnail_url||'')+'"><div class="thumb">'+(v.thumbnail_url?'<img src="'+escapeHtml(v.thumbnail_url)+'" alt="">':'<div style="height:100%;display:grid;place-items:center;color:#777">FLAME</div>')+'</div><div class="video-meta"><span class="avatar">F</span><div><p class="video-title">'+escapeHtml(v.title)+'</p><div class="video-sub">FLAME kullanıcısı · '+new Date(v.published_at).toLocaleDateString('tr-TR')+'</div></div></div></article>').join('');
 empty.style.display=videos.length?'none':'block';
 $('.video-card').forEach(c=>c.addEventListener('click',()=>playCard(c)));
}
$('#previewUpload').addEventListener('click',async()=>{
 const videoFile=$('#videoFile').files[0],thumbnailFile=$('#coverFile').files[0]||null;
 if(!videoFile){$('#uploadStatus').textContent='Önce bir video dosyası seç.';return;}
 const button=$('#previewUpload');button.disabled=true;button.textContent='Yükleniyor…';$('#uploadStatus').textContent='Video güvenli depolamaya aktarılıyor…';
 try{
  const row=await publishVideo({videoFile,thumbnailFile,title:$('#videoName').value,description:$('#videoDesc').value});
  $('#uploadStatus').textContent='“'+row.title+'” FLAME’de yayınlandı.';
  $('#videoFile').value='';$('#coverFile').value='';$('#videoName').value='';$('#videoDesc').value='';
  $('#videoPreview').textContent='Video önizlemesi';$('#coverPreview').textContent='Kapak fotoğrafı önizlemesi';
  await loadPublishedVideos();
 }catch(error){$('#uploadStatus').textContent=error.message||'Video yayınlanamadı.';}
 finally{button.disabled=false;button.textContent='Videoyu yayınla';}
});
loadPublishedVideos();
