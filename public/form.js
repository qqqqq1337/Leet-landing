(()=>{
  const form=document.querySelector('#leadForm');
  if(!form)return;
  const btn=form.querySelector('[type=submit]'),note=form.querySelector('[data-status]');
  const title=document.querySelector('[data-form-title]'),defaults={title:title?.innerHTML,label:btn.innerHTML};
  const fields=form.elements;
  let audit=false,busy=false;
  const trap=document.createElement('input');
  Object.assign(trap,{name:'website',type:'text',tabIndex:-1,autocomplete:'off',hidden:true});
  form.append(trap);
  form.noValidate=true;
  note.setAttribute('aria-live','polite');
  const niche=fields.niche;
  let extra;
  if(niche.tagName==='SELECT'&&[...niche.options].some(o=>o.textContent.startsWith('Інш'))){
    extra=document.createElement('input');
    Object.assign(extra,{name:'nicheDetail',type:'text',maxLength:90,placeholder:'Наприклад, мовна школа',hidden:true,disabled:true});
    extra.setAttribute('aria-label','Ваша ніша');
    extra.style.cssText='margin-top:10px;display:none';
    const wrap=niche.closest('.field,label')||niche.parentElement;
    wrap.append(extra);
    const refresh=()=>{
      const show=niche.selectedOptions[0]?.textContent.startsWith('Інш');
      extra.disabled=extra.hidden=!show;
      extra.style.display=show?'block':'none';
    };
    niche.addEventListener('change',refresh);form.addEventListener('reset',()=>setTimeout(refresh));refresh();
  }
  const hint=form.querySelector('.note'), defaultHint=hint.textContent;
  let manual=false, checkedUntil=0, checking;
  function label(){
    if(manual)btn.textContent='Підготувати повідомлення';
    else if(audit)btn.textContent='Отримати аудит';
    else btn.innerHTML=defaults.label;
    hint.textContent=manual
      ? 'Щоб звернутися до команди LEET, заповніть форму та надішліть готовий текст у Telegram.'
      : defaultHint;
  }
  function checkDelivery(){
    if(checking)return checking;
    if(Date.now()<checkedUntil)return Promise.resolve();
    checking=(async()=>{
      try{
        const reply=await fetch(form.action,{cache:'no-store',signal:AbortSignal.timeout(5200)});
        if(!reply.ok)return;
        const {delivery}=await reply.json();
        manual=['channel','permissions','settings'].includes(delivery);
        checkedUntil=Date.now()+30000;
        if(!busy)label();
      }catch{/* If the check fails, still try the regular POST. */}
      finally{checking=null}
    })();
    return checking;
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer.disconnect();checkDelivery()}
    },{rootMargin:'180px'});
    observer.observe(form);
  }
  form.addEventListener('focusin',checkDelivery);
  function draft(payload, uncertain, sourceDialog){
    const message=[payload.intent==='audit'?'Вітаю! Хочу замовити аудит ніші.':'Вітаю! Хочу записатись на консультацію.',
      'Ім’я: '+payload.name,'Telegram: '+payload.telegram,'Ніша: '+payload.niche].join('\n');
    const contact=document.createElement('a');
    contact.href='https://t.me/Max_LEET?text='+encodeURIComponent(message);
    contact.textContent='Відкрити повідомлення в Telegram ↗';
    contact.target='_blank';contact.rel='noopener noreferrer';
    status(uncertain?'Доставку не підтверджено. Можна написати менеджеру напряму.':'Текст готовий. Відкрийте Telegram і натисніть «Надіслати» в чаті з @Max_LEET.', uncertain?'error':'draft');
    note.append(contact);
    if(!sourceDialog || sourceDialog.open) note.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  function status(text,kind=''){
    note.textContent=text;note.dataset.state=kind;
    form.dataset.state=kind;
    if(kind==='success')form.dispatchEvent(new Event('lead-sent'));
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href="#apply"]');
    if(!link||busy||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const next=link.hasAttribute('data-audit');
    if(audit!==next||form.dataset.state==='success'){
      audit=next;
      if(title){if(audit)title.textContent='Замовте безкоштовний аудит ніші';else title.innerHTML=defaults.title}
      label();status('');
    }
  });
  form.addEventListener('input',event=>{
    event.target.removeAttribute('aria-invalid');
    if(!busy)status('');
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;
    const sourceDialog=form.closest('dialog');
    const data=Object.fromEntries(new FormData(form));
    const check=(field,text)=>{
      field.setAttribute('aria-invalid','true');field.focus();status(text,'error');
    };
    const name=data.name.trim(),telegram=data.telegram.trim();
    if(!name)return check(fields.name,'Вкажіть, як до вас звертатись.');
    if(!/^(?:(?:https?:\/\/)?t\.me\/|@)?[a-z][a-z0-9_]{3,31}\/?$/i.test(telegram))return check(fields.telegram,'Вкажіть ім’я користувача Telegram, наприклад @username або t.me/username.');
    if(!data.niche?.trim())return check(niche,'Виберіть або вкажіть свою нішу.');
    if(extra && !extra.disabled && !extra.value.trim())return check(extra,'Вкажіть вашу нішу.');
    const payload={name,telegram,niche:data.nicheDetail?.trim()||data.niche.trim(),intent:audit?'audit':'consult',website:data.website};
    busy=true;btn.disabled=true;btn.textContent='Перевіряємо…';form.setAttribute('aria-busy','true');status('');
    try{
      await checkDelivery();
      if(manual){draft(payload,false,sourceDialog);return}
      btn.textContent='Надсилаємо…';
      const response=await fetch(form.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
      if(response.status===503){manual=true;checkedUntil=Date.now()+30000;draft(payload,false,sourceDialog);return}
      if(response.status===429){status('Забагато спроб. Зачекайте кілька хвилин і спробуйте ще раз.','error');return}
      if(response.status===409){status('Попередня заявка ще надсилається. Зачекайте кілька секунд.','error');return}
      if(!response.ok||!(await response.json()).ok)throw Error();
      form.reset();status(audit?'Запит на аудит надіслано. Напишемо вам у Telegram.':'Заявку надіслано. Домовимось про час консультації в Telegram.','success');
    }catch{
      draft(payload,true,sourceDialog);
    }finally{busy=false;btn.disabled=false;label();form.removeAttribute('aria-busy')}
  });
})();
