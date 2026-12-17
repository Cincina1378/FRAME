
import { supabase } from './lib/supabase.js';
import { getRememberedAccounts, rememberAccount, forgetAccount } from './services/device-accounts.js';
import { startPresence, stopPresence } from './services/presence.js';
import { publishVideo } from './services/video-upload.js';
import { createNotification, getNotificationPreferences, saveNotificationPreferences, listNotifications } from './services/notifications.js';
import { sendDirectMessage, listDirectMessages, sendFriendRequest, setPrivateNickname, getMyStreaks, createGroupChat, listMyGroups, listGroupMessages, sendGroupMessage, acceptFriendRequest, listFriendRequests } from './services/messaging.js';
import { followChannel, unfollowChannel, toggleVideoLike, publishChannelPost, saveWatchPosition } from './services/community.js';
import { saveVideoDraft, saveChapters, addCaption, addDub, createVideoPoll } from './services/creator.js';
import { listFamilyLinks, listFamilyInvites, inviteFamilyMember, verifyFamilyInvite, updateFamilyControls, requestExtraTime, decideTimeRequest, recordActiveSeconds, getMyFamilyControl } from './services/family.js';
import { publishStory, listActiveStories } from './services/stories.js';
import { scheduleLive, createDevicePairCode } from './services/live.js';
import { submitReport, listModerationQueue } from './services/moderation.js';
import { recordRecapEvent, getAnnualRecap } from './services/recap.js';
import { renderIcons, icon } from './components/icons.js';
const $=s=>document.querySelector(s);const $$=s=>document.querySelectorAll(s);
const WATCH_KEY='flame.watch.seconds.'+new Date().toISOString().slice(0,10);
let activeWatchSeconds=Number(localStorage.getItem(WATCH_KEY)||0);
renderIcons();
function openModal(id){$('#'+id).classList.add('show')}function closeModal(id){$('#'+id).classList.remove('show')}
$$('[data-close]').forEach(b=>b.addEventListener('click',()=>closeModal(b.dataset.close)));
$$('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target===m&&!['breakReminder','familyTimeModal'].includes(m.id))closeModal(m.id)}));
let authMode='login';
function setMode(mode='login'){
 authMode=mode==='signup'?'signup':'login';
 $('#authPassword').value='';
 $('#authStatus').textContent='';
 $('#authSend').textContent=authMode==='signup'?'Hesap oluştur':'Giriş yap';
 $('#accountHeading').textContent=authMode==='signup'?'FLAME hesabını oluştur':'FLAME hesabına giriş yap';
 $('#loginMode').classList.toggle('active',authMode==='login');
 $('#signupMode').classList.toggle('active',authMode==='signup');
 $('#displayNameRow').hidden=authMode!=='signup';
 $('#authEmailRow').hidden=authMode!=='signup';
 $('#authEmail').required=authMode==='signup';
 $('#authPassword').autocomplete=authMode==='signup'?'new-password':'current-password';
 $('#authHint').textContent=authMode==='signup'?'Kullanıcı adını, e-posta adresini ve güvenli bir şifre belirle.':'Kullanıcı adın veya e-posta adresinle giriş yap.';
 $('#rememberedAccounts').hidden=authMode==='signup';
 renderRememberedAccounts();
}
function renderRememberedAccounts(){
 const root=$('#rememberedAccounts');const accounts=getRememberedAccounts();
 if(!accounts.length){root.style.display='none';root.innerHTML='';return;}
 root.style.display='block';
 root.innerHTML='<b>Bu cihazda kullanılan hesaplar</b>'+accounts.map(a=>'<button type="button" data-account-email="'+escapeHtml(a.email)+'" data-account-username="'+escapeHtml(a.username)+'" style="display:flex;width:100%;justify-content:space-between;align-items:center;background:#242424;border:0;border-radius:8px;padding:10px;margin-top:7px;color:white;text-align:left"><span>@'+escapeHtml(a.username)+'<small style="display:block;color:#aaa">'+escapeHtml(a.email)+'</small></span><span>Giriş yap</span></button>').join('');
 root.querySelectorAll('[data-account-email]').forEach(b=>b.addEventListener('click',()=>{$('#authUsername').value=b.dataset.accountUsername;$('#authEmail').value=b.dataset.accountEmail;$('#authPassword').focus();}));
}
$('#loginMode').addEventListener('click',()=>setMode('login'));
$('#signupMode').addEventListener('click',()=>setMode('signup'));
$('#menuToggle').addEventListener('click',()=>{const collapsed=document.body.classList.toggle('sidebar-collapsed');$('#menuToggle').setAttribute('aria-expanded',String(!collapsed));});
async function renderAccount(session){
 const signed=!!session;$('#authForm').hidden=signed;$('#signedInPanel').hidden=!signed;
 if(signed){
  let {data:profile}=await supabase.from('profiles').select('username,display_name,is_founder,is_verified,is_developer').eq('id',session.user.id).maybeSingle();
  const label=profile?.display_name||session.user.email;
  $('#signedInText').innerHTML=escapeHtml(label)+' (@'+escapeHtml(profile?.username||'kullanıcı')+')'+(profile?.is_verified?' <span class="verified">'+icon('verified')+'</span>':'')+(profile?.is_developer?' <span class="developer-badge">'+icon('hammer')+'</span> Geliştirici':'');
  $('#accountBtn').textContent=label.length>12?label.slice(0,11)+'…':label;$('#mobileCreate').hidden=false;
  $('#accountBtn').title='Hesabım';$('#openAdminPanel').hidden=!profile?.is_founder;$('#openDeveloperPanel').hidden=!(profile?.is_founder||profile?.is_developer);
  startPresence();startFamilyMonitor();
 }else{stopPresence();if(familyMonitorTimer)clearInterval(familyMonitorTimer);familyMonitorTimer=null;$('#familyWatchBanner').hidden=true;$('#familyPlayerNotice').hidden=true;$('#accountBtn').textContent='Giriş yap';$('#mobileCreate').hidden=true;$('#accountBtn').title='FLAME hesabına giriş yap';$('#openAdminPanel').hidden=true;$('#openDeveloperPanel').hidden=true;}
}
$('#accountBtn').addEventListener('click',async()=>{const {data:{session}}=await supabase.auth.getSession();await renderAccount(session);if(!session)setMode('login');openModal('accountModal')});
$('#authSend').addEventListener('click',async()=>{
 const identity=$('#authUsername').value.trim(),password=$('#authPassword').value;
 const button=$('#authSend'),status=$('#authStatus');
 if(authMode==='signup'){
  const username=identity.toLowerCase(),email=$('#authEmail').value.trim().toLowerCase(),displayName=$('#authDisplayName').value.trim();
  if(!/^[a-z0-9_]{3,24}$/.test(username)){status.textContent='Kullanıcı adı 3–24 karakter olmalı; yalnızca İngilizce harf, rakam ve alt çizgi kullan.';return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status.textContent='Geçerli bir e-posta adresi yaz.';return;}
  if(displayName.length<2||displayName.length>40){status.textContent='Görünen ad 2–40 karakter olmalı.';return;}
  if(password.length<8){status.textContent='Şifre en az 8 karakter olmalı.';return;}
  button.disabled=true;status.textContent='Hesap oluşturuluyor…';
  try{
   const {data,error}=await supabase.auth.signUp({email,password,options:{data:{username,display_name:displayName}}});
   if(error)throw error;
   if(data.session){
    rememberAccount({username,email});await renderAccount(data.session);status.textContent='FLAME hesabın oluşturuldu.';setTimeout(()=>closeModal('accountModal'),900);
   }else{
    status.textContent='Kayıt isteğin alındı. E-posta adresine gelen doğrulama bağlantısını aç; ardından kullanıcı adınla giriş yapabilirsin.';
   }
  }catch(error){status.textContent='Hesap oluşturulamadı: '+(error.message||'Beklenmeyen hata');}
  finally{button.disabled=false;}
  return;
 }
 if(!identity){status.textContent='Kullanıcı adını veya e-posta adresini yaz.';return;}
 if(password.length<8){status.textContent='Şifre en az 8 karakter olmalı.';return;}
 button.disabled=true;status.textContent='Giriş yapılıyor…';
 try{
  let result;
  if(identity.includes('@')){
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity))throw new Error('E-posta adresi geçerli değil.');
   result=await supabase.auth.signInWithPassword({email:identity.toLowerCase(),password});
  }else{
   const response=await fetch('https://ymvengayvadnsfuzcmuc.supabase.co/functions/v1/username-login',{method:'POST',headers:{'Content-Type':'application/json','apikey':'sb_publishable_CaQu_oWtVHtfODin6XlJeg_j7nxjhNL'},body:JSON.stringify({username:identity,password})});
   const payload=await response.json();if(!response.ok)throw new Error(payload.error||'Kullanıcı adı veya şifre hatalı.');
   result=await supabase.auth.setSession({access_token:payload.access_token,refresh_token:payload.refresh_token});
  }
  if(result.error)throw result.error;
  const session=result.data.session;
  const {data:profile}=await supabase.from('profiles').select('username').eq('id',session.user.id).maybeSingle();
  rememberAccount({username:profile?.username||identity,email:session.user.email||''});await renderAccount(session);
  status.textContent='Giriş başarılı.';setTimeout(()=>closeModal('accountModal'),650);
 }catch(error){status.textContent='Giriş yapılamadı: '+(error.message||'Beklenmeyen hata');}
 finally{button.disabled=false;}
});
$('#authSignOut').addEventListener('click',async()=>{const {error}=await supabase.auth.signOut();if(error){$('#signedInText').textContent='Çıkış yapılamadı: '+error.message;return;}await renderAccount(null);setMode('login');$('#authUsername').value='';$('#authPassword').value='';closeModal('accountModal')});
supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>renderAccount(session))});
(async()=>{const {data:{session}}=await supabase.auth.getSession();await renderAccount(session)})();


