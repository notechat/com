const SUPABASE_URL='https://xpqtenebdrhbgjdhydjw.supabase.co';
const SUPABASE_ANON_KEY='sb_publishable_3stuFp36GSzpR5Lxk1dw6Q_M49L9eYs';
const app=document.getElementById('app');let sb=null,user=null,roomId=null,roomCode='',cryptoKey=null,msgChannel=null,presChannel=null,msgSub=null;
const $=id=>document.getElementById(id);const clean=s=>s.trim().toLowerCase().replace(/[^a-z0-9_-]/g,'');const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const b64=b=>{const a=new Uint8Array(b);let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};const unb=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(word,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(word),'PBKDF2',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:180000,hash:'SHA-256'},k,512))}
function say(id,msg){if($(id))$(id).textContent=msg}
// Existing Supabase accounts shown in the user's dashboard.
// Users type only the short username; Supabase receives the mapped email internally.
const EXISTING_USERS = {
  amal: 'amal@gmail.com',
  jaida: 'jaida@gmail.com'
};
function authScreen(message=''){
  app.className='app';
  app.innerHTML=`<section class="gate"><div class="panel">
    <h1>💌 Just Us</h1>
    <p class="muted">A private chat for two. Just your little corner of the internet.</p>
    <div style="margin:20px 0 14px;text-align:left">
      <label for="username" class="hint" style="display:block;margin:0 0 6px">Username</label>
      <input id="username" placeholder="Enter your username" maxlength="20" autocomplete="username">
      <label for="password" class="hint" style="display:block;margin:0 0 6px">Password</label>
      <input id="password" type="password" placeholder="Enter your password" autocomplete="current-password">
    </div>
    <div id="err">${esc(message)}</div>
    <button id="authBtn" class="primary" style="width:100%">Log in</button>
    <p class="hint" style="margin-top:15px">Only the two existing accounts can log in. Account creation is disabled.</p>
  </div></section>`;
  $('authBtn').onclick=authenticate;
  $('password').addEventListener('keydown',e=>{if(e.key==='Enter')authenticate()});
}
async function authenticate(){
  const btn=$('authBtn'),username=clean($('username').value),password=$('password').value;
  const email=EXISTING_USERS[username];
  if(!email)return say('err','Unknown username. Use amal or jaida.');
  if(!password)return say('err','Enter your password.');
  btn.disabled=true;say('err','Logging in…');
  try{
    const {data,error}=await sb.auth.signInWithPassword({email,password});
    if(error)throw error;
    user=data.user;
    
    await restoreRoom();
  }catch(e){
    say('err',e.message||'Login failed. Check your username and password.');
    btn.disabled=false;
  }
}
async function encrypt(text){return {iv:'direct-v1',ciphertext:text}}
async function decrypt(row){return row.iv==='direct-v1'?row.ciphertext:''}
let renderVersion=0;
async function appendMessage(r,list,key,uid){if(!list)return;const existing=list.querySelector('[data-mid="'+r.id+'"]');if(existing&&existing.dataset.revision===messageRevision(r))return;let text=await decrypt(r);if(list!==$('messages')||key!==cryptoKey)return;list.querySelector('.empty')?.remove();const el=document.createElement('div');el.dataset.mid=r.id;el.dataset.revision=messageRevision(r);el.className='bubble '+(r.sender_id===uid?'mine':'theirs');if(r.deleted_at){el.textContent='Message deleted';el.classList.add('ju-deleted')}else if(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(text)){const img=document.createElement('img');img.src=text;img.alt='Shared photo';img.onclick=()=>{$('photoFull').src=text;$('photoDialog').showModal()};el.append(img)}else if(text.startsWith('JU_CALL_V1:')){try{const c=JSON.parse(text.slice(11));if(typeof c.status!=='string'||typeof c.duration!=='string')throw Error('Invalid call record');el.classList.add('call-record');const heading=document.createElement('strong');heading.textContent=(c.video?'📹 Video call':'📞 Audio call');const detail=document.createElement('div');detail.textContent=c.status+' · '+c.duration;el.append(heading,detail)}catch{el.textContent=text}}else el.textContent=text;const tm=document.createElement('time');tm.textContent=new Date(r.created_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});if(r.edited_at&&!r.deleted_at)tm.textContent+=' · Edited';if(r.sender_id===uid)tm.textContent+=r.read_at?' · Seen':' · Sent';el.append(tm);decorateMessage(el,r,uid);if(existing&&existing.isConnected){existing.replaceWith(el);return}const near=list.scrollHeight-list.scrollTop-list.clientHeight<100;const next=[...list.children].find(n=>Number(n.dataset.mid)>Number(r.id));list.insertBefore(el,next||null);if(near||r.sender_id===uid)list.scrollTop=list.scrollHeight}
async function renderMessages(){const list=$('messages'),key=cryptoKey,uid=user.id;const {data,error}=await sb.from('ju_direct_messages').select('*').eq('room_id',roomId).order('created_at',{ascending:false}).limit(300);if(list!==$('messages')||key!==cryptoKey)return;if(error){say('status','Could not load messages');return}for(const r of data.reverse())await appendMessage(r,list,key,uid);if(!list.querySelector('.bubble'))list.innerHTML='<div class="empty">No messages yet. Say hi 💕</div>'}
const icons={phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 2.1L7.7 10a16 16 0 0 0 6.3 6.3l1.2-1.3a2 2 0 0 1 2.1-.6l3 .5a2 2 0 0 1 1.7 2z"/>',video:'<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',lock:'<rect x="4" y="11" width="16" height="11" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',habits:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 9 2 2 5-5M8 16h8"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',image:'<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',send:'<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>',heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>'};
const icon=n=>`<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`;
function chatScreen(){app.className='chat';app.innerHTML=`<header class="chathead"><div class="identity"><div class="avatar">${icon('heart')}</div><div><b>${user.email===EXISTING_USERS.amal?'Jaida':'Amal'}</b><small id="status">Connecting…</small></div></div><div class="head-actions" id="headActions"><button type="button" class="icon-btn" id="leave" aria-label="Log out" title="Log out">${icon('more')}</button></div></header><div id="messages"><div class="empty">Loading messages…</div></div><form id="composer" class="composer"><button type="button" class="attach icon-btn" id="attach" aria-label="Share photo">${icon('image')}</button><input type="file" id="photo" accept="image/*" hidden><input id="message" maxlength="2000" placeholder="Message…" autocomplete="off"><button id="send" aria-label="Send message">${icon('send')}</button></form>`;$('leave').onclick=leaveRoom;$('composer').onsubmit=sendMessage;$('attach').onclick=()=>$('photo').click();$('photo').onchange=sendPhoto;renderMessages();msgChannel=sb.channel('messages-'+roomId).on('postgres_changes',{event:'INSERT',schema:'public',table:'ju_direct_messages',filter:'room_id=eq.'+roomId},payload=>appendMessage(payload.new,$('messages'),cryptoKey,user.id)).on('postgres_changes',{event:'UPDATE',schema:'public',table:'ju_direct_messages',filter:'room_id=eq.'+roomId},payload=>{if(user)appendMessage(payload.new,$('messages'),cryptoKey,user.id)}).subscribe(status=>{if(status==='SUBSCRIBED')renderMessages()});presChannel=sb.channel('presence-'+roomId,{config:{presence:{key:user.id}}});presChannel.on('presence',{event:'sync'},()=>{const state=presChannel.presenceState();const count=Object.keys(state).length;say('status',count>1?'Active now':'Offline')}).subscribe(async status=>{if(status==='SUBSCRIBED')await presChannel.track({username:user.user_metadata?.username||'Partner',online_at:new Date().toISOString()})})}
async function sendMessage(e){e.preventDefault();const input=$('message'),btn=$('send'),text=input.value.trim();if(!text)return;btn.disabled=true;try{const enc=await encrypt(text);const {error}=await sb.from('ju_direct_messages').insert({room_id:roomId,sender_id:user.id,iv:enc.iv,ciphertext:enc.ciphertext});if(error)throw error;input.value='';await renderMessages()}catch(err){alert('Message could not be sent: '+err.message)}finally{btn.disabled=false;input.focus()}}
async function leaveRoom(){localStorage.removeItem('ju-room-'+user.id);if(msgChannel)await sb.removeChannel(msgChannel);if(presChannel)await sb.removeChannel(presChannel);msgChannel=presChannel=null;roomId=null;cryptoKey=null;const {error}=await sb.auth.signOut({scope:'local'});user=null;authScreen(error?.message||'');if(error)throw error;}
async function init(){if(!window.supabase){app.innerHTML='<p>Could not load Supabase library. Check your internet connection.</p>';return}if(SUPABASE_URL.startsWith('YOUR_')||SUPABASE_ANON_KEY.startsWith('YOUR_')){authScreen('login','Setup required: add your Supabase URL and anon key in index.html.');return}sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);const {data}=await sb.auth.getSession();if(data.session){user=data.session.user;await restoreRoom()}else authScreen()}


