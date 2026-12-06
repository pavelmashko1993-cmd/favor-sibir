(() => {
  'use strict';
  const $=(id)=>document.getElementById(id);
  const {normalizeCode,validCode,validDate,validateData,formatDate}=window.CaseTools;
  const backend=window.FavorCaseBackend;
  let profile=null,cases=[],selected=null,editingId=null,busy=false;
  const rpc=(name,args)=>backend.rpc(name,args,true);
  const status=(text,error=false)=>{ $('staff-status').textContent=text; $('staff-status').classList.toggle('error',error); };
  const draft=()=>$('event-text').value.trim().length>0;
  const today=()=>{ const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  function resetEventForm() {
    editingId=null; $('event-date').value=today(); $('event-text').value='';
    $('event-heading').textContent='Новое событие'; $('save-event').textContent='Опубликовать событие'; $('cancel-event').hidden=true;
  }
  function showLogin() {
    profile=null; cases=[]; selected=null; resetEventForm();
    $('login-panel').hidden=false; $('staff-workspace').hidden=true; $('logout').hidden=true;
    $('staff-email').textContent=''; $('staff-cases').replaceChildren(); $('staff-events').replaceChildren(); $('staff-members').replaceChildren();
    $('login-password').value='';
  }
  async function job(action,success='Сохранено.') {
    if(busy) return;
    busy=true;
    const controls=[...$('staff-workspace').querySelectorAll('button,input,textarea,select')];
    const previous=controls.map(el=>el.disabled);
    controls.forEach(el=>{el.disabled=true;});
    $('logout').disabled=true;
    status('Выполняем…');
    try { await action(); if(success!==null) status(typeof success==='function'?success():success); }
    catch(error) { status(backend.errorText(error),true); if(error.code==='42501'&&!profile) showLogin(); }
    finally { busy=false; controls.forEach((el,i)=>{el.disabled=previous[i];}); $('logout').disabled=false; }
  }
  function renderList() {
    const filter=normalizeCode($('case-filter').value);
    const archived=$('show-archive').checked;
    const rows=cases.filter(c=>c.archived===archived&&c.code.includes(filter));
    $('list-count').textContent=(archived?'В архиве: ':'В работе: ')+rows.length;
    $('staff-cases').replaceChildren();
    rows.forEach(record=>{
      const li=document.createElement('li'),button=document.createElement('button');
      button.type='button'; button.textContent=record.code;
      if(selected?.id===record.id) button.setAttribute('aria-current','true');
      const meta=document.createElement('small');
      meta.textContent='Событий: '+record.event_count+(record.demo?' · пример':''); button.append(meta);
      button.addEventListener('click',()=>chooseCase(record.id)); li.append(button); $('staff-cases').append(li);
    });
  }
  function applySaved(record) {
    selected=record;
    const summary={id:record.id,code:record.code,demo:record.demo,archived:record.archived,revision:record.revision,
      event_count:record.events.length,updated_at:new Date().toISOString()};
    cases=cases.filter(c=>c.id!==record.id); cases.unshift(summary);
    renderList(); renderDetail();
  }
  function renderDetail() {
    $('select-placeholder').hidden=!!selected; $('case-detail').hidden=!selected;
    if(!selected) return;
    $('case-heading').textContent='Дело '+selected.code; $('selected-code').value=selected.code;
    $('record-demo').checked=selected.demo===true;
    $('archive-state').textContent=selected.archived?'В архиве. События скрыты от клиента.':'Дело доступно клиенту по коду.';
    $('archive-case').textContent=selected.archived?'Вернуть из архива':'Перенести в архив';
    $('events-empty').hidden=selected.events.length>0;
    $('staff-events').replaceChildren();
    selected.events.forEach(event=>{
      const li=document.createElement('li'),date=document.createElement('time'),text=document.createElement('p');
      date.dateTime=event.date; date.textContent=formatDate(event.date); text.textContent=event.text;
      const edit=document.createElement('button'); edit.type='button'; edit.className='small-button'; edit.textContent='Изменить';
      edit.addEventListener('click',()=>{
        if(busy) return;
        if(draft()&&editingId!==event.id&&!window.confirm('В форме есть несохранённый текст. Заменить его выбранным событием?')) return;
        editingId=event.id; $('event-date').value=event.date; $('event-text').value=event.text;
        $('event-heading').textContent='Изменить событие'; $('save-event').textContent='Сохранить правку'; $('cancel-event').hidden=false; $('event-text').focus();
      });
      const remove=document.createElement('button'); remove.type='button'; remove.className='small-button'; remove.textContent='Удалить';
      remove.addEventListener('click',()=>{
        if(busy||!window.confirm('Удалить событие от '+formatDate(event.date)+'?')) return;
        const remaining=selected.events.filter(e=>e.id!==event.id);
        job(async()=>{ await saveSelected(remaining); if(editingId===event.id) resetEventForm(); },'Событие удалено.');
      });
      li.append(date,text,edit,remove); $('staff-events').append(li);
    });
  }
  async function saveSelected(events,changes={}) {
    const record=selected;
    const saved=await rpc('favor_staff_save_case',{p_id:record.id,p_revision:record.revision,p_events:events,
      p_archived:changes.archived??record.archived,p_demo:changes.demo??record.demo});
    applySaved(saved);
    return saved;
  }
  async function chooseCase(id) {
    if(busy) return;
    if(draft()&&selected?.id!==id&&!window.confirm('В форме есть несохранённый текст. Перейти к другому делу?')) return;
    await job(async()=>{ const record=await rpc('favor_staff_case',{p_id:id}); resetEventForm(); applySaved(record); },'');
  }
  async function loadList() {
    cases=await rpc('favor_staff_cases'); renderList();
  }
  async function enterWorkspace() {
    const {data,error}=await backend.client(true).auth.getUser();
    if(error||!data.user) throw error||new Error('No user');
    profile=await rpc('favor_staff_profile');
    $('staff-email').textContent=profile.email+(profile.role==='admin'?' · администратор':' · юрист');
    $('login-panel').hidden=true; $('staff-workspace').hidden=false; $('logout').hidden=false;
    $('tab-team').hidden=profile.role!=='admin';
    $('login-password').value='';
    await loadList(); renderDetail(); status('');
  }
  $('login-form').addEventListener('submit',async event=>{
    event.preventDefault(); if(busy) return;
    const email=$('login-email').value.trim(),password=$('login-password').value;
    const button=$('login-button'); button.disabled=true; button.textContent='Входим…'; busy=true; status('');
    try {
      const {error}=await backend.client(true).auth.signInWithPassword({email,password});
      if(error) throw error;
      await enterWorkspace();
    } catch(error) { status(backend.errorText(error),true); }
    finally { busy=false; button.disabled=false; button.textContent='Войти'; $('login-password').value=''; }
  });
  $('logout').addEventListener('click',async()=>{
    if(busy||(draft()&&!window.confirm('В форме есть несохранённый текст. Выйти?'))) return;
    await job(async()=>{const {error}=await backend.client(true).auth.signOut({scope:'local'}); if(error) throw error; showLogin();},'Вы вышли из раздела сотрудников.');
  });
  $('case-filter').addEventListener('input',renderList); $('show-archive').addEventListener('change',renderList);
  $('reload-list').addEventListener('click',()=>job(loadList,'Список обновлён.'));
  $('create-case').addEventListener('submit',event=>{
    event.preventDefault(); if(busy) return;
    if(draft()&&!window.confirm('В форме есть несохранённый текст. Создать другое дело?')) return;
    let code=normalizeCode($('new-code').value);
    if(!code) { code='FS-'+crypto.randomUUID().replace(/-/g,'').slice(0,5).toUpperCase()+'-'+crypto.randomUUID().replace(/-/g,'').slice(0,5).toUpperCase(); $('new-code').value=code; }
    if(!validCode(code)) {status('Код: от 6 до 32 латинских букв, цифр или дефисов.',true);return;}
    job(async()=>{
      const created=await rpc('favor_staff_create_case',{p_code:code,p_demo:false});
      resetEventForm(); $('show-archive').checked=false; $('case-filter').value=''; $('new-code').value=''; applySaved(created);
    },'Дело создано. Передайте клиенту код и добавьте первое событие.');
  });
  $('event-form').addEventListener('submit',event=>{
    event.preventDefault(); if(busy||!selected) return;
    const date=$('event-date').value,text=$('event-text').value.trim();
    if(!validDate(date)||!text||text.length>4000) {status('Укажите корректную дату и сообщение до 4000 символов.',true);return;}
    if(editingId&&!selected.events.some(e=>e.id===editingId)) {status('Выбранное событие уже удалено другим сотрудником. Скопируйте текст и добавьте его новым событием.',true);return;}
    const events=editingId?selected.events.map(e=>e.id===editingId?{...e,date,text}:e):[{id:crypto.randomUUID(),date,text},...selected.events];
    job(async()=>{await saveSelected(events);resetEventForm();},()=>selected.archived?'Сохранено. Дело находится в архиве.':'Событие сохранено. Клиент увидит его при открытии или обновлении своего дела.');
  });
  $('cancel-event').addEventListener('click',()=>{if(!busy&&(!draft()||window.confirm('Отменить несохранённую правку?'))) resetEventForm();});
  $('refresh-case').addEventListener('click',()=>{
    if(!selected||busy) return;
    const id=selected.id;
    job(async()=>{applySaved(await rpc('favor_staff_case',{p_id:id}));},()=>draft()?'Дело обновлено. Текст в форме оставлен для повторного сохранения.':'Дело обновлено.');
  });
  $('record-demo').addEventListener('change',()=>{
    if(!selected||busy) return;
    const demo=$('record-demo').checked;
    job(async()=>{try{await saveSelected(selected.events,{demo});}finally{renderDetail();}},'Пометка сохранена.');
  });
  $('archive-case').addEventListener('click',()=>{
    if(!selected||busy) return;
    const archived=!selected.archived;
    if(!window.confirm(archived?'Перенести дело в архив? Клиент перестанет видеть его по коду.':'Вернуть дело из архива и открыть клиенту просмотр событий?')) return;
    job(async()=>{await saveSelected(selected.events,{archived});$('show-archive').checked=archived;renderList();},archived?'Дело перенесено в архив.':'Дело снова доступно клиенту.');
  });
  async function copy(value,input) {
    try {await navigator.clipboard.writeText(value);status('Скопировано.');}
    catch(error) {if(input){input.focus();input.select();status('Нажмите Ctrl+C, чтобы скопировать выделенный код.');}else{window.prompt('Скопируйте ссылку:',value);}}
  }
  $('copy-code').addEventListener('click',()=>{if(selected)copy(selected.code,$('selected-code'));});
  $('copy-link').addEventListener('click',()=>{if(selected){const url=new URL('my-case.html',location.href);url.hash='code='+encodeURIComponent(selected.code);copy(url.href);}});
  $('import-file').addEventListener('change',async event=>{
    const file=event.target.files[0]; if(!file||busy)return;
    if(draft()&&!window.confirm('В форме есть несохранённый текст. Выполнить перенос дел?')){event.target.value='';return;}
    await job(async()=>{
      if(file.size>10*1024*1024)throw {code:'22023',message:'Файл больше 10 МБ.'};
      let payload;try{payload=validateData(JSON.parse(await file.text()));}catch(error){throw {code:'22023',message:error.message};}
      const result=await rpc('favor_staff_import',{p_data:payload});
      await loadList(); status('Перенесено дел: '+result.created+'. Уже существовали и сохранены без изменений: '+result.skipped+'.');
    },null); event.target.value='';
  });
  $('export-cases').addEventListener('click',()=>job(async()=>{
    const data=await rpc('favor_staff_export');
    const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download='favor-cases-'+today()+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  },'Копия дел подготовлена к скачиванию.'));
  $('tab-cases').addEventListener('click',()=>{if(busy)return;$('cases-workspace').hidden=false;$('team-workspace').hidden=true;$('tab-cases').setAttribute('aria-pressed','true');$('tab-team').setAttribute('aria-pressed','false');});
  async function loadMembers() {
    const members=await rpc('favor_staff_members'); $('staff-members').replaceChildren();
    members.forEach(member=>{
      const tr=document.createElement('tr');
      [member.email,member.role==='admin'?'Администратор':'Юрист',member.enabled?'Включён':'Отключён'].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);});
      const td=document.createElement('td'),button=document.createElement('button');button.type='button';button.className='small-button';button.textContent='Изменить';
      button.addEventListener('click',()=>{if(busy)return;$('member-email').value=member.email;$('member-role').value=member.role;$('member-enabled').checked=member.enabled;$('member-email').focus();});td.append(button);tr.append(td);$('staff-members').append(tr);
    });
  }
  $('tab-team').addEventListener('click',()=>job(async()=>{
    await loadMembers();$('cases-workspace').hidden=true;$('team-workspace').hidden=false;$('tab-cases').setAttribute('aria-pressed','false');$('tab-team').setAttribute('aria-pressed','true');
  },''));
  $('member-form').addEventListener('submit',event=>{
    event.preventDefault(); const email=$('member-email').value.trim().toLowerCase(),role=$('member-role').value,enabled=$('member-enabled').checked;
    job(async()=>{await rpc('favor_staff_set_member',{p_email:email,p_role:role,p_enabled:enabled});
      if(email===profile.email){
        try { profile=await rpc('favor_staff_profile'); } catch(error) { if(error.code==='42501'){showLogin();return;} throw error; }
        $('staff-email').textContent=profile.email+(profile.role==='admin'?' · администратор':' · юрист');
        $('tab-team').hidden=profile.role!=='admin';
        if(profile.role!=='admin'){ $('team-workspace').hidden=true;$('cases-workspace').hidden=false;$('tab-cases').setAttribute('aria-pressed','true');$('tab-team').setAttribute('aria-pressed','false'); }
      }
      if(profile?.role==='admin')await loadMembers();
    },'Доступ сохранён. Для первого входа сотруднику нужна учётная запись с этой почтой в Supabase.');
  });
  window.addEventListener('beforeunload',event=>{if(draft()){event.preventDefault();event.returnValue='';}});
  async function initialize() {
    resetEventForm();
    if(!/^https?:$/.test(location.protocol)){status('Откройте раздел сотрудников на опубликованном сайте.',true);$('login-button').disabled=true;return;}
    try {
      const client=backend.client(true);
      client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')showLogin();});
      const {data,error}=await client.auth.getSession();if(error)throw error;
      if(data.session)await enterWorkspace();
    } catch(error){status(backend.errorText(error),true);}
  }
  initialize();
})();