$('#openAdStudio').addEventListener('click',async()=>{
 const {data:{user}}=await supabase.auth.getUser();
 if(!user){setMode('login');openModal('accountModal');return;}
 const {data:profile}=await supabase.from('profiles').select('age_band,adult_verified_at').eq('id',user.id).maybeSingle();
 $('#adCampaignStatus').textContent='';
 const allowed=profile?.age_band==='18_plus'&&Boolean(profile?.adult_verified_at);
 $('#submitAdCampaign').disabled=!allowed;
 if(!allowed)$('#adCampaignStatus').textContent='Reklam başvurusu yalnızca 18+ olduğu doğrulanmış hesaplara açıktır.';
 openModal('adStudioModal');
});
$('#submitAdCampaign').addEventListener('click',async()=>{
 const title=$('#adCampaignTitle').value.trim(),file=$('#adCampaignFile').files[0],rawUrl=$('#adCampaignUrl').value.trim();
 const status=$('#adCampaignStatus'),button=$('#submitAdCampaign');
 if(title.length<3){status.textContent='Reklam başlığı en az 3 karakter olmalı.';return;}
 if(!file){status.textContent='Reklam görseli veya videosu seç.';return;}
 const isVideo=file.type.startsWith('video/'),isImage=file.type.startsWith('image/');
 if(!isVideo&&!isImage){status.textContent='Desteklenmeyen dosya biçimi.';return;}
 if((isVideo&&(!['video/mp4','video/webm','video/quicktime'].includes(file.type)||file.size>50*1024*1024))||(isImage&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024))){status.textContent='Dosya biçimi veya boyutu uygun değil.';return;}
 let destination;
 try{destination=new URL(rawUrl);if(destination.protocol!=='https:')throw new Error();}catch{status.textContent='Yönlendirme bağlantısı https:// ile başlamalı.';return;}
 const {data:{user},error:userError}=await supabase.auth.getUser();
 if(userError||!user){status.textContent='Oturum açman gerekiyor.';return;}
 const {data:profile}=await supabase.from('profiles').select('age_band,adult_verified_at').eq('id',user.id).maybeSingle();
 if(profile?.age_band!=='18_plus'||!profile?.adult_verified_at){status.textContent='Reklam başvurusu yalnızca 18+ doğrulanmış hesaplara açıktır.';return;}
 button.disabled=true;status.textContent='Reklam dosyası yükleniyor…';
 const ext=(file.name.split('.').pop()|| (isVideo?'mp4':'jpg')).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
 const path=user.id+'/ads/'+crypto.randomUUID()+'.'+ext;
 try{
  const {error:uploadError}=await supabase.storage.from('flame-media').upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false});
  if(uploadError)throw uploadError;
  const mediaUrl=supabase.storage.from('flame-media').getPublicUrl(path).data.publicUrl;
  const {error:insertError}=await supabase.from('platform_ads').insert({owner_id:user.id,title,media_url:mediaUrl,destination_url:destination.href,status:'pending',media_type:isVideo?'video':'image',duration_seconds:isVideo?15:Number($('#adCampaignDuration').value)});
  if(insertError){await supabase.storage.from('flame-media').remove([path]);throw insertError;}
  status.textContent='Başvurun alındı. Reklamın yönetim incelemesinden sonra yayınlanabilir.';
  $('#adCampaignTitle').value='';$('#adCampaignFile').value='';$('#adCampaignUrl').value='';
 }catch(e){status.textContent='Reklam başvurusu gönderilemedi: '+(e.message||'Bilinmeyen hata');}
 finally{button.disabled=false;}
});
async function loadAdReviewQueue(){
 const box=$('#adReviewQueue');if(!box)return;
 const {data,error}=await supabase.from('platform_ads').select('id,title,media_url,destination_url,media_type,owner_id,created_at').eq('status','pending').order('created_at',{ascending:true}).limit(50);
 if(error){box.textContent='Reklam başvuruları yüklenemedi: '+error.message;return;}
 if(!data?.length){box.textContent='Bekleyen reklam başvurusu yok.';return;}
 box.innerHTML=data.map(ad=>'<article class="ad-review-item"><div><b>'+escapeHtml(ad.title)+'</b><small>'+escapeHtml(ad.media_type)+' · '+new Date(ad.created_at).toLocaleString('tr-TR')+'</small><a href="'+escapeHtml(ad.media_url)+'" target="_blank" rel="noopener">Medyayı incele</a><a href="'+escapeHtml(ad.destination_url)+'" target="_blank" rel="noopener">Hedef bağlantı</a></div><div class="ad-review-actions"><button class="action" data-ad-review="'+ad.id+'" data-status="approved">Onayla</button><button class="action secondary" data-ad-review="'+ad.id+'" data-status="rejected">Reddet</button></div></article>').join('');
 box.querySelectorAll('[data-ad-review]').forEach(button=>button.addEventListener('click',async()=>{
  const id=button.dataset.adReview,status=button.dataset.status;
  box.querySelectorAll('button').forEach(b=>b.disabled=true);
  const {error:updateError}=await supabase.from('platform_ads').update({status}).eq('id',id);
  if(updateError){box.textContent='Reklam durumu güncellenemedi: '+updateError.message;return;}
  await supabase.from('flame_admin_audit_log').insert({actor_id:(await supabase.auth.getUser()).data.user.id,action:'ad_'+status,details:{ad_id:id}});
  await loadAdReviewQueue();
 }));
}

let adminProfiles=[];
$('#openAdminPanel').addEventListener('click',async()=>{closeModal('accountModal');openModal('adminModal');await loadAdminPanel();});

let activeConversation=null,activeGroup=null,messagingRealtimeChannel=null;
function stopMessagingRealtime(){if(messagingRealtimeChannel){supabase.removeChannel(messagingRealtimeChannel);messagingRealtimeChannel=null;}}
async function startMessagingRealtime(){
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 stopMessagingRealtime();
 messagingRealtimeChannel=supabase.channel('flame-messages-'+user.id)
  .on('postgres_changes',{event:'*',schema:'public',table:'messages'},payload=>{
   const row=payload.new||payload.old;
   if(!row)return;
   const relevant=activeConversation&&(row.sender_id===activeConversation.id||row.recipient_id===activeConversation.id);
   if(relevant)loadConversation().catch(e=>$('#messageStatus').textContent=e.message);
   renderDmInbox().catch(()=>{});
  })
  .on('postgres_changes',{event:'*',schema:'public',table:'chat_group_messages'},payload=>{
   const row=payload.new||payload.old;
   if(activeGroup&&row?.group_id===activeGroup.id)loadGroupMessages().catch(e=>$('#messageStatus').textContent=e.message);
  })
  .subscribe();
}
function dmAvatar(name){return '<div class="dm-avatar">'+escapeHtml((name||'F').trim().charAt(0).toUpperCase()||'F')+'</div>';}
function dmMediaMarkup(m){
 if(!m.media_url)return '';
 if(m.attachment_type==='video')return '<video class="dm-media" controls playsinline preload="metadata" src="'+escapeHtml(m.media_url)+'"></video>';
 if(m.attachment_type==='image')return '<a href="'+escapeHtml(m.media_url)+'" target="_blank" rel="noopener"><img class="dm-media" src="'+escapeHtml(m.media_url)+'" alt="Gönderilen fotoğraf" loading="lazy"></a>';
 return '<a href="'+escapeHtml(m.media_url)+'" target="_blank" rel="noopener">Dosyayı aç</a>';
}
async function renderDmInbox(){
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 const {data:rows,error}=await supabase.from('messages').select('*').or('sender_id.eq.'+user.id+',recipient_id.eq.'+user.id).order('created_at',{ascending:false}).limit(300);
 if(error)throw error;
 const latest=new Map();
 (rows||[]).forEach(m=>{const other=m.sender_id===user.id?m.recipient_id:m.sender_id;if(other&&!latest.has(other))latest.set(other,m);});
 const ids=[...latest.keys()];
 const {data:profiles}=ids.length?await supabase.from('profiles').select('id,username,display_name').in('id',ids):{data:[]};
 const byId=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
 const filter=$('#dmSearch').value.trim().toLowerCase();
 const direct=[...latest.entries()].map(([id,m])=>({id,profile:byId[id],message:m,kind:'direct'})).filter(x=>x.profile&&(x.profile.username||'').toLowerCase().includes(filter)||(x.profile?.display_name||'').toLowerCase().includes(filter));
 let groups=[];
 try{groups=await listMyGroups();}catch{}
 const groupHtml=groups.filter(x=>(x.title||'').toLowerCase().includes(filter)).map(x=>'<button class="dm-conversation '+(activeGroup?.id===x.id?'active':'')+'" data-dm-group="'+x.id+'">'+dmAvatar(x.title)+'<span class="dm-conversation-copy"><b>'+escapeHtml(x.title||'Grup')+'</b><small>Grup sohbeti</small></span></button>').join('');
 const directHtml=direct.map(x=>'<button class="dm-conversation '+(activeConversation?.id===x.id&&!activeGroup?'active':'')+'" data-dm-user="'+x.id+'">'+dmAvatar(x.profile.display_name||x.profile.username)+'<span class="dm-conversation-copy"><b>'+escapeHtml(x.profile.display_name||x.profile.username||'FLAME kullanıcısı')+'</b><small>'+(x.message.sender_id===user.id?'Sen: ':'')+escapeHtml(x.message.content|| (x.message.attachment_type==='image'?'Fotoğraf':x.message.attachment_type==='video'?'Video':'Mesaj'))+'</small></span><time>'+new Date(x.message.created_at).toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit'})+'</time></button>').join('');
 $('#dmConversationList').innerHTML=(directHtml||'')+(groupHtml||'')||'<div class="dm-empty">Henüz sohbet yok. Kullanıcı adıyla yeni sohbet başlat.</div>';
 $$('#dmConversationList [data-dm-user]').forEach(btn=>btn.addEventListener('click',async()=>{
  const id=btn.dataset.dmUser;const p=byId[id];if(p)await openDmConversation(p);
 }));
 $('#dmConversationList [data-dm-group]').forEach(btn=>btn.addEventListener('click',async()=>{
  const group=groups.find(x=>x.id===btn.dataset.dmGroup);if(group)await openGroupConversation(group);
 }));
}
async function openGroupConversation(group){
 activeGroup=group;activeConversation=null;
 $('#dmChatHeader').innerHTML=dmAvatar(group.title)+'<div><b>'+escapeHtml(group.title||'Grup')+'</b><small>FLAME grup sohbeti</small></div>';
 $('#messageText').disabled=false;$('#sendMessage').disabled=false;$('#messageText').placeholder='Gruba mesaj yaz...';
 $('#messageStreak').hidden=true;
 await loadGroupMessages();await renderDmInbox();
}
async function openDmConversation(profile){
 activeConversation=profile;activeGroup=null;
 $('#dmChatHeader').innerHTML=dmAvatar(profile.display_name||profile.username)+'<div><b>'+escapeHtml(profile.display_name||profile.username||'FLAME kullanıcısı')+'</b><small>@'+escapeHtml(profile.username||'')+'</small></div>';
 $('#messageText').disabled=false;$('#sendMessage').disabled=false;$('#messageText').placeholder='Mesaj yaz...';
 await loadConversation();await renderDmInbox();
}
async function loadConversation(){
 if(!activeConversation)return;
 const rows=await listDirectMessages(activeConversation.id);
 const ids=[...new Set(rows.flatMap(m=>[m.sender_id,m.recipient_id]))];
 const {data:profiles}=await supabase.from('profiles').select('id,username,display_name').in('id',ids);
 const byId=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
 const {data:{user}}=await supabase.auth.getUser();
 $('#messageList').innerHTML=rows.map(m=>'<div class="dm-message '+(m.sender_id===user.id?'mine':'')+'"><div class="dm-bubble">'+(m.content?'<p>'+escapeHtml(m.content)+'</p>':'')+dmMediaMarkup(m)+'</div><small>'+new Date(m.created_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})+'</small></div>').join('')||'<div class="dm-empty-chat">Bu konuşma henüz başlamadı. İlk mesajı gönder.</div>';
 $('#messageList').scrollTop=$('#messageList').scrollHeight;
 const streaks=await getMyStreaks().catch(()=>[]);
 const pair=streaks.find(s=>[s.user_low,s.user_high].includes(user.id)&&[s.user_low,s.user_high].includes(activeConversation.id));
 $('#messageStreak').hidden=!pair||!pair.unlocked_at;
 if(pair?.unlocked_at)$('#messageStreak').textContent='Mesaj serisi açıldı · Seviye '+pair.current_level+' · '+pair.consecutive_days+' gün';
}
async function loadGroupMessages(){
 if(!activeGroup)return;
 const rows=await listGroupMessages(activeGroup.id);
 const ids=[...new Set(rows.map(m=>m.sender_id))];
 const {data:profiles}=ids.length?await supabase.from('profiles').select('id,username,display_name').in('id',ids):{data:[]};
 const byId=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
 const {data:{user}}=await supabase.auth.getUser();
 $('#messageList').innerHTML=rows.map(m=>'<div class="dm-message '+(m.sender_id===user.id?'mine':'')+'"><div class="dm-sender">'+escapeHtml(byId[m.sender_id]?.display_name||byId[m.sender_id]?.username||'FLAME kullanıcısı')+'</div><div class="dm-bubble">'+(m.content?'<p>'+escapeHtml(m.content)+'</p>':'')+dmMediaMarkup(m)+'</div><small>'+new Date(m.created_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})+'</small></div>').join('')||'<div class="dm-empty-chat">Grup sohbeti hazır. İlk mesajı gönder.</div>';
 $('#messageList').scrollTop=$('#messageList').scrollHeight;
}
$('#openMessages').addEventListener('click',async()=>{openModal('messagesModal');try{await renderDmInbox();await loadGroupList();await startMessagingRealtime();}catch(e){$('#messageStatus').textContent=e.message;}});
$('#messagesModal').addEventListener('click',e=>{if(e.target===$('#messagesModal'))stopMessagingRealtime();});
$('[data-close="messagesModal"]').forEach(b=>b.addEventListener('click',stopMessagingRealtime));
$('#newDmButton').addEventListener('click',()=>$('#messageUsername').focus());
$('#dmSearch').addEventListener('input',()=>renderDmInbox().catch(e=>$('#messageStatus').textContent=e.message));
$('#openConversation').addEventListener('click',async()=>{
 const username=$('#messageUsername').value.trim().replace(/^@/,'').toLowerCase();if(!username)return;
 const {data:profile,error}=await supabase.from('profiles').select('id,username,display_name').eq('username',username).maybeSingle();
 if(error||!profile){$('#messageStatus').textContent='Bu kullanıcı bulunamadı.';return;}
 $('#messageUsername').value='';await openDmConversation(profile);
});
async function sendDmAttachment(){
 const file=$('#messageAttachment').files[0];if(!file)return null;
 if(file.size>50*1024*1024)throw new Error('Dosya en fazla 50 MB olabilir.');
 const allowed=['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'];
 if(!allowed.includes(file.type))throw new Error('Bu fotoğraf veya video biçimi desteklenmiyor.');
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error('Oturum gerekli.');
 const ext=(file.name.split('.').pop()||'bin').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
 const path=user.id+'/messages/'+crypto.randomUUID()+'.'+ext;
 const {error}=await supabase.storage.from('flame-media').upload(path,file,{contentType:file.type,upsert:false});
 if(error)throw error;
 return {media_url:supabase.storage.from('flame-media').getPublicUrl(path).data.publicUrl,attachment_type:file.type.startsWith('image/')?'image':'video'};
}
$('#sendMessage').addEventListener('click',async()=>{
 if(!activeConversation&&!activeGroup){$('#messageStatus').textContent='Önce bir sohbet seç veya kullanıcı adıyla başlat.';return;}
 const content=$('#messageText').value.trim(),file=$('#messageAttachment').files[0];if(!content&&!file)return;
 $('#sendMessage').disabled=true;$('#messageStatus').textContent='Gönderiliyor…';
 try{
  const media=file?await sendDmAttachment():null;
  if(activeGroup)await sendGroupMessage(activeGroup.id,content,media||{});
  else await sendDirectMessage(activeConversation.id,content,media||{});
  $('#messageText').value='';$('#messageAttachment').value='';$('#messageStatus').textContent='';
  if(activeGroup)await loadGroupMessages();else await loadConversation();
  await renderDmInbox();
 }catch(e){$('#messageStatus').textContent=e.message||'Mesaj gönderilemedi.';}
 finally{$('#sendMessage').disabled=false;}
});
$('#messageText').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#sendMessage').click();}});
$('#createGroup').addEventListener('click',async()=>{
 const title=$('#groupTitle').value.trim(),names=[...new Set($('#groupMembers').value.split(/[\s,;]+/).map(x=>x.trim().replace(/^@/,'').toLowerCase()).filter(Boolean))];
 if(!title||!names.length){$('#messageStatus').textContent='Grup adı ve en az bir @kullanıcıadı gerekli.';return;}
 if(names.some(name=>!/^[a-z0-9_.-]{2,32}$/.test(name))){$('#messageStatus').textContent='Kullanıcı adlarını @ işaretiyle veya işaretsiz yaz. Birden fazla kişiyi virgül ya da alt alta ayır.';return;}
 const button=$('#createGroup');button.disabled=true;$('#messageStatus').textContent='Kullanıcılar kontrol ediliyor…';
 try{
  const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error('Önce FLAME hesabına giriş yap.');
  const profiles=[];
  for(const username of names){
   const {data:profile,error}=await supabase.from('profiles').select('id,username,display_name').ilike('username',username).maybeSingle();
   if(error)throw error;
   if(!profile)throw new Error('@'+username+' adlı kullanıcı bulunamadı. Kullanıcı adını kontrol et.');
   if(profile.id!==user.id)profiles.push(profile);
  }
  const memberIds=[...new Set(profiles.map(p=>p.id))];
  if(!memberIds.length)throw new Error('Gruba kendin dışında en az bir kullanıcı eklemelisin.');
  const group=await createGroupChat(title,memberIds);$('#groupTitle').value='';$('#groupMembers').value='';activeGroup=group;activeConversation=null;
  $('#dmChatHeader').innerHTML=dmAvatar(title)+'<div><b>'+escapeHtml(title)+'</b><small>'+memberIds.length+' üye · FLAME grup sohbeti</small></div>';
  $('#messageText').disabled=false;$('#sendMessage').disabled=false;$('#messageText').placeholder='Gruba mesaj yaz...';
  await renderDmInbox();await loadGroupList();await loadGroupMessages();$('#messageStatus').textContent='Grup oluşturuldu.';
 }catch(e){$('#messageStatus').textContent=e.message||'Grup oluşturulamadı.';}
 finally{button.disabled=false;}
});
async function loadGroupList(){
 try{
  const groups=await listMyGroups();
  $('#groupList').innerHTML=groups.length?groups.map(g=>'<button type="button" class="group-list-item" data-group-list="'+g.id+'">'+escapeHtml(g.title||'Grup')+'</button>').join(''):'<span class="muted">Henüz grup yok.</span>';
  $('#groupList [data-group-list]').forEach(btn=>btn.addEventListener('click',async()=>{
   const group=groups.find(g=>g.id===btn.dataset.groupList);
   if(group)await openGroupConversation(group);
  }));
 }catch(e){$('#groupList').textContent=e.message||'Gruplar yüklenemedi.';}
}
async function loadNotificationsPanel(){
 const [items,prefs]=await Promise.all([listNotifications(),getNotificationPreferences()]);
 $('#notificationList').innerHTML=items.map(n=>'<div class="notification-row"><b>'+escapeHtml(n.title)+'</b><p>'+escapeHtml(n.body||'')+'</p><small>'+new Date(n.created_at).toLocaleString('tr-TR')+'</small></div>').join('')||'Henüz bildirimin yok.';
 const options=[['muted_all','Tüm bildirimleri sustur'],['video_notifications','Yeni videolar'],['new_subscribers','Yeni aboneler'],['comments','Yorumlar'],['comment_replies','Yorum yanıtları'],['comment_likes','Yorum beğenileri'],['video_likes','Video beğenileri'],['live_notifications','Canlı yayınlar'],['message_notifications','Mesajlar'],['email_notifications','E-posta bildirimleri'],['email_message_preview','E-postada mesaj önizlemesi']];
 $('#notificationPrefs').innerHTML=options.map(([key,label])=>'<label class="preference-row"><input type="checkbox" data-pref="'+key+'" '+(prefs[key]?'checked':'')+'><span>'+label+'</span></label>').join('');
}
$('#openNotifications').addEventListener('click',async()=>{openModal('notificationsModal');try{await loadNotificationsPanel();}catch(e){$('#notificationStatus').textContent=e.message;}});
$('#saveNotificationPrefs').addEventListener('click',async()=>{
 const changes={};$$('[data-pref]').forEach(x=>changes[x.dataset.pref]=x.checked);
 $('#saveNotificationPrefs').disabled=true;
 try{await saveNotificationPreferences(changes);$('#notificationStatus').textContent='Bildirim tercihleri kaydedildi.';}
 catch(e){$('#notificationStatus').textContent=e.message;}
 finally{$('#saveNotificationPrefs').disabled=false;}
});

