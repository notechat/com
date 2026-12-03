// Isolated message controls; no changes to calling or habits.
function messageRevision(r){return JSON.stringify([r.edited_at||null,r.deleted_at||null,r.read_at||null,r.reactions||{}]);}
function decorateMessage(el,r,uid){
 if(r.deleted_at)return;
 const reactions=Object.values(r.reactions||{});if(reactions.length){const span=document.createElement('span');span.className='ju-reactions';span.textContent=reactions.join(' ');el.append(span)}
 const b=document.createElement('button');b.type='button';b.className='ju-message-menu';b.textContent='⋯';b.setAttribute('aria-label','Message options');b.onclick=e=>{e.stopPropagation();openMessageMenu(r,uid)};el.append(b);
 el.addEventListener('contextmenu',e=>{e.preventDefault();openMessageMenu(r,uid)});
}
async function messageAction(r,action,value=''){
 const {error}=await sb.rpc('ju_message_action_v1',{mid:r.id,action_name:action,value_text:value});if(error)throw error;
 const {data,error:err}=await sb.from('ju_direct_messages').select('*').eq('id',r.id).single();if(err)throw err;if(user)await appendMessage(data,$('messages'),cryptoKey,user.id);
}
function openMessageMenu(r,uid){
 document.getElementById('juMessageMenu')?.remove();const d=document.createElement('dialog');d.id='juMessageMenu';d.className='ju-msg-dialog';const title=document.createElement('h3');title.textContent='Message options';d.append(title);const row=document.createElement('div');row.className='ju-emoji-row';d.append(row);
 const add=(parent,label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(e){alert(e.message)}finally{b.disabled=false}};parent.append(b);return b};
 for(const emoji of ['❤️','😂','😍','😢','👍','😡'])add(row,emoji,async()=>{await messageAction(r,'react',r.reactions?.[uid]===emoji?'':emoji);d.close()});
 if(r.reactions?.[uid])add(d,'Remove reaction',async()=>{await messageAction(r,'react');d.close()});
 if(r.sender_id===uid){if(!r.ciphertext.startsWith('data:image/')&&!r.ciphertext.startsWith('JU_CALL_V1:'))add(d,'Edit message',()=>{const t=document.createElement('textarea');t.maxLength=2000;t.value=r.ciphertext;d.replaceChildren(t);add(d,'Save changes',async()=>{if(!t.value.trim())return;await messageAction(r,'edit',t.value.trim());d.close()});add(d,'Cancel',()=>d.close());t.focus()});add(d,'Delete for everyone',async()=>{if(confirm('Delete this message for both users?')){await messageAction(r,'delete');d.close()}})}
 add(d,'Close',()=>d.close());d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
}
let juSyncBusy=false;
async function syncMessageTools(){
 const list=$('messages'),uid=user?.id,rid=roomId;if(juSyncBusy||!list||!uid||!rid)return;juSyncBusy=true;
 try{const {data,error}=await sb.from('ju_direct_messages').select('id,edited_at,deleted_at,read_at,reactions').eq('room_id',rid).order('id',{ascending:false}).limit(300);if(error)return;if(list!==$('messages')||uid!==user?.id)return;
 const changed=data.filter(r=>list.querySelector('[data-mid="'+r.id+'"]')?.dataset.revision!==messageRevision(r)).map(r=>r.id);
 if(changed.length){const {data:rows,error:e}=await sb.from('ju_direct_messages').select('*').eq('room_id',rid).in('id',changed);if(!e&&list===$('messages')&&uid===user?.id)for(const r of rows)await appendMessage(r,list,cryptoKey,uid)}
 if(document.visibilityState!=='visible'||app.hidden||app.style.visibility==='hidden'||document.getElementById('juCall')||document.querySelector('dialog[open]')||list!==$('messages'))return;
 const bounds=list.getBoundingClientRect();const ids=[...list.querySelectorAll('.bubble.theirs:not(.ju-deleted)')].filter(el=>{const b=el.getBoundingClientRect();return b.bottom>Math.max(0,bounds.top)&&b.top<Math.min(innerHeight,bounds.bottom)}).map(el=>el.dataset.mid).filter(id=>data.some(r=>String(r.id)===id&&!r.read_at));
 if(ids.length)await sb.rpc('ju_mark_read_v1',{mids:ids});
 }catch(e){console.warn('Message tools sync',e)}finally{juSyncBusy=false}
}
setInterval(syncMessageTools,3000);
