function arrangeHeader(bar){
 const leave=document.getElementById('leave');
 const call=bar.querySelector('[title="Call"]');
 const menu=document.createElement('button');menu.type='button';menu.className='icon-btn';menu.title='Chat options';menu.setAttribute('aria-label','Chat options');menu.innerHTML=icon('more');
 const panel=document.createElement('dialog');panel.className='ju-panel header-menu';panel.setAttribute('aria-label','Chat options');
 const heading=document.createElement('h2');heading.textContent='Chat options';panel.append(heading);
 for(const label of ['Call history','Daily habits','Notification settings','Lock chat']){
 const b=bar.querySelector(`[title="${label}"]`);if(!b)continue;
 b.className='header-menu-item';const text=document.createElement('span');text.textContent=label;b.append(text);b.addEventListener('click',()=>panel.close(),{capture:true});panel.append(b);
 }
 const close=document.createElement('button');close.textContent='Close';close.onclick=()=>panel.close();panel.append(close);bar.append(panel);
 menu.onclick=()=>panel.showModal();bar.insertBefore(menu,leave);
 leave.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg>';
 leave.classList.add('header-exit');leave.title='Log out and open study notes';leave.setAttribute('aria-label',leave.title);
 leave.onclick=async()=>{leave.disabled=true;try{await leaveRoom();location.assign('./study.html')}catch(e){alert('Logout could not complete. Please sign in and try again.');leave.disabled=false;}};
 if(call)bar.prepend(call);
}