async function loadFamilyPanel(){
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 const [links,invites]=await Promise.all([listFamilyLinks(),listFamilyInvites()]);
 const ids=[...new Set(links.flatMap(x=>[x.adult_id,x.child_id]).concat(invites.map(x=>x.child_id)))];
 const {data:profiles}=ids.length?await supabase.from('profiles').select('id,username,display_name').in('id',ids):{data:[]};
 const byId=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
 $('#familyLinks').innerHTML=links.map(x=>'<div class="family-link-row">'+escapeHtml(byId[x.adult_id]?.display_name||byId[x.adult_id]?.username||'Aile üyesi')+' ↔ '+escapeHtml(byId[x.child_id]?.display_name||byId[x.child_id]?.username||'Hesap')+' · '+x.status+'</div>').join('')||'Henüz aile bağlantısı yok.';
 $('#familyInvites').innerHTML=invites.map(x=>'<div class="family-invite-row"><b>'+escapeHtml(byId[x.child_id]?.display_name||byId[x.child_id]?.username||'Çocuk hesabı')+'</b><input data-family-code="'+x.child_id+'" maxlength="6" placeholder="6 haneli kod"><button class="action" data-family-verify="'+x.child_id+'">Doğrula</button></div>').join('')||'Bekleyen aile daveti yok.';
 const children=links.filter(x=>x.adult_id===user.id&&x.status==='active').map(x=>x.child_id);
 $('#familyTarget').innerHTML='<option value="">Bağlı çocuk hesabını seç</option>'+children.map(id=>'<option value="'+id+'">'+escapeHtml(byId[id]?.display_name||byId[id]?.username||'Hesap')+'</option>').join('');
 if(children.length){
  const {data:requests}=await supabase.from('family_time_requests').select('*').in('child_id',children).eq('status','pending').order('created_at',{ascending:false});
  $('#familyRequests').innerHTML=(requests||[]).map(x=>'<div class="family-invite-row"><span>'+escapeHtml(byId[x.child_id]?.display_name||'Aile üyesi')+' · '+x.requested_minutes+' dakika istiyor</span><button class="action" data-time-approve="'+x.id+'" data-child="'+x.child_id+'" data-minutes="'+x.requested_minutes+'">Onayla</button></div>').join('')||'Bekleyen ek süre isteği yok.';
 }else $('#familyRequests').textContent='Bekleyen ek süre isteği yok.';
 $('#familyInvites').querySelectorAll('[data-family-verify]').forEach(b=>b.addEventListener('click',async()=>{
  const child=b.dataset.familyVerify,code=$('[data-family-code="'+child+'"]').value.trim();
  try{await verifyFamilyInvite(child,code);$('#familyInviteStatus').textContent='Aile bağlantısı doğrulandı.';await loadFamilyPanel();await refreshFamilyStatus();}
  catch(e){$('#familyInviteStatus').textContent=e.message;}
 }));
 $('#familyRequests').querySelectorAll('[data-time-approve]').forEach(b=>b.addEventListener('click',async()=>{
  try{await decideTimeRequest(b.dataset.timeApprove,b.dataset.child,Number(b.dataset.minutes),true);$('#familyControlStatus').textContent='Ek süre onaylandı.';await loadFamilyPanel();}
  catch(e){$('#familyControlStatus').textContent=e.message;}
 }));
}
$('#openFamily').addEventListener('click',async()=>{openModal('familyModal');try{await loadFamilyPanel();}catch(e){$('#familyControlStatus').textContent=e.message;}});
$('#sendFamilyInvite').addEventListener('click',async()=>{
 const email=$('#familyEmail').value.trim();
 try{const result=await inviteFamilyMember(email);$('#familyInviteStatus').textContent=result.message||'Doğrulama kodu gönderildi.';$('#familyEmail').value='';}
 catch(e){$('#familyInviteStatus').textContent=e.message||'Davet gönderilemedi.';}
});
$('#saveFamilyControls').addEventListener('click',async()=>{
 const childId=$('#familyTarget').value;if(!childId){$('#familyControlStatus').textContent='Önce çocuk hesabını seç.';return;}
 const minutes=Number($('#familyDailyLimit').value);
 const changes={daily_limit_minutes:Number.isFinite(minutes)&&minutes>0?minutes:null,disable_messages:$('#familyDisableMessages').checked,disable_uploads:$('#familyDisableUploads').checked,disable_comments:$('#familyDisableComments').checked,disable_likes:$('#familyDisableLikes').checked};
 try{await updateFamilyControls(childId,changes);$('#familyControlStatus').textContent='Aile kontrolleri kaydedildi.';}
 catch(e){$('#familyControlStatus').textContent=e.message;}
});
async function refreshFamilyStatus(){
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 const links=await listFamilyLinks().catch(()=>[]);
 familyWatchActive=links.some(x=>x.child_id===user.id&&x.status==='active');
 $('#familyWatchBanner').hidden=!familyWatchActive;$('#familyPlayerNotice').hidden=!familyWatchActive;
 const control=await getMyFamilyControl().catch(()=>null);
 if(control?.daily_limit_minutes){
  const today=new Date().toISOString().slice(0,10);
  const {data:usage}=await supabase.from('family_usage_daily').select('active_seconds').eq('child_id',user.id).eq('usage_date',today).maybeSingle();
  if((usage?.active_seconds||0)>=control.daily_limit_minutes*60){
   $('#player').pause();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
   $('#familyTimeTitle').textContent='Zaman doldu ('+(document.querySelector('#signedInText')?.textContent||'')+')';
   $('#familyTimeText').textContent='Hadi ailenle vakit geçir.';openModal('familyTimeModal');
  }else if($('#familyTimeModal').classList.contains('show'))closeModal('familyTimeModal');
 }
}
function startFamilyMonitor(){
 if(familyMonitorTimer)clearInterval(familyMonitorTimer);
 refreshFamilyStatus().catch(()=>{});
 familyMonitorTimer=setInterval(async()=>{
  if(document.visibilityState!=='visible')return;
  try{const control=await getMyFamilyControl();if(control?.daily_limit_minutes)await recordActiveSeconds(60);await refreshFamilyStatus();}
  catch{}
 },60000);
}
$('#requestMoreTime').addEventListener('click',async()=>{
 try{await requestExtraTime(30);$('#familyTimeStatus').textContent='30 dakikalık süre isteğin ailene e-posta bildirimiyle iletildi.';}
 catch(e){$('#familyTimeStatus').textContent=e.message;}
});
$('#closeFlameSite').addEventListener('click',()=>{window.location.href='about:blank';});
$('#dismissBreak').addEventListener('click',()=>{closeModal('breakReminder');activeWatchSeconds=0;localStorage.setItem(WATCH_KEY,'0');});
$('#addVideoToPlaylist').addEventListener('click',async()=>{
 const playlistId=$('#playlistAddSelect').value;
 if(!selectedVideo?.id){$('#commentStatus').textContent='Önce bir video aç.';return;}
 if(!playlistId){$('#commentStatus').textContent='Önce bir oynatma listesi seç.';return;}
 const button=$('#addVideoToPlaylist');button.disabled=true;
 try{
  const {error}=await supabase.from('playlist_items').upsert({playlist_id:playlistId,video_id:selectedVideo.id,sort_order:Date.now()},{onConflict:'playlist_id,video_id'});
  if(error)throw error;$('#commentStatus').textContent='Video oynatma listene eklendi.';
 }catch(e){$('#commentStatus').textContent='Listeye eklenemedi: '+e.message;}
 finally{button.disabled=false;}
});
$('#playerFullscreen').addEventListener('click',async()=>{
 const target=$('#playerModal .dialog');
 try{if(!document.fullscreenElement)await target.requestFullscreen();else await document.exitFullscreen();}
 catch{$('#commentStatus').textContent='Tam ekran bu tarayıcıda kullanılamıyor.';}
});