async function sendPhoto(e){const f=e.target.files[0];e.target.value='';if(!f)return;const key=cryptoKey,rid=roomId,uid=user.id;try{const img=await createImageBitmap(f);const scale=Math.min(1,960/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();const text=c.toDataURL('image/jpeg',.65);if(text.length>450000)throw Error('Photo too large; choose a smaller image.');if(key!==cryptoKey||rid!==roomId)return;const enc=await encrypt(text);const {error}=await sb.from('ju_direct_messages').insert({room_id:rid,sender_id:uid,...enc});if(error)throw error;if(rid===roomId)await renderMessages()}catch(err){alert(err.message)}}
const toggle=document.getElementById('modeSwitch');toggle.onclick=()=>{const notes=document.getElementById('notes');const show=notes.hidden;document.getElementById('photoDialog').close();document.activeElement?.blur();notes.hidden=!show;app.hidden=show;document.body.classList.toggle('notes-mode',show);toggle.textContent=show?'Chat':'Notes';document.title=show?'Class 12 Study Library':'Just Us — Private Chat for Two'};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);

async function restoreRoom(){
 const {data,error}=await sb.rpc('ju_direct_room_v1');
 if(error||!data){await sb.auth.signOut();user=null;authScreen(error?.message||'Direct chat setup required.');return;}
 roomId=data;roomCode='Just Us';cryptoKey={};chatScreen();
}