async function loadStoriesFeed(){
 const root=$('#storiesFeed');if(!root)return;
 try{
  const stories=await listActiveStories();
  const owners=[...new Set(stories.map(s=>s.owner_id))];
  const {data:profiles}=owners.length?await supabase.from('profiles').select('id,username,display_name,avatar_url').in('id',owners):{data:[]};
  const byId=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
  root.innerHTML=stories.map(s=>'<button class="story-item" data-story-id="'+s.id+'"><span class="story-ring">'+(byId[s.owner_id]?.avatar_url?'<img src="'+escapeHtml(byId[s.owner_id].avatar_url)+'" alt="">':'<span>F</span>')+'</span><small>'+escapeHtml(byId[s.owner_id]?.username||'FLAME')+'</small></button>').join('');
  root.querySelectorAll('[data-story-id]').forEach(b=>b.addEventListener('click',()=>{
   const story=stories.find(s=>s.id===b.dataset.storyId);if(!story)return;
   $('#storyViewerName').textContent=byId[story.owner_id]?.display_name||byId[story.owner_id]?.username||'FLAME';
   $('#storyViewerCaption').textContent=story.caption||'';
   $('#storyViewerContent').innerHTML=story.media_type==='video'?'<video controls autoplay playsinline class="story-media" src="'+escapeHtml(story.media_url)+'"></video>':'<img class="story-media" src="'+escapeHtml(story.media_url)+'" alt="FLAME hikâyesi">';
   openModal('storyViewerModal');
  }));
 }catch(e){root.textContent='Hikâyeler yüklenemedi.';}
}
$('#openCommunity').addEventListener('click',()=>openModal('communityModal'));
$('#publishPost').addEventListener('click',async()=>{
 const {data:{user}}=await supabase.auth.getUser();if(!user){$('#communityStatus').textContent='Paylaşım için giriş yap.';return;}
 const {data:channel}=await supabase.from('channels').select('id').eq('owner_id',user.id).limit(1).maybeSingle();
 if(!channel){$('#communityStatus').textContent='Kanal bulunamadı.';return;}
 try{await publishChannelPost({channelId:channel.id,content:$('#postContent').value,visibility:$('#postVisibility').value});$('#postContent').value='';$('#communityStatus').textContent='Topluluk paylaşımı yayınlandı.';recordRecapEvent('post').catch(()=>{});}
 catch(e){$('#communityStatus').textContent=e.message;}
});
$('#publishStory').addEventListener('click',async()=>{
 try{await publishStory($('#storyFile').files[0],$('#storyCaption').value);$('#communityStatus').textContent='Hikâye paylaşıldı.';$('#storyFile').value='';$('#storyCaption').value='';}
 catch(e){$('#communityStatus').textContent=e.message;}
});
$('#openLiveStudio').addEventListener('click',()=>openModal('liveStudioModal'));
let liveStream=null;
$('#startCameraPreview').addEventListener('click',async()=>{
 try{if(liveStream)liveStream.getTracks().forEach(t=>t.stop());liveStream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});$('#livePreview').srcObject=liveStream;$('#liveStatus').textContent='Kamera önizlemesi açık.';}
 catch(e){$('#liveStatus').textContent='Kamera açılamadı: '+e.message;}
});
$('#startScreenPreview').addEventListener('click',async()=>{
 try{if(liveStream)liveStream.getTracks().forEach(t=>t.stop());liveStream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});$('#livePreview').srcObject=liveStream;$('#liveStatus').textContent='Ekran paylaşımı önizlemesi açık.';}
 catch(e){$('#liveStatus').textContent='Ekran paylaşımı başlatılamadı: '+e.message;}
});
$('#createPairCode').addEventListener('click',async()=>{
 try{const result=await createDevicePairCode(null,'FLAME yayın cihazı');$('#livePairCode').hidden=false;$('#livePairCode').textContent='Eşleştirme kodu: '+result.code+' · 5 dakika geçerli';}
 catch(e){$('#liveStatus').textContent=e.message;}
});

$('#openDeveloperPanel').addEventListener('click',async()=>{
 closeModal('accountModal');openModal('developerModal');
 $('#developerEditor').hidden=true;$('#developerAuth').hidden=false;$('#developerAuthStatus').textContent='';
 const {data,error}=await supabase.functions.invoke('developer-panel-auth',{body:{action:'status'}});
 if(error)$('#developerAuthStatus').textContent=error.message;
 else $('#developerAuthStatus').textContent=data?.setupRequired?'İlk giriş: yeni panel şifresi oluştur.':'Panel şifreni gir.';
});
$('#developerEnter').addEventListener('click',async()=>{
 const password=$('#developerPassword').value;
 if(password.length<8){$('#developerAuthStatus').textContent='Şifre en az 8 karakter olmalı.';return;}
 $('#developerEnter').disabled=true;$('#developerAuthStatus').textContent='Şifre doğrulanıyor…';
 try{
  const {data:status,error:statusError}=await supabase.functions.invoke('developer-panel-auth',{body:{action:'status'}});
  if(statusError)throw statusError;
  const action=status?.setupRequired?'set':'verify';
  const {data,error}=await supabase.functions.invoke('developer-panel-auth',{body:{action,password}});
  if(error)throw error;
  developerPanelPassword=password;
  $('#developerAuth').hidden=true;$('#developerEditor').hidden=false;
  $('#developerStatus').textContent=action==='set'?'Geliştirici paneli şifresi oluşturuldu.':'Geliştirici paneli açıldı.';
 }catch(e){$('#developerAuthStatus').textContent=e.message||'Şifre doğrulanamadı.';}
 finally{$('#developerEnter').disabled=false;}
});
async function developerGithub(action,extra={}){
 if(!developerPanelPassword)throw new Error('Geliştirici paneli kilitli.');
 const {data,error}=await supabase.functions.invoke('developer-github',{body:{action,password:developerPanelPassword,...extra}});
 if(error)throw error;
 return data;
}
$('#developerListFiles').addEventListener('click',async()=>{
 $('#developerStatus').textContent='GitHub dosyaları alınıyor…';
 try{const data=await developerGithub('list');$('#developerFiles').hidden=false;$('#developerFiles').textContent=(data.files||[]).join('\n');$('#developerStatus').textContent='Dosya listesi yüklendi.';}
 catch(e){$('#developerStatus').textContent=e.message;}
});
$('#developerLoadFile').addEventListener('click',async()=>{
 const path=$('#developerFilePath').value.trim();if(!path)return;
 $('#developerStatus').textContent='Dosya açılıyor…';
 try{const data=await developerGithub('read',{path});$('#developerFileContent').value=data.content;$('#developerStatus').textContent='Dosya yüklendi: '+path;}
 catch(e){$('#developerStatus').textContent=e.message;}
});
$('#developerSaveFile').addEventListener('click',async()=>{
 const path=$('#developerFilePath').value.trim();if(!path)return;
 $('#developerSaveFile').disabled=true;$('#developerStatus').textContent='GitHub güncellemesi hazırlanıyor…';
 try{const data=await developerGithub('write',{path,content:$('#developerFileContent').value,message:'FLAME developer panel: '+path});$('#developerStatus').textContent='Güncelleme yapıldı. Commit: '+(data.commit||'tamamlandı');}
 catch(e){$('#developerStatus').textContent=e.message;}
 finally{$('#developerSaveFile').disabled=false;}
});
$('#developerDeleteFile').addEventListener('click',async()=>{
 const path=$('#developerFilePath').value.trim();if(!path||!window.confirm(path+' dosyası GitHub deposundan silinsin mi?'))return;
 $('#developerDeleteFile').disabled=true;
 try{const data=await developerGithub('delete',{path,message:'FLAME developer panel: delete '+path});$('#developerStatus').textContent='Dosya silindi. Eski commit geçmişinde kalır. '+(data.commit||'');$('#developerFileContent').value='';}
 catch(e){$('#developerStatus').textContent=e.message;}
 finally{$('#developerDeleteFile').disabled=false;}
});
$('#developerLock').addEventListener('click',()=>{
 developerPanelPassword='';$('#developerPassword').value='';$('#developerEditor').hidden=true;$('#developerAuth').hidden=false;$('#developerAuthStatus').textContent='Panel kilitlendi.';
});

async function loadAdminPanel(){
 $('#adminStatus').textContent='';$('#adminUsers').textContent='Hesaplar yükleniyor…';
 const {data,error}=await supabase.from('profiles').select('id,username,display_name,is_founder,is_verified,is_developer').order('created_at',{ascending:true}).limit(500);
 if(error){$('#adminUsers').textContent='Hesaplar yüklenemedi: '+error.message;return;}
 const {data:presence}=await supabase.from('user_presence').select('user_id,last_seen_at');
 const seen=Object.fromEntries((presence||[]).map(x=>[x.user_id,x.last_seen_at]));
 adminProfiles=(data||[]).map(p=>({...p,last_seen_at:seen[p.id]||null}));renderAdminUsers();
 const now=Date.now(),active=adminProfiles.filter(p=>p.last_seen_at&&now-Date.parse(p.last_seen_at)<5*60*1000).length;
 $('#activeCount').textContent=active;$('#offlineCount').textContent=adminProfiles.length-active;$('#totalCount').textContent=adminProfiles.length; 
 const {data:logs,error:logError}=await supabase.from('flame_admin_audit_log').select('action,details,created_at').order('created_at',{ascending:false}).limit(8);
 $('#adminAudit').textContent=logError?'İşlem geçmişi yüklenemedi.':(logs||[]).map(x=>new Date(x.created_at).toLocaleString('tr')+' — '+x.action+' — '+JSON.stringify(x.details)).join('\n')||'Henüz işlem yok.';
 await loadAdReviewQueue();
}
function renderAdminUsers(){
 const q=$('#adminUserSearch').value.trim().toLocaleLowerCase('tr');
 const rows=adminProfiles.filter(p=>((p.username||'')+' '+(p.display_name||'')).toLocaleLowerCase('tr').includes(q));
 $('#adminUsers').innerHTML=rows.map(p=>'<label style="display:flex;gap:10px;align-items:center;padding:8px;border-bottom:1px solid #292929"><input type="checkbox" class="admin-user-check" value="'+p.id+'"><span><b>'+escapeHtml(p.display_name||p.username||'Kullanıcı')+'</b> <span class="muted">@'+escapeHtml(p.username||'')+'</span>'+(p.is_founder?' · Kurucu':'')+(p.is_verified?' <span class="verified">'+icon('verified')+'</span>':'')+(p.is_developer?' <span class="developer-badge">'+icon('hammer')+'</span>':'')+'</span></label>').join('')||'Eşleşen hesap bulunamadı.';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
$('#adminUserSearch').addEventListener('input',renderAdminUsers);
$('#assignRole').addEventListener('click',async()=>{
 const ids=[...$$('.admin-user-check:checked')].map(x=>x.value);
 if(!ids.length){$('#roleStatus').textContent='Önce hesap seç.';return;}
 let permission_rules;try{permission_rules=JSON.parse($('#rolePermissions').value||'{}');}catch{$('#roleStatus').textContent='Yetki JSON biçimi geçersiz.';return;}
 if(!permission_rules||Array.isArray(permission_rules)||typeof permission_rules!=='object'){$('#roleStatus').textContent='Yetkiler JSON nesnesi olmalı.';return;}
 const role_key=$('#adminRole').value;$('#assignRole').disabled=true;$('#roleStatus').textContent='Rol atanıyor…';
 try{
  for(const user_id of ids){
   const {data,error}=await supabase.functions.invoke('assign-platform-role',{body:{user_id,role_key,permission_rules}});
   if(error)throw error;
  }
  $('#roleStatus').textContent='Rol '+ids.length+' hesaba atandı.';await loadAdminPanel();
 }catch(e){$('#roleStatus').textContent=e.message||'Rol atanamadı.';}
 finally{$('#assignRole').disabled=false;}
});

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
 const ids=[...$$('.admin-user-check:checked')].map(x=>x.value);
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


function renderLibraryVideos(rows){
 const grid=$('#grid'),empty=$('#noVideos');
 const videos=rows||[];
 grid.innerHTML=videos.map(v=>'<article class="video-card" data-video-id="'+v.id+'" data-channel-id="'+(v.channel_id||'')+'" data-owner-id="'+v.owner_id+'" data-kind="'+v.content_type+'" data-src="'+escapeHtml(v.video_url||'')+'" data-title="'+escapeHtml(v.title)+'" data-description="'+escapeHtml(v.description||'')+'" data-poster="'+escapeHtml(v.thumbnail_url||'')+'" data-paid-promotion="'+(v.is_paid_promotion?'true':'false')+'"><div class="thumb">'+(v.thumbnail_url?'<img src="'+escapeHtml(v.thumbnail_url)+'" alt="">':'<div class="thumb-placeholder">FLAME</div>')+(v.content_type==='short'?'<span class="content-tag">SHORTS</span>':'')+(v.is_paid_promotion?'<span class="paid-promo-badge">Ücretli tanıtım</span>':'')+'</div><div class="video-meta"><div><p class="video-title">'+escapeHtml(v.title)+'</p><div class="video-sub">'+new Date(v.published_at).toLocaleDateString('tr-TR')+'</div></div></div></article>').join('');
 empty.style.display=videos.length?'none':'block';
 if(!videos.length)empty.textContent='Bu bölümde henüz içerik yok.';
 $$('.video-card').forEach(card=>card.addEventListener('click',()=>playCard(card)));
}
let activePlaylistId=null,activeChannelId=null;
async function openPlaylistDetails(playlistId){
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 const [{data:playlist,error:playlistError},{data:items,error:itemError}]=await Promise.all([
  supabase.from('playlists').select('id,title,description,visibility').eq('id',playlistId).eq('owner_id',user.id).single(),
  supabase.from('playlist_items').select('video_id,sort_order').eq('playlist_id',playlistId).order('sort_order',{ascending:true})
 ]);
 if(playlistError)throw playlistError;if(itemError)throw itemError;
 activePlaylistId=playlistId;activeChannelId=null;$('#backToPlaylists').innerHTML='<span data-icon="arrow-left"></span> Listelerim';$('#deletePlaylist').hidden=false;renderIcons();$('#playlistDetailTitle').textContent=playlist.title;
 $('#playlistDetailDescription').textContent=(playlist.description||'Açıklama yok')+' · '+({private:'Gizli',unlisted:'Bağlantısı olanlar',public:'Herkese açık'}[playlist.visibility]||'');
 $('#playlistDetailBar').hidden=false;$('#libraryActions').hidden=true;$('#feedTitle').textContent=playlist.title;
 const ids=(items||[]).map(x=>x.video_id);
 if(!ids.length){$('#grid').innerHTML='';$('#noVideos').textContent='Bu oynatma listesine henüz video eklenmemiş.';$('#noVideos').style.display='block';return;}
 const {data:videos,error}=await supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,is_paid_promotion').in('id',ids);
 if(error)throw error;
 const order=new Map(ids.map((id,i)=>[id,i]));renderLibraryVideos((videos||[]).sort((a,b)=>(order.get(a.id)??999)-(order.get(b.id)??999)));
 $$('.video-card').forEach(card=>{
  const remove=document.createElement('button');remove.type='button';remove.className='playlist-remove-video';remove.textContent='Listeden çıkar';
  remove.addEventListener('click',async event=>{
   event.stopPropagation();remove.disabled=true;
   const {error:removeError}=await supabase.from('playlist_items').delete().eq('playlist_id',playlistId).eq('video_id',card.dataset.videoId);
   if(removeError){remove.textContent='Hata';remove.disabled=false;return;}
   await openPlaylistDetails(playlistId);
  });
  card.append(remove);
 });
}
async function loadLibraryView(view){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user){setMode('login');openModal('accountModal');return;}
 activePlaylistId=null;activeChannelId=null;$('#playlistDetailBar').hidden=true;
 $$('.nav-item').forEach(x=>x.classList.remove('active'));
 const active=$('[data-library-view="'+view+'"]');if(active)active.classList.add('active');
 $$('.category-tab').forEach(x=>x.classList.remove('active'));
 const labels={subscriptions:'Abonelikler',history:'İzleme geçmişi',playlists:'Oynatma listelerin',liked:'Beğendiğin videolar'};
 $('#feedTitle').textContent=labels[view]||'Kitaplığım';
 $('#grid').innerHTML='<div class="notice">İçerikler yükleniyor…</div>';
 $('#noVideos').style.display='none';$('#empty').style.display='none';
 $('#libraryActions').hidden=!(view==='playlists'||view==='history');
 $('#showPlaylistCreate').hidden=view!=='playlists';
 $('#clearWatchHistory').hidden=view!=='history';
 $('#playlistCreatePanel').hidden=true;$('#libraryStatus').textContent='';
 let ids=[];
 if(view==='subscriptions'){
  const {data:subs,error}=await supabase.from('subscriptions').select('channel_id').eq('subscriber_id',user.id);if(error)throw error;
  ids=(subs||[]).map(x=>x.channel_id).filter(Boolean);
  if(!ids.length){$('#grid').innerHTML='';$('#noVideos').textContent='Henüz bir kanala abone değilsin.';$('#noVideos').style.display='block';return;}
  const {data,error:videoError}=await supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,is_paid_promotion').in('channel_id',ids).eq('visibility','public').not('published_at','is',null).order('published_at',{ascending:false}).limit(48);
  if(videoError)throw videoError;renderLibraryVideos(data||[]);return;
 }
 if(view==='history'||view==='liked'){
  const table=view==='history'?'watch_history':'video_likes';
  const {data,error}=await supabase.from(table).select(view==='history'?'video_id,last_watched_at,last_position_seconds':'video_id,created_at').eq('user_id',user.id).order(view==='history'?'last_watched_at':'created_at',{ascending:false}).limit(48);
  if(error)throw error;ids=(data||[]).map(x=>x.video_id).filter(Boolean);
  if(!ids.length){$('#grid').innerHTML='';$('#noVideos').textContent=view==='history'?'İzleme geçmişin henüz boş.':'Henüz beğendiğin video yok.';$('#noVideos').style.display='block';return;}
  const {data:videos,error:videoError}=await supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,is_paid_promotion').in('id',ids).eq('visibility','public').not('published_at','is',null);
  if(videoError)throw videoError;const order=new Map(ids.map((id,i)=>[id,i]));renderLibraryVideos((videos||[]).sort((a,b)=>(order.get(a.id)??999)-(order.get(b.id)??999)));return;
 }
 if(view==='playlists'){
  const {data:lists,error}=await supabase.from('playlists').select('id,title,description,visibility,created_at').eq('owner_id',user.id).order('created_at',{ascending:false});
  if(error)throw error;
  if(!lists?.length){$('#grid').innerHTML='';$('#noVideos').textContent='Henüz oynatma listesi oluşturmadın. Yeni oynatma listesi düğmesiyle ilk listeni oluştur.';$('#noVideos').style.display='block';return;}
  const {data:items,error:itemError}=await supabase.from('playlist_items').select('playlist_id,video_id,sort_order').in('playlist_id',lists.map(x=>x.id)).order('sort_order',{ascending:true});
  if(itemError)throw itemError;
  const ids=[...new Set((items||[]).map(x=>x.video_id))];let videos=[];
  if(ids.length){const result=await supabase.from('videos').select('id,thumbnail_url,title').in('id',ids);if(result.error)throw result.error;videos=result.data||[];}
  const videoById=new Map(videos.map(v=>[v.id,v]));
  $('#grid').innerHTML=lists.map(p=>{
   const listItems=(items||[]).filter(x=>x.playlist_id===p.id),first=videoById.get(listItems[0]?.video_id);
   const cover=first?.thumbnail_url?'<img src="'+escapeHtml(first.thumbnail_url)+'" alt="" loading="lazy">':'<div class="playlist-cover-empty"><span>FLAME</span><i></i><i></i><i></i></div>';
   const visibility={private:'Gizli',unlisted:'Bağlantısı olanlar',public:'Herkese açık'}[p.visibility]||'Gizli';
   return '<button type="button" class="playlist-card" data-playlist-id="'+p.id+'"><span class="playlist-cover">'+cover+'<span class="playlist-count">'+listItems.length+' video</span></span><span class="playlist-card-copy"><b>'+escapeHtml(p.title)+'</b><small>'+visibility+' · '+escapeHtml(p.description||'Açıklama eklenmemiş')+'</small></span></button>';
  }).join('');
  $$('.playlist-card').forEach(button=>button.addEventListener('click',()=>openPlaylistDetails(button.dataset.playlistId).catch(e=>{$('#libraryStatus').textContent='Liste açılamadı: '+e.message;})));
 }
}
$$('[data-library-view]').forEach(button=>button.addEventListener('click',()=>loadLibraryView(button.dataset.libraryView).catch(e=>{ $('#grid').innerHTML='';$('#noVideos').textContent='Kitaplık yüklenemedi: '+e.message;$('#noVideos').style.display='block';})));
$('[data-library-home]').addEventListener('click',async()=>{
 activePlaylistId=null;$('#playlistDetailBar').hidden=true;
 $$('.nav-item').forEach(x=>x.classList.remove('active'));$('[data-library-home]').classList.add('active');
 $('#libraryActions').hidden=true;$$('.category-tab').forEach(x=>x.classList.remove('active'));$('.category-tab[data-category="all"]').classList.add('active');
 $('#feedTitle').textContent='Videolar';await loadPublishedVideos('all');
});
$('#showPlaylistCreate').addEventListener('click',()=>{$('#playlistCreatePanel').hidden=!$('#playlistCreatePanel').hidden;$('#playlistName').focus();});
$('#cancelPlaylistCreate').addEventListener('click',()=>{$('#playlistCreatePanel').hidden=true;});
$('#createPlaylist').addEventListener('click',async()=>{
 const title=$('#playlistName').value.trim();if(!title){$('#libraryStatus').textContent='Oynatma listesine bir ad ver.';$('#playlistName').focus();return;}
 const {data:{user}}=await supabase.auth.getUser();if(!user){setMode('login');openModal('accountModal');return;}
 const button=$('#createPlaylist');button.disabled=true;
 try{
  const {error}=await supabase.from('playlists').insert({owner_id:user.id,title,description:$('#playlistDescription').value.trim(),visibility:$('#playlistVisibility').value});if(error)throw error;
  $('#playlistName').value='';$('#playlistDescription').value='';$('#playlistCreatePanel').hidden=true;$('#libraryStatus').textContent='Oynatma listesi oluşturuldu.';await loadLibraryView('playlists');
 }catch(e){$('#libraryStatus').textContent='Liste oluşturulamadı: '+e.message;}
 finally{button.disabled=false;}
});
$('#backToPlaylists').addEventListener('click',()=>{if(activeChannelId){activeChannelId=null;$('#playlistDetailBar').hidden=true;$('#deletePlaylist').hidden=false;loadPublishedVideos('channel');return;}loadLibraryView('playlists').catch(e=>{$('#libraryStatus').textContent=e.message;});});
$('#deletePlaylist').addEventListener('click',async()=>{
 if(!activePlaylistId||!confirm('Bu oynatma listesini ve içindeki liste kayıtlarını silmek istiyor musun?'))return;
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 const {error}=await supabase.from('playlists').delete().eq('id',activePlaylistId).eq('owner_id',user.id);
 if(error){$('#libraryStatus').textContent='Liste silinemedi: '+error.message;return;}
 activePlaylistId=null;await loadLibraryView('playlists');
});
$('#clearWatchHistory').addEventListener('click',async()=>{
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 const button=$('#clearWatchHistory');button.disabled=true;
 try{const {error}=await supabase.from('watch_history').delete().eq('user_id',user.id);if(error)throw error;$('#libraryStatus').textContent='İzleme geçmişin temizlendi.';await loadLibraryView('history');}
 catch(e){$('#libraryStatus').textContent='Geçmiş temizlenemedi: '+e.message;}
 finally{button.disabled=false;}
});

const openUpload=async()=>{const {data:{session}}=await supabase.auth.getSession();if(!session){setMode('login');openModal('accountModal');return;}openModal('uploadModal');};
$('#mobileCreate').addEventListener('click',openUpload);
$('#bottomMessages').addEventListener('click',()=>$('#openMessages').click());
$('#bottomAccount').addEventListener('click',()=>$('#accountBtn').click());
$('[data-bottom-home]').addEventListener('click',()=>{document.body.classList.remove('shorts-mode');$('.category-tab[data-category="all"]').click();window.scrollTo({top:0,behavior:'smooth'});});
$('#explore').addEventListener('click',()=>$('#grid').scrollIntoView({behavior:'smooth'}));
$('[data-nav-category]').forEach(button=>button.addEventListener('click',()=>{
 const tab=$('.category-tab[data-category="'+button.dataset.navCategory+'"]');if(tab)tab.click();
}));
const themeKey='flame.theme';
function applyTheme(mode){document.body.classList.toggle('light-theme',mode==='light');localStorage.setItem(themeKey,mode);const slot=$('#themeToggle [data-icon]');if(slot){slot.dataset.icon=mode==='light'?'moon':'sun';renderIcons(slot.parentElement);}}
applyTheme(localStorage.getItem(themeKey)==='light'?'light':'dark');
$('#themeToggle').addEventListener('click',()=>applyTheme(document.body.classList.contains('light-theme')?'dark':'light'));
$$('[data-nav-search]').forEach(button=>button.addEventListener('click',()=>{
 $('#search').value=button.dataset.navSearch;searchAllVideos().catch(e=>{$('#noVideos').textContent=e.message;$('#noVideos').style.display='block';});
}));
$$('.category-tab').forEach(b=>b.addEventListener('click',async()=>{
 $$('.category-tab').forEach(x=>x.classList.remove('active'));b.classList.add('active');
 $$('.nav-item').forEach(x=>x.classList.remove('active'));$('[data-library-home]').classList.toggle('active',b.dataset.category==='all');
 $('#libraryActions').hidden=true;$('#playlistDetailBar').hidden=true;activePlaylistId=null;activeChannelId=null;
 const category=b.dataset.category;
 document.body.classList.toggle('shorts-mode',category==='short');
 $('#feedTitle').textContent=({all:'Videolar',film:'Filmler',live:'Canlı yayınlar',short:'Shorts',channel:'Kanallar'})[category]||'Videolar';
 await loadPublishedVideos(category);
}));

let currentAds=[],midrollShown=false,activeAd=null,activeAdPhase='none',adProgressTimer=null,adImageStartedAt=0,adFinished=false;
async function loadFlameAds(){
 const {data,error}=await supabase.from('platform_ads').select('id,title,media_url,destination_url,media_type,duration_seconds').eq('status','approved').order('created_at',{ascending:false}).limit(2);
 if(error){console.warn('FLAME ads unavailable',error.message);return [];}
 return data||[];
}
async function trackFlameAd(ad,eventType){
 const {data:{user}}=await supabase.auth.getUser();if(!user)return;
 await supabase.from('ad_events').insert({ad_id:ad.id,user_id:user.id,event_type:eventType}).then(({error})=>{if(error)console.warn('Ad event not recorded',error.message);});
}
function updateMainProgress(){
 const p=$('#player'),duration=p.duration||0;
 $('#mainProgressFill').style.width=(duration?Math.min(100,p.currentTime/duration*100):0)+'%';
 $('#mainProgressTime').textContent=formatTime(p.currentTime||0)+' / '+(duration?formatTime(duration):'0:00');
}
function updateAdProgress(current,total){
 const ratio=total>0?Math.max(0,Math.min(1,current/total)):0;
 $('#adProgressFill').style.width=(ratio*100)+'%';
 $('#adProgressTime').textContent=formatTime(current)+' / '+formatTime(total||0);
}
function stopFlameAd(){
 if(adProgressTimer){clearInterval(adProgressTimer);adProgressTimer=null;}
 const av=$('#adVideo');av.pause();av.removeAttribute('src');av.load();
 $('#adOverlay').hidden=true;$('#adEndCard').hidden=true;$('#adProgressRow').hidden=true;
 $('#adImage').removeAttribute('src');activeAd=null;activeAdPhase='none';adFinished=false;
}
function finishFlameAd(){
 if(!activeAd||adFinished)return;
 adFinished=true;
 if(adProgressTimer){clearInterval(adProgressTimer);adProgressTimer=null;}
 const ad=activeAd;trackFlameAd(ad,'completed').catch(()=>{});
 $('#adVideo').pause();$('#adOverlay').hidden=true;$('#adEndCard').hidden=false;
}
function showFlameAd(ad,phase){
 if(!ad||!ad.media_url)return;
 const p=$('#player');p.pause();
 activeAd=ad;activeAdPhase=phase;adFinished=false;
 $('#adTitle').textContent=ad.title||'Sponsorlu içerik';
 $('#adOverlay').hidden=false;$('#adEndCard').hidden=true;$('#adProgressRow').hidden=false;
 $('#adStartButton').hidden=true;
 const dest=$('#adDestination');
 try{const u=new URL(ad.destination_url);if(['https:','http:'].includes(u.protocol)){dest.href=u.href;dest.hidden=false;}else dest.hidden=true;}catch{dest.hidden=true;}
 const isVideo=ad.media_type==='video'||/\.(mp4|webm|mov|m4v)(\?|$)/i.test(ad.media_url);
 const av=$('#adVideo'),img=$('#adImage');
 if(adProgressTimer){clearInterval(adProgressTimer);adProgressTimer=null;}
 if(isVideo){
  img.hidden=true;img.removeAttribute('src');av.hidden=false;av.src=ad.media_url;av.currentTime=0;
  av.onended=finishFlameAd;av.ontimeupdate=()=>updateAdProgress(av.currentTime,av.duration||ad.duration_seconds||15);
  av.play().catch(()=>{$('#adStartButton').hidden=false;});
 }else{
  av.hidden=true;av.pause();av.removeAttribute('src');img.hidden=false;img.src=ad.media_url;
  const duration=Math.max(5,Math.min(60,Number(ad.duration_seconds)||6));
  adImageStartedAt=Date.now();updateAdProgress(0,duration);
  adProgressTimer=setInterval(()=>{const elapsed=(Date.now()-adImageStartedAt)/1000;updateAdProgress(elapsed,duration);if(elapsed>=duration)finishFlameAd();},150);
 }
 trackFlameAd(ad,'impression').catch(()=>{});
}
$('#adStartButton').addEventListener('click',()=>{$('#adStartButton').hidden=true;$('#adVideo').play().catch(()=>{$('#adStartButton').hidden=false;});});
$('#adDestination').addEventListener('click',()=>{if(activeAd)trackFlameAd(activeAd,'clicked').catch(()=>{});});
$('#resumeAfterAd').addEventListener('click',()=>{
 $('#adEndCard').hidden=true;$('#adProgressRow').hidden=true;
 const av=$('#adVideo');av.onended=null;av.ontimeupdate=null;av.pause();av.removeAttribute('src');av.load();
 activeAd=null;activeAdPhase='none';adFinished=false;
 $('#player').play().catch(()=>{});
});
$('#player').addEventListener('timeupdate',()=>{
 updateMainProgress();
 if(activeAdPhase==='none'&&!midrollShown&&currentAds[1]&&$('#player').duration>0&&$('#player').currentTime>=$('#player').duration*0.5){
  midrollShown=true;showFlameAd(currentAds[1],'mid');
 }
});

async function playCard(card){
 const p=$('#player');p.pause();if(videoViewTimer)clearInterval(videoViewTimer);
 selectedVideo={id:card.dataset.videoId,channelId:card.dataset.channelId,ownerId:card.dataset.ownerId,title:card.dataset.title,isPaidPromotion:card.dataset.paidPromotion==='true'};
 selectedChannelId=selectedVideo.channelId;
 p.src=card.dataset.src;p.poster=card.dataset.poster||'';
 stopFlameAd();currentAds=[];midrollShown=false;updateMainProgress();
 $('#playerTitle').textContent=card.dataset.title;$('#playerInfoTitle').textContent=card.dataset.title;
 $('#playerDescription').textContent=card.dataset.description||'';
 $('#paidPromotionBadge').hidden=card.dataset.paidPromotion!=='true';
 $('#commentStatus').textContent='';$('#flameAnswer').textContent='';
 openModal('playerModal');p.load();await loadPlayerDetails();currentAds=await loadFlameAds();if(currentAds[0])showFlameAd(currentAds[0],'pre');else p.play().catch(()=>{});
 await recordRecapEvent(card.dataset.kind==='short'?'short_view':card.dataset.kind==='live'?'live_view':'view',selectedVideo.id||null).catch(()=>{});
 videoViewTimer=setInterval(async()=>{
  if(!p.paused&&!document.hidden){
   activeWatchSeconds++;
   if(Math.floor(p.currentTime)-lastWatchSave>=10){lastWatchSave=Math.floor(p.currentTime);saveWatchPosition(selectedVideo.id,lastWatchSave).catch(()=>{});}
   localStorage.setItem(WATCH_KEY,String(activeWatchSeconds));
   if(activeWatchSeconds%30===0)recordRecapEvent('watch_time',selectedVideo.id,30).catch(()=>{});
   if(activeWatchSeconds>=10800){p.pause();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});openModal('breakReminder');}
  }
 },1000);
}
$('#playerModal').addEventListener('click',e=>{if(e.target.classList.contains('modal')){$('#player').pause();stopFlameAd();if(videoViewTimer)clearInterval(videoViewTimer);}});
function formatTime(seconds){const s=Math.max(0,Math.floor(seconds));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
async function loadPlayerDetails(){
 if(!selectedVideo?.id)return;
 const {data:{user}}=await supabase.auth.getUser();
 const [likes,ownLike,chapters,captions,dubs,comments,subscription]=await Promise.all([
  supabase.from('video_likes').select('user_id',{count:'exact',head:true}).eq('video_id',selectedVideo.id),
  user?supabase.from('video_likes').select('video_id').eq('video_id',selectedVideo.id).eq('user_id',user.id).maybeSingle():Promise.resolve({data:null}),
  supabase.from('video_chapters').select('*').eq('video_id',selectedVideo.id).order('start_seconds'),
  supabase.from('video_captions').select('*').eq('video_id',selectedVideo.id),
  supabase.from('video_dubs').select('*').eq('video_id',selectedVideo.id).eq('status','ready'),
  supabase.from('comments').select('id,content,user_id,parent_id,created_at,video_timestamp_seconds').eq('video_id',selectedVideo.id).order('created_at',{ascending:false}).limit(60),
  user?supabase.from('subscriptions').select('channel_id').eq('channel_id',selectedVideo.channelId).eq('subscriber_id',user.id).maybeSingle():Promise.resolve({data:null})
 ]);
 $('#likeCount').textContent=likes.count||0;
 $('#likeVideo').dataset.liked=ownLike.data?'true':'false';
 $('#likeVideo').textContent=(ownLike.data?'Beğenildi':'Beğen')+' '+(likes.count||0);
 $('#subscribeChannel').textContent=subscription.data?'Abone olundu':'Abone ol';
 $('#subscribeChannel').dataset.subscribed=subscription.data?'true':'false';
 const {data:playlists}=user?await supabase.from('playlists').select('id,title').eq('owner_id',user.id).order('created_at',{ascending:false}):{data:[]};
 $('#playlistAddSelect').innerHTML='<option value="">Oynatma listesi seç</option>'+(playlists||[]).map(p=>'<option value="'+p.id+'">'+escapeHtml(p.title)+'</option>').join('');
 $('#playlistAddSelect').disabled=!user||!playlists?.length;$('#addVideoToPlaylist').disabled=!user||!playlists?.length;
 $('#playerChapters').innerHTML=(chapters.data||[]).map(c=>'<button class="chapter-jump" data-seconds="'+c.start_seconds+'">'+formatTime(c.start_seconds)+' · '+escapeHtml(c.title)+'</button>').join('')||'Bölüm yok.';
 const {data:polls}=await supabase.from('video_polls').select('id,question').eq('video_id',selectedVideo.id).limit(1);
 const poll=polls?.[0];const pollPanel=$('#videoPollPanel');
 if(poll){
  const {data:options}=await supabase.from('video_poll_options').select('id,option_text').eq('poll_id',poll.id).order('sort_order');
  const {data:myVote}=user?await supabase.from('video_poll_votes').select('option_id').eq('poll_id',poll.id).eq('user_id',user.id).maybeSingle():{data:null};
  pollPanel.hidden=false;pollPanel.innerHTML='<h3>'+escapeHtml(poll.question)+'</h3>'+(options||[]).map(o=>'<label class="poll-option"><input type="radio" name="flamePollOption" value="'+o.id+'" '+(myVote?.option_id===o.id?'checked':'')+' '+(myVote?'disabled':'')+'><span>'+escapeHtml(o.option_text)+'</span></label>').join('')+(myVote?'<p class="muted">Oyunu kullandın.</p>':'<button class="action secondary" id="voteInPoll">Oy ver</button>');
  $('#voteInPoll')?.addEventListener('click',async()=>{const selected=$('input[name="flamePollOption"]:checked');if(!user){$('#commentStatus').textContent='Ankete katılmak için giriş yap.';return;}if(!selected){$('#commentStatus').textContent='Bir seçenek seç.';return;}const {error}=await supabase.from('video_poll_votes').upsert({poll_id:poll.id,option_id:selected.value,user_id:user.id},{onConflict:'poll_id,user_id'});if(error)$('#commentStatus').textContent=error.message;else await loadPlayerDetails();});
 }else{pollPanel.hidden=true;pollPanel.innerHTML='';}

 $('#playerDubs').innerHTML='<option value="">Orijinal ses</option>'+(dubs.data||[]).map(d=>'<option value="'+escapeHtml(d.audio_url)+'">'+escapeHtml(d.language_code)+'</option>').join('');
 $('#playerCaptions').innerHTML='<option value="">Kapalı</option>'+(captions.data||[]).map(c=>'<option value="'+escapeHtml(c.caption_url)+'">'+escapeHtml(c.language_code)+'</option>').join('');
 const userIds=[...new Set((comments.data||[]).map(c=>c.user_id))];let profiles=[];
 if(userIds.length){const {data}=await supabase.from('profiles').select('id,username,display_name').in('id',userIds);profiles=data||[];}
 const byId=Object.fromEntries(profiles.map(p=>[p.id,p]));
 $('#commentList').innerHTML=(comments.data||[]).map(c=>'<div class="comment"><b>'+escapeHtml(byId[c.user_id]?.display_name||byId[c.user_id]?.username||'FLAME kullanıcısı')+'</b><p>'+escapeHtml(c.content)+'</p>'+(Number.isInteger(c.video_timestamp_seconds)?'<button class="timestamp-jump" data-seconds="'+c.video_timestamp_seconds+'">'+formatTime(c.video_timestamp_seconds)+'</button>':'')+'</div>').join('')||'<p class="muted">Henüz yorum yok.</p>';
 $$('.chapter-jump,.timestamp-jump').forEach(b=>b.addEventListener('click',()=>{$('#player').currentTime=Number(b.dataset.seconds);$('#player').play().catch(()=>{});}));
}
$('#addVideoToPlaylist').addEventListener('click',async()=>{
 const playlistId=$('#playlistAddSelect').value;
 if(!selectedVideo?.id||!playlistId){$('#commentStatus').textContent='Önce bir oynatma listesi seç.';return;}
 const button=$('#addVideoToPlaylist');button.disabled=true;
 try{const {error}=await supabase.from('playlist_items').insert({playlist_id:playlistId,video_id:selectedVideo.id});if(error){if(error.code==='23505')throw new Error('Bu video listede zaten var.');throw error;}$('#commentStatus').textContent='Video oynatma listene eklendi.';}
 catch(e){$('#commentStatus').textContent=e.message||'Video listeye eklenemedi.';}
 finally{button.disabled=false;}
});
$('#likeVideo').addEventListener('click',async()=>{
 if(!selectedVideo)return;const {data:{user}}=await supabase.auth.getUser();if(!user){$('#commentStatus').textContent='Beğenmek için giriş yap.';return;}
 try{await toggleVideoLike(selectedVideo.id,$('#likeVideo').dataset.liked==='true');await loadPlayerDetails();}catch(e){$('#commentStatus').textContent=e.message;}
});
$('#subscribeChannel').addEventListener('click',async()=>{
 if(!selectedVideo)return;const {data:{user}}=await supabase.auth.getUser();if(!user){$('#commentStatus').textContent='Abone olmak için giriş yap.';return;}
 try{if($('#subscribeChannel').dataset.subscribed==='true')await unfollowChannel(selectedVideo.channelId);else await followChannel(selectedVideo.channelId);await loadPlayerDetails();}catch(e){$('#commentStatus').textContent=e.message;}
});
$('#sendComment').addEventListener('click',async()=>{
 if(!selectedVideo)return;const {data:{user}}=await supabase.auth.getUser();if(!user){$('#commentStatus').textContent='Yorum yapmak için giriş yap.';return;}
 const content=$('#commentInput').value.trim();if(!content)return;
 const {error}=await supabase.from('comments').insert({video_id:selectedVideo.id,user_id:user.id,content,video_timestamp_seconds:Math.floor($('#player').currentTime)});
 if(error){$('#commentStatus').textContent=error.message;return;}
 $('#commentInput').value='';$('#commentStatus').textContent='Yorum gönderildi.';await loadPlayerDetails();recordRecapEvent('comment',selectedVideo.id).catch(()=>{});
});
$('#reportVideo').addEventListener('click',async()=>{
 if(!selectedVideo)return;const {data:{user}}=await supabase.auth.getUser();if(!user){$('#commentStatus').textContent='Bildirmek için giriş yap.';return;}
 const reason=window.prompt('Bildirim nedeni:');if(!reason)return;
 try{await submitReport({targetType:'video',targetId:selectedVideo.id,reason,details:''});$('#commentStatus').textContent='Rapor moderasyona gönderildi.';}catch(e){$('#commentStatus').textContent=e.message;}
});
$('#playerDubs').addEventListener('change',async()=>{
 const audio=$('#dubAudio'),video=$('#player');
 if(!$('#playerDubs').value){audio.pause();audio.removeAttribute('src');video.muted=false;return;}
 audio.src=$('#playerDubs').value;audio.currentTime=video.currentTime;video.muted=true;await audio.play().catch(()=>{});
});
$('#player').addEventListener('timeupdate',()=>{const a=$('#dubAudio');if(a.src&&!a.paused&&Math.abs(a.currentTime-$('#player').currentTime)>.35)a.currentTime=$('#player').currentTime;});
$('#playerCaptions').addEventListener('change',()=>{
 const p=$('#player');p.querySelectorAll('track[data-flame]').forEach(t=>t.remove());
 if($('#playerCaptions').value){const t=document.createElement('track');t.kind='captions';t.src=$('#playerCaptions').value;t.label=$('#playerCaptions').selectedOptions[0].text;t.srclang='tr';t.default=true;t.dataset.flame='1';p.append(t);}
});
$$('.flame-questions button').forEach(b=>b.addEventListener('click',()=>{$('#flameQuestion').value=b.dataset.question;}));
$('#askFlame').addEventListener('click',()=>{$('#flameAnswer').textContent='FLAME video asistanı için yapay zekâ bağlantısı henüz kurulmadı.';});
function filter(){
 const q=$('#search').value.toLocaleLowerCase('tr'),kind=$('.category-tab.active')?.dataset.category||'all';let count=0;
 $$('.video-card').forEach(c=>{const type=c.dataset.kind||'video';const kindMatch=kind==='all'||(kind==='film'&&type==='film')||(kind==='short'&&type==='short')||(kind==='live'&&type==='live')||(kind==='channel'&&c.classList.contains('channel-card'));const ok=kindMatch&&(c.dataset.title||c.textContent).toLocaleLowerCase('tr').includes(q);c.style.display=ok?'':'none';if(ok)count++;});
 $('#empty').style.display=count?'none':'block';
}
$('#search').addEventListener('input',filter);

async function searchAllVideos(){
 const term=$('#search').value.trim().replace(/[%,_()]/g,' ').replace(/\s+/g,' ');
 if(!term){await loadPublishedVideos($('.category-tab.active')?.dataset.category||'all');return;}
 $('#feedTitle').textContent='Arama: '+term;$('#libraryActions').hidden=true;$('#playlistDetailBar').hidden=true;activePlaylistId=null;$('#grid').innerHTML='<div class="notice">FLAME genelinde aranıyor…</div>';$('#noVideos').style.display='none';
 const {data:{user}}=await supabase.auth.getUser();
 const {data:profile}=user?await supabase.from('profiles').select('age_band').eq('id',user.id).maybeSingle():{data:null};
 let query=supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,is_paid_promotion').eq('visibility','public').not('published_at','is',null).or('title.ilike.%'+term+'%,description.ilike.%'+term+'%');
 if(profile?.age_band!=='18_plus')query=query.neq('age_rating','18_plus');
 const {data,error}=await query.order('published_at',{ascending:false}).limit(48);
 if(error){$('#grid').innerHTML='';$('#noVideos').textContent='Arama yapılamadı: '+error.message;$('#noVideos').style.display='block';return;}
 renderLibraryVideos(data||[]);
 if(!data?.length){$('#noVideos').textContent='Bu aramayla eşleşen video bulunamadı.';$('#noVideos').style.display='block';}
}
$('#searchBtn').addEventListener('click',()=>searchAllVideos().catch(e=>{$('#noVideos').textContent=e.message;$('#noVideos').style.display='block';}));
$('#search').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchAllVideos().catch(err=>{$('#noVideos').textContent=err.message;$('#noVideos').style.display='block';});}});

let videoUrl='',coverUrl='';
$('#videoFile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;if(videoUrl)URL.revokeObjectURL(videoUrl);videoUrl=URL.createObjectURL(f);$('#videoPreview').innerHTML='';const v=document.createElement('video');v.controls=true;v.src=videoUrl;$('#videoPreview').append(v);});
$('#coverFile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;if(coverUrl)URL.revokeObjectURL(coverUrl);coverUrl=URL.createObjectURL(f);$('#coverPreview').innerHTML='';const img=document.createElement('img');img.src=coverUrl;img.alt='Seçilen kapak';$('#coverPreview').append(img);});
async function loadPublishedVideos(category='all'){
 const grid=$('#grid'),empty=$('#noVideos');
 if(category==='live'){
  const {data,error}=await supabase.from('live_streams').select('id,title,description,playback_url,owner_id,channel_id,started_at').eq('status','live').order('started_at',{ascending:false}).limit(36);
  if(error){empty.style.display='block';empty.textContent='Canlı yayınlar yüklenemedi: '+error.message;return;}
  const rows=data||[];grid.innerHTML=rows.map(v=>'<article class="video-card" data-src="'+escapeHtml(v.playback_url||'')+'" data-title="'+escapeHtml(v.title)+'" data-kind="live" data-owner-id="'+v.owner_id+'" data-channel-id="'+v.channel_id+'"><div class="thumb"><div class="live-cover">CANLI</div></div><div class="video-meta"><div><p class="video-title">'+escapeHtml(v.title)+'</p><div class="video-sub">FLAME canlı yayını</div></div></div></article>').join('');
  empty.style.display=rows.length?'none':'block';$$('.video-card').forEach(c=>c.addEventListener('click',()=>playCard(c)));return;
 }
 if(category==='channel'){
  const {data,error}=await supabase.from('channels').select('id,name,handle,description,owner_id,avatar_url').order('created_at',{ascending:false}).limit(36);
  if(error){empty.style.display='block';empty.textContent='Kanallar yüklenemedi: '+error.message;return;}
  const rows=data||[];grid.innerHTML=rows.map(v=>'<button type="button" class="channel-card" data-channel-id="'+v.id+'" data-channel-name="'+escapeHtml(v.name)+'"><span class="channel-avatar">'+(v.avatar_url?'<img src="'+escapeHtml(v.avatar_url)+'" alt="">':'F')+'</span><span class="channel-card-copy"><b>'+escapeHtml(v.name)+'</b><small>@'+escapeHtml(v.handle)+'</small><small>'+escapeHtml(v.description||'')+'</small></span></button>').join('');
  empty.style.display=rows.length?'none':'block';
  $$('.channel-card').forEach(card=>card.addEventListener('click',async()=>{
   const channelId=card.dataset.channelId,name=card.dataset.channelName;
   const {data:videos,error:videoError}=await supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,is_paid_promotion').eq('channel_id',channelId).eq('visibility','public').not('published_at','is',null).order('published_at',{ascending:false}).limit(48);
   if(videoError){$('#noVideos').textContent='Kanal videoları yüklenemedi: '+videoError.message;$('#noVideos').style.display='block';return;}
   activeChannelId=channelId;activePlaylistId=null;$('#playlistDetailBar').hidden=false;$('#playlistDetailTitle').textContent=name;$('#playlistDetailDescription').textContent='Kanal videoları';$('#backToPlaylists').innerHTML='<span data-icon="arrow-left"></span> Kanallara dön';$('#deletePlaylist').hidden=true;renderIcons();
   $('#feedTitle').textContent=name;renderLibraryVideos(videos||[]);
  }));
  return;
 }
 const {data:{user:viewer}}=await supabase.auth.getUser();
 const {data:viewerProfile}=viewer?await supabase.from('profiles').select('age_band').eq('id',viewer.id).maybeSingle():{data:null};
 let query=supabase.from('videos').select('id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,is_paid_promotion,age_rating').eq('visibility','public').not('published_at','is',null);
 if(viewerProfile?.age_band!=='18_plus')query=query.neq('age_rating','18_plus');
 if(category==='film')query=query.eq('content_type','film');
 if(category==='short')query=query.eq('content_type','short');
 const {data,error}=await query.order('published_at',{ascending:false}).limit(36);
 if(error){empty.style.display='block';empty.innerHTML='<h2>Videolar yüklenemedi</h2><p class="muted">'+escapeHtml(error.message)+'</p>';return;}
 const videos=data||[];
 grid.innerHTML=videos.map(v=>'<article class="video-card" data-video-id="'+v.id+'" data-channel-id="'+v.channel_id+'" data-owner-id="'+v.owner_id+'" data-kind="'+v.content_type+'" data-src="'+escapeHtml(v.video_url||'')+'" data-title="'+escapeHtml(v.title)+'" data-description="'+escapeHtml(v.description||'')+'" data-poster="'+escapeHtml(v.thumbnail_url||'')+'" data-paid-promotion="'+(v.is_paid_promotion?'true':'false')+'"><div class="thumb">'+(v.thumbnail_url?'<img src="'+escapeHtml(v.thumbnail_url)+'" alt="">':'<div class="thumb-placeholder">FLAME</div>')+(v.content_type==='short'?'<span class="content-tag">SHORTS</span>':'')+(v.is_paid_promotion?'<span class="paid-promo-badge">Ücretli tanıtım</span>':'')+'</div><div class="video-meta"><div><p class="video-title">'+escapeHtml(v.title)+'</p><div class="video-sub">'+new Date(v.published_at).toLocaleDateString('tr-TR')+' · '+escapeHtml(v.age_rating)+'</div></div></div></article>').join('');
 empty.style.display=videos.length?'none':'block';
 $$('.video-card').forEach(c=>c.addEventListener('click',()=>playCard(c)));
}
$('#previewUpload').addEventListener('click',async()=>{
 const videoFile=$('#videoFile').files[0],thumbnailFile=$('#coverFile').files[0]||null;
 if(!videoFile){$('#uploadStatus').textContent='Önce bir video dosyası seç.';return;}
 const button=$('#previewUpload');button.disabled=true;button.textContent='Yükleniyor…';$('#uploadStatus').textContent='Video güvenli depolamaya aktarılıyor…';
 try{
  const row=await publishVideo({videoFile,thumbnailFile,title:$('#videoName').value,description:$('#videoDesc').value,contentType:$('#videoType').value,ageRating:$('#videoAge').value,isPaidPromotion:$('#paidPromotion').checked});
  const warnings=[];
  const chapterLines=$('#videoChapters').value.split('\n').map(x=>x.trim()).filter(Boolean);
  if(chapterLines.length){
   const chapters=chapterLines.map(line=>{const match=line.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})\s+(.+)$/);if(!match)throw new Error('Bölüm biçimi hatalı: '+line);const h=Number(match[1]||0),m=Number(match[2]),s=Number(match[3]);return {start_seconds:h*3600+m*60+s,title:match[4]};});
   try{await saveChapters(row.id,chapters);}catch(e){warnings.push('Bölümler: '+e.message);}
  }
  const {data:{user:creator}}=await supabase.auth.getUser();
  async function uploadCreatorAsset(file,folder){
   if(!file)return null;
   const ext=(file.name.split('.').pop()||'bin').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
   const path=creator.id+'/'+folder+'/'+crypto.randomUUID()+'.'+ext;
   const {error}=await supabase.storage.from('flame-media').upload(path,file,{contentType:file.type,upsert:false});
   if(error)throw error;
   return supabase.storage.from('flame-media').getPublicUrl(path).data.publicUrl;
  }
  if($('#captionFile').files[0]){
   try{const url=await uploadCreatorAsset($('#captionFile').files[0],'captions');await addCaption(row.id,$('#captionLanguage').value.trim()||'tr',url,false);}
   catch(e){warnings.push('Altyazı: '+e.message);}
  }
  if($('#dubFile').files[0]){
   try{const url=await uploadCreatorAsset($('#dubFile').files[0],'dubs');await addDub(row.id,$('#dubLanguage').value.trim()||'tr',url,'creator_upload');}
   catch(e){warnings.push('Seslendirme: '+e.message);}
  }
  if($('#pollQuestion').value.trim()){
   try{const options=$('#pollOptions').value.split('\n').map(x=>x.trim()).filter(Boolean);await createVideoPoll(row.id,$('#pollQuestion').value.trim(),options);}
   catch(e){warnings.push('Anket: '+e.message);}
  }
  $('#uploadStatus').textContent='“'+row.title+'” FLAME’de yayınlandı.'+(warnings.length?' Ek işlemler: '+warnings.join(' · '):'');
  $('#videoFile').value='';$('#coverFile').value='';$('#videoName').value='';$('#videoDesc').value='';
  $('#videoPreview').textContent='Video önizlemesi';$('#coverPreview').textContent='Kapak fotoğrafı önizlemesi';$('#videoType').value='video';$('#videoAge').value='general';$('#videoChapters').value='';$('#captionFile').value='';$('#captionLanguage').value='';$('#dubFile').value='';$('#dubLanguage').value='';$('#pollQuestion').value='';$('#pollOptions').value='';
  await loadPublishedVideos();loadStoriesFeed();
 }catch(error){$('#uploadStatus').textContent=error.message||'Video yayınlanamadı.';}
 finally{button.disabled=false;button.textContent='Videoyu yayınla';}
});
loadPublishedVideos();
