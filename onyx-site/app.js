(() => {
  const $ = id => document.getElementById(id);
  const CFG = window.ONYX_CONFIG || {};
  const S = { sb:null, me:null, email:null, canWrite:false, canEdit:false, editing:false,
    members:[], works:[], services:[], supporters:[], faq:[], messages:[], staff:[], team:{}, filter:'all' };
  $('year').textContent = '© ' + new Date().getFullYear();

  // ---------- helpers
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if (attrs) for (const [k,v] of Object.entries(attrs)){
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(3)){ if (kid == null || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
    return el;
  }
  const str = v => (typeof v === 'string' ? v : (typeof v === 'number' ? String(v) : '')).trim();
  const safeUrl = u => { u = str(u); return /^https:\/\//i.test(u) ? u : null; };
  const imgUrl = safeUrl;
  const handle = u => str(u).replace(/^@/,'').replace(/[^A-Za-z0-9_.\-]/g,'');
  const digits = p => str(p).replace(/[^\d]/g,'');
  const tagsOf = v => Array.isArray(v) ? v.map(str).filter(Boolean) : str(v).split(/[,،]/).map(s=>s.trim()).filter(Boolean);
  const ts = v => v ? new Date(v).getTime() : 0;
  const byOrder = (a,b) => (a.sort_order ?? 999) - (b.sort_order ?? 999) || ts(a.created_at) - ts(b.created_at);
  function toast(msg){ const t=$('toast'); t.textContent=msg; t.hidden=false; clearTimeout(toast._t); toast._t=setTimeout(()=>t.hidden=true,2600); }
  function copyBtn(text){
    return h('button',{class:'btn sm ghost',type:'button',onclick:async e=>{
      e.stopPropagation();
      try{ await navigator.clipboard.writeText(text); toast('تم النسخ'); }
      catch{ const span=e.currentTarget.previousElementSibling; if(span){const r=document.createRange(); r.selectNodeContents(span); const sel=getSelection(); sel.removeAllRanges(); sel.addRange(r);} toast('النص محدد، انسخه يدويًا'); }
    }},'نسخ');
  }
  const stop = e => e.stopPropagation();
  function phoneRow(phone){
    const d = digits(phone); if (!d) return null;
    return h('div',{class:'contact-row'}, h('span',{class:'mono'},str(phone)), copyBtn(str(phone)),
      h('a',{class:'chip',href:'https://wa.me/'+d,target:'_blank',rel:'noopener',onclick:stop},'واتساب'));
  }
  function avatarEl(m, lg){
    const cls = 'avatar' + (lg ? ' lg' : '');
    const fallback = () => h('div',{class:cls,'aria-hidden':'true'}, str(m.name)[0] || '؟');
    const src = imgUrl(m.avatar); if (!src) return fallback();
    const img = h('img',{class:cls,src,alt:''}); img.addEventListener('error',()=>img.replaceWith(fallback())); return img;
  }
  function socialsOf(m){
    const out = [];
    const add = (cond, href, label) => { if (cond) out.push(h('a',{class:'chip',href,target:'_blank',rel:'noopener',onclick:stop},label)); };
    add(handle(m.x), 'https://x.com/'+handle(m.x), 'X');
    add(handle(m.ig), 'https://instagram.com/'+handle(m.ig), 'Instagram');
    add(handle(m.tt), 'https://tiktok.com/@'+handle(m.tt), 'TikTok');
    add(handle(m.snap), 'https://snapchat.com/add/'+handle(m.snap), 'Snapchat');
    add(handle(m.gh), 'https://github.com/'+handle(m.gh), 'GitHub');
    add(safeUrl(m.li), safeUrl(m.li), 'LinkedIn');
    add(safeUrl(m.site), safeUrl(m.site), 'الموقع');
    return out;
  }
  const memberName = id => { const m=S.members.find(x=>x.id===id); return m ? str(m.name) : null; };
  const canTouch = (coll, doc) => S.canEdit || (S.canWrite && (coll==='members'||coll==='works') && S.me && doc.created_by === S.me);
  const addAllowed = coll => (coll==='members'||coll==='works') ? S.canWrite : S.canEdit;
  function toolsFor(coll, doc, label){
    if (!S.editing || !canTouch(coll, doc)) return null;
    return h('div',{class:'card-tools'},
      h('button',{class:'btn sm',type:'button',onclick:e=>{e.stopPropagation(); openForm(coll, doc);}},'تعديل'),
      h('button',{class:'btn sm danger',type:'button',onclick:e=>{e.stopPropagation(); confirmDelete('حذف «'+(label||'العنصر')+'»؟', async ()=>{ await must(S.sb.from(coll).delete().eq('id', doc.id)); await load(coll); });}},'حذف'));
  }
  function emptyState(title, hint, coll){
    return h('div',{class:'empty'}, h('b',null,title), h('span',null,hint),
      (S.editing && addAllowed(coll)) ? h('button',{class:'btn primary',type:'button',onclick:()=>openForm(coll)},'+ أضف') : null);
  }
  async function must(p){ const { data, error } = await p; if (error) throw error; return data; }

  // ---------- schemas
  const CATS = ['تصميم','تطوير ويب','تطبيق جوال','هوية بصرية','موشن جرافيك','محتوى','ألعاب','أخرى'];
  const SCHEMA = {
    members: { title:['أضف عضو','تعديل العضو'], fields:[
      {k:'name',label:'الاسم *',req:true,max:60},
      {k:'role',label:'الدور في الفريق',max:60,ph:'مثال: مصمم واجهات'},
      {k:'avatar',label:'الصورة الشخصية',type:'image',full:true},
      {k:'bio',label:'التعريف / النبذة',type:'textarea',max:1200,full:true},
      {k:'skills',label:'المهارات (افصل بفاصلة)',max:300,full:true,ph:'Figma، React، تصوير',type:'tags'},
      {k:'city',label:'المدينة',max:40},
      {k:'joined',label:'سنة الانضمام',type:'year'},
      {k:'phone',label:'رقم الجوال',type:'tel'},
      {k:'email',label:'البريد',type:'email'},
      {k:'x',label:'X',ltr:true,max:60,ph:'username'},
      {k:'ig',label:'إنستقرام',ltr:true,max:60,ph:'username'},
      {k:'tt',label:'تيك توك',ltr:true,max:60,ph:'username'},
      {k:'snap',label:'سناب شات',ltr:true,max:60,ph:'username'},
      {k:'gh',label:'GitHub',ltr:true,max:60,ph:'username'},
      {k:'li',label:'LinkedIn (رابط)',type:'url'},
      {k:'site',label:'موقع شخصي / بورتفوليو',type:'url',full:true},
      {k:'badge',label:'شارة (مثال: المؤسس، القائد)',max:30,adminOnly:true},
      {k:'sort_order',label:'الترتيب (رقم)',type:'number',adminOnly:true},
    ]},
    works: { title:['أضف عمل','تعديل العمل'], fields:[
      {k:'title',label:'اسم العمل *',req:true,max:80,full:true},
      {k:'category',label:'التصنيف',type:'select',options:CATS},
      {k:'year',label:'السنة',type:'year'},
      {k:'image',label:'صورة العمل',type:'image',full:true},
      {k:'description',label:'وصف العمل',type:'textarea',max:1000,full:true},
      {k:'client',label:'العميل / الجهة',max:80},
      {k:'link',label:'رابط العمل',type:'url'},
      {k:'members',label:'من شارك في العمل؟',type:'members',full:true},
    ]},
    services: { title:['أضف خدمة','تعديل الخدمة'], fields:[
      {k:'title',label:'اسم الخدمة *',req:true,max:60,full:true},
      {k:'desc',label:'الوصف',type:'textarea',max:400,full:true},
      {k:'sort_order',label:'الترتيب (رقم)',type:'number'},
    ]},
    supporters: { title:['أضف داعم','تعديل الداعم'], fields:[
      {k:'name',label:'اسم الداعم *',req:true,max:60},
      {k:'tier',label:'نوع الدعم',type:'select',options:['راعي ذهبي','راعي فضي','شريك','داعم']},
      {k:'logo',label:'الشعار',type:'image',full:true},
      {k:'link',label:'الرابط',type:'url'},
      {k:'sort_order',label:'الترتيب (رقم)',type:'number'},
    ]},
    faq: { title:['أضف سؤال','تعديل السؤال'], fields:[
      {k:'q',label:'السؤال *',req:true,max:160,full:true},
      {k:'a',label:'الجواب *',req:true,type:'textarea',max:1000,full:true},
      {k:'sort_order',label:'الترتيب (رقم)',type:'number'},
    ]},
    team: { title:['معلومات الفريق','معلومات الفريق'], fields:[
      {k:'tagline',label:'الجملة التعريفية أعلى الصفحة',type:'textarea',max:240,full:true},
      {k:'about',label:'التعريف بالفريق',type:'textarea',max:2000,full:true},
      {k:'vision',label:'رؤيتنا',type:'textarea',max:500,full:true},
      {k:'supportText',label:'نص قسم الدعم',type:'textarea',max:800,full:true},
      {k:'supportLink',label:'رابط الدعم (اختياري، مثل رابط دفع أو تبرع)',type:'url',full:true},
      {k:'phone',label:'جوال الفريق',type:'tel'},
      {k:'email',label:'بريد الفريق',type:'email'},
      {k:'city',label:'المدينة',max:40},
      {k:'hours',label:'أوقات التواصل',max:60,ph:'الأحد - الخميس، 9 ص - 5 م'},
      {k:'x',label:'X الفريق',ltr:true,max:60},
      {k:'ig',label:'إنستقرام الفريق',ltr:true,max:60},
      {k:'tt',label:'تيك توك الفريق',ltr:true,max:60},
      {k:'snap',label:'سناب الفريق',ltr:true,max:60},
    ]},
  };

  // ---------- generic form
  let FORM = null;
  function openForm(coll, doc){
    const sc = SCHEMA[coll]; if (!sc) return;
    if (coll === 'team') doc = {...S.team};
    FORM = { coll, doc: doc || null, files:{}, removed:{} };
    $('genTitle').textContent = sc.title[doc ? 1 : 0];
    $('genErr').textContent = '';
    const box = $('genFields'); box.replaceChildren();
    sc.fields.forEach(f => {
      if (f.adminOnly && !S.canEdit) return;
      const id = 'gf_' + coll + '_' + f.k;
      let val = doc ? doc[f.k] : undefined;
      if (coll==='team' && !str(val)){ const map={tagline:'tagline',about:'aboutText',vision:'visionText',supportText:'supportText'}; if(map[f.k]) val=$(map[f.k]).textContent; }
      const wrap = h('div',{class:'field' + (f.full ? ' full' : '')});
      let input;
      if (f.type === 'textarea') input = h('textarea',{id,maxlength:f.max||1000,placeholder:f.ph});
      else if (f.type === 'select') input = h('select',{id}, f.options.map(o=>h('option',null,o)));
      else if (f.type === 'image'){
        input = h('input',{id,type:'file',accept:'image/png,image/jpeg,image/webp,image/gif'});
        const cur = imgUrl(val);
        const prev = h('div',{class:'imgprev'}, cur ? h('img',{src:cur,alt:''}) : null, input,
          cur ? h('button',{class:'btn sm danger',type:'button',onclick:e=>{FORM.removed[f.k]=true; e.currentTarget.parentElement.querySelector('img')?.remove(); e.currentTarget.remove();}},'إزالة الصورة') : null);
        input.addEventListener('change',()=>{ FORM.files[f.k] = input.files[0] || null; });
        wrap.append(h('label',{for:id},f.label), prev); box.append(wrap); return;
      }
      else if (f.type === 'members'){
        const sel = new Set(Array.isArray(val) ? val : []);
        if (!doc && coll==='works'){ const mine = S.members.find(m=>m.created_by && m.created_by===S.me); if (mine) sel.add(mine.id); }
        const checks = h('div',{class:'checks',id});
        if (!S.members.length) checks.append(h('span',{class:'mini'},'أضف الأعضاء أولًا عشان تربطهم بالأعمال.'));
        S.members.slice().sort(byOrder).forEach((m,j)=>{ const cb=h('input',{type:'checkbox',id:id+'_'+j,value:m.id}); cb.checked=sel.has(m.id); checks.append(h('label',{for:id+'_'+j},cb,str(m.name)||'عضو')); });
        wrap.append(h('span',{class:'lab'},f.label), checks); box.append(wrap); return;
      }
      else {
        const t = {tel:'tel',email:'email',url:'url',number:'number',year:'text'}[f.type] || 'text';
        const ltr = f.ltr || ['tel','email','url','number','year'].includes(f.type);
        input = h('input',{id,type:t,maxlength:f.max || (f.type==='url'?300:f.type==='year'?4:120),placeholder:f.ph || (f.type==='url'?'https://':f.type==='tel'?'+9665XXXXXXXX':null),class:ltr?'ltr':null,inputmode:f.type==='year'||f.type==='number'?'numeric':(f.type==='tel'?'tel':null)});
      }
      if (f.type === 'tags') input.value = tagsOf(val).join('، ');
      else if (f.type === 'select') input.value = str(val) || f.options[0];
      else input.value = str(val) || (f.type==='tel' && !doc ? '+966' : (f.type==='year' && !doc ? String(new Date().getFullYear()) : ''));
      wrap.append(h('label',{for:id},f.label), input); box.append(wrap);
    });
    openModal('formModal');
  }

  async function uploadImage(file){
    if (file.size > 10*1024*1024) throw {message:'الصورة أكبر من 10 ميجا'};
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g,'') || 'png';
    const path = `${S.me}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
    const { error } = await S.sb.storage.from('images').upload(path, file, { contentType: file.type, upsert:false });
    if (error) throw error;
    return S.sb.storage.from('images').getPublicUrl(path).data.publicUrl;
  }

  $('genForm').addEventListener('submit', async e => {
    e.preventDefault(); if (!FORM) return;
    const { coll, doc } = FORM; const sc = SCHEMA[coll];
    const body = {};
    for (const f of sc.fields){
      if (f.adminOnly && !S.canEdit) continue;
      if (f.type === 'image') continue;
      const id = 'gf_' + coll + '_' + f.k;
      if (f.type === 'members'){ const c=$(id); body[f.k] = c ? [...c.querySelectorAll('input:checked')].map(i=>i.value) : []; continue; }
      const el = $(id); if (!el) continue;
      let v = el.value.trim();
      if (f.type === 'tel' && v === '+966') v = '';
      if (f.type === 'year') v = v.replace(/[^\d]/g,'').slice(0,4);
      if (f.type === 'number'){ body[f.k] = v === '' ? null : Math.round(Number(v)) || 0; continue; }
      if (f.type === 'tags'){ body[f.k] = tagsOf(v).slice(0,20); continue; }
      if (f.req && !v){ $('genErr').textContent = 'عبّ الحقل: ' + f.label.replace(' *',''); el.focus(); return; }
      if (f.type === 'url' && v && !safeUrl(v)){ $('genErr').textContent = 'الرابط لازم يبدأ بـ https:// — ' + f.label; el.focus(); return; }
      body[f.k] = v || null;
    }
    const btn = $('genSave'); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
    try{
      for (const f of sc.fields.filter(f=>f.type==='image')){
        const file = FORM.files[f.k];
        if (file){
          try{ body[f.k] = await uploadImage(file); }
          catch(err){ $('genErr').textContent = err.message && err.message.includes('ميجا') ? err.message : 'ما قدرنا نرفع الصورة، جرّب PNG أو JPG أصغر'; return; }
        } else if (FORM.removed[f.k]) body[f.k] = null;
      }
      body.updated_at = new Date().toISOString();
      if (coll === 'team'){ await must(S.sb.from('team_info').upsert({ id:1, ...body })); await loadTeam(); }
      else {
        if (doc) await must(S.sb.from(coll).update(body).eq('id', doc.id));
        else await must(S.sb.from(coll).insert({ ...body, created_by: S.me }));
        await load(coll);
      }
      closeModal('formModal'); toast(doc ? 'تم حفظ التعديل' : 'تمت الإضافة');
    }catch(err){ console.error(err); $('genErr').textContent = errMsg(err); }
    finally{ btn.disabled = false; btn.textContent = 'حفظ'; }
  });

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-add]'); if (a){ openForm(a.dataset.add); return; }
    const ed = e.target.closest('[data-edit]'); if (ed){ openForm(ed.dataset.edit); }
  });

  // ---------- render
  function renderTeam(){
    const t = S.team;
    if (str(t.tagline)) $('tagline').textContent = t.tagline;
    if (str(t.about)) $('aboutText').textContent = t.about;
    if (str(t.vision)) $('visionText').textContent = t.vision;
    if (str(t.supportText)) $('supportText').textContent = t.supportText;
    const sl = safeUrl(t.supportLink); const slEl = $('supportLink');
    if (sl){ slEl.href = sl; slEl.target = '_blank'; slEl.rel = 'noopener'; } else { slEl.href = '#contact'; slEl.removeAttribute('target'); }
    const boxes = $('contactBoxes'); boxes.replaceChildren();
    const ph = str(t.phone), em = str(t.email);
    boxes.append(h('div',{class:'cbox'}, h('span',{class:'lbl'},'جوال الفريق'),
      ph ? [h('span',{class:'val mono'},ph), h('div',{class:'row'}, copyBtn(ph), h('a',{class:'btn sm',href:'https://wa.me/'+digits(ph),target:'_blank',rel:'noopener'},'واتساب'))]
         : h('span',{class:'val mini'},'لم يُضف رقم بعد')));
    boxes.append(h('div',{class:'cbox'}, h('span',{class:'lbl'},'البريد الإلكتروني'),
      em ? [h('span',{class:'val mono'},em), h('div',{class:'row'}, copyBtn(em), h('a',{class:'btn sm',href:'mailto:'+em},'أرسل بريد'))] : h('span',{class:'val mini'},'لم يُضف بريد بعد')));
    const soc = socialsOf(t);
    boxes.append(h('div',{class:'cbox'}, h('span',{class:'lbl'},'الموقع وأوقات التواصل'),
      h('span',{class:'val'}, (str(t.city) ? str(t.city) + '، ' : '') + 'المملكة العربية السعودية'),
      str(t.hours) ? h('span',{class:'mini'},t.hours) : null,
      soc.length ? h('div',{class:'socials'},soc) : null));
  }

  function renderServices(){
    const g = $('servicesGrid'); g.replaceChildren();
    const list = S.services.slice().sort(byOrder);
    $('stServices').textContent = list.length;
    $('services').hidden = !list.length && !S.editing;
    if (!list.length){ g.append(emptyState('ما فيه خدمات مضافة','أضف الخدمات اللي يقدمها الفريق.','services')); return; }
    list.forEach((s,i)=> g.append(h('article',{class:'service'},
      h('div',{class:'hex','aria-hidden':'true'}, String(i+1).padStart(2,'0')),
      h('h3',null,str(s.title)), str(s.desc) ? h('p',null,s.desc) : null, toolsFor('services', s, str(s.title)))));
  }

  function renderMembers(){
    const g = $('membersGrid'); g.replaceChildren();
    const list = S.members.slice().sort(byOrder);
    $('stMembers').textContent = list.length;
    if (!list.length){ g.append(emptyState('ما فيه أعضاء مضافين للحين', S.canWrite ? 'شغّل «وضع التعديل» من الزر تحت، وأضف الأعضاء بصورهم وأسمائهم.' : 'بيظهر هنا أعضاء الفريق قريبًا.','members')); return; }
    for (const m of list){
      const wc = S.works.filter(w => Array.isArray(w.members) && w.members.includes(m.id)).length;
      const skills = tagsOf(m.skills).slice(0,4);
      g.append(h('article',{class:'member',tabindex:'0',role:'button','aria-label':'ملف '+(str(m.name)||'عضو'),
          onclick:()=>openProfile(m), onkeydown:e=>{ if(e.key==='Enter') openProfile(m); }},
        str(m.badge) ? h('span',{class:'badge'},m.badge) : null,
        avatarEl(m),
        h('div',null, h('h3',null,str(m.name)||'عضو'), str(m.role) ? h('div',{class:'role'},m.role) : null),
        str(m.bio) ? h('p',{class:'bio'},m.bio) : null,
        skills.length ? h('div',{class:'tags'}, skills.map(s=>h('span',{class:'chip skill'},s))) : null,
        phoneRow(m.phone),
        h('span',{class:'mini'}, wc ? `شارك في ${wc} ${wc===1?'عمل':'أعمال'}` : 'لا أعمال مسجّلة بعد'),
        toolsFor('members', m, str(m.name))));
    }
  }

  function openProfile(m){
    const works = S.works.filter(w => Array.isArray(w.members) && w.members.includes(m.id));
    $('profileBody').replaceChildren(
      h('div',{class:'profile'},
        avatarEl(m, true),
        h('div',null,
          str(m.badge) ? h('span',{class:'pill',style:'justify-self:start'},m.badge) : null,
          h('h3',{style:'margin:0'},str(m.name)||'عضو'),
          str(m.role) ? h('div',{class:'role'},m.role) : null,
          (str(m.city) || str(m.joined)) ? h('span',{class:'mini'}, [str(m.city), str(m.joined) ? 'انضم ' + m.joined : ''].filter(Boolean).join(' · ')) : null,
          str(m.bio) ? h('p',{class:'bio full'},m.bio) : null,
          tagsOf(m.skills).length ? h('div',{class:'tags'}, tagsOf(m.skills).map(s=>h('span',{class:'chip skill'},s))) : null,
          phoneRow(m.phone),
          str(m.email) ? h('div',{class:'contact-row'}, h('span',{class:'mono'},m.email), copyBtn(m.email)) : null,
          socialsOf(m).length ? h('div',{class:'socials'}, socialsOf(m)) : null)),
      h('h3',{style:'font-size:1.1rem;margin:22px 0 10px'},'أعماله'),
      works.length ? h('div',{class:'tags'}, works.map(w=> h('a',{class:'chip',href:'#works',onclick:()=>closeModal('profileModal')}, str(w.title)))) : h('p',{class:'mini'},'لا أعمال مسجّلة بعد.'),
      h('div',{class:'modal-actions',style:'margin-top:20px'}, h('button',{class:'btn ghost',type:'button','data-close':true},'إغلاق')));
    openModal('profileModal');
  }

  function renderFilters(){
    const cats = [...new Set(S.works.map(w=>str(w.category)).filter(Boolean))];
    const f = $('filters'); f.replaceChildren();
    if (S.works.length < 2 || cats.length < 2) { S.filter='all'; return; }
    if (S.filter !== 'all' && !cats.includes(S.filter)) S.filter = 'all';
    for (const c of ['all', ...cats]) f.append(h('button',{type:'button','aria-pressed':String(S.filter===c),onclick:()=>{S.filter=c; renderFilters(); renderWorks();}}, c==='all'?'الكل':c));
  }

  function renderWorks(){
    const g = $('worksGrid'); g.replaceChildren();
    $('stWorks').textContent = S.works.length;
    if (!S.works.length){ g.append(emptyState('معرض الأعمال فاضي للحين', S.canWrite ? 'شغّل «وضع التعديل» وأضف أول مشروع.' : 'بتظهر هنا مشاريع الفريق قريبًا.','works')); return; }
    for (const w of S.works.filter(w => S.filter==='all' || str(w.category)===S.filter)){
      const thumb = h('div',{class:'thumb'}, h('span',{class:'ph','aria-hidden':'true'},'OnYx'));
      const img = imgUrl(w.image);
      if (img){ const i=h('img',{src:img,alt:'',loading:'lazy'}); i.addEventListener('error',()=>i.remove()); thumb.append(i); }
      const names = (Array.isArray(w.members)?w.members:[]).map(id=>({id,n:memberName(id)})).filter(x=>x.n);
      const link = safeUrl(w.link);
      g.append(h('article',{class:'work'}, thumb,
        h('div',{class:'body'},
          h('span',{class:'cat'}, [str(w.category), str(w.year), str(w.client)].filter(Boolean).join(' · ')),
          h('h3',null,str(w.title)||'عمل'),
          str(w.description) ? h('p',null,w.description) : null,
          names.length ? h('div',{class:'tags'}, names.map(x=>h('button',{class:'chip',type:'button',onclick:()=>{const m=S.members.find(mm=>mm.id===x.id); if(m) openProfile(m);}},x.n))) : null,
          h('div',{class:'card-tools'},
            link ? h('a',{class:'btn sm primary',href:link,target:'_blank',rel:'noopener'},'عرض العمل') : null,
            toolsFor('works', w, str(w.title))))));
    }
  }

  function renderSupporters(){
    const g = $('supportersGrid'); g.replaceChildren();
    const list = S.supporters.slice().sort(byOrder);
    if (!list.length){ g.append(h('div',{class:'empty'}, h('b',null,'كن أول داعم لنا'), h('span',null,'تواصل معنا وتظهر هنا ضمن شركائنا.'),
      S.editing && S.canEdit ? h('button',{class:'btn primary sm',type:'button',onclick:()=>openForm('supporters')},'+ أضف داعم') : null)); return; }
    for (const s of list){
      const logo = h('div',{class:'logo'}, str(s.name)[0] || '؟');
      const src = imgUrl(s.logo); if (src){ const i=h('img',{src,alt:''}); i.addEventListener('error',()=>i.remove()); logo.replaceChildren(i); }
      const link = safeUrl(s.link); const asLink = link && !S.editing;
      g.append(h(asLink ? 'a' : 'div',{class:'supporter',href:asLink?link:null,target:asLink?'_blank':null,rel:asLink?'noopener':null},
        logo, h('b',null,str(s.name)), str(s.tier) ? h('span',{class:'tier'},s.tier) : null, toolsFor('supporters', s, str(s.name))));
    }
  }

  function renderFaq(){
    const g = $('faqList'); g.replaceChildren();
    const list = S.faq.slice().sort(byOrder);
    $('faq').hidden = !list.length && !S.editing;
    if (!list.length){ g.append(emptyState('ما فيه أسئلة مضافة','أضف الأسئلة اللي تتكرر عليكم.','faq')); return; }
    for (const q of list) g.append(h('details',null, h('summary',null,str(q.q)), h('p',null,str(q.a)), toolsFor('faq', q, str(q.q))));
  }

  function renderInbox(){
    const all = S.messages.slice().sort((a,b)=>ts(b.created_at)-ts(a.created_at));
    const unread = all.filter(m=>!m.done).length;
    $('inboxCount').textContent = unread; $('inboxCount').hidden = !unread;
    const list = $('inboxList'); list.replaceChildren();
    if (!all.length){ list.append(h('p',{class:'mini'},'ما وصلت رسائل بعد. الرسائل اللي يرسلها الزوار من نموذج التواصل بتظهر هنا.')); return; }
    for (const m of all){
      list.append(h('div',{class:'msg'+(m.done?' done':'')},
        h('div',{class:'meta'}, h('span',{class:'pill'},str(m.type)||'رسالة'), h('span',null,str(m.name)), h('span',{class:'mono'},str(m.contact)), h('span',null, m.created_at ? new Date(m.created_at).toLocaleString('ar-SA') : '')),
        h('p',null,str(m.text)),
        h('div',{class:'card-tools'},
          str(m.contact) ? copyBtn(str(m.contact)) : null,
          h('button',{class:'btn sm',type:'button',onclick:async()=>{ try{ await must(S.sb.from('messages').update({done:!m.done}).eq('id',m.id)); await loadMessages(); }catch(err){ toast(errMsg(err)); } }}, m.done ? 'إرجاع كغير مقروءة' : 'تم الرد'),
          h('button',{class:'btn sm danger',type:'button',onclick:()=>confirmDelete('حذف رسالة '+(str(m.name)||'')+'؟', async()=>{ await must(S.sb.from('messages').delete().eq('id',m.id)); await loadMessages(); })},'حذف'))));
    }
  }

  function renderStaff(){
    const list = $('staffList'); list.replaceChildren();
    for (const s of S.staff){
      const self = s.email === S.email;
      list.append(h('div',{class:'msg',style:'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap'},
        h('span',{class:'mono'},s.email), h('span',{class:'pill'}, s.is_admin ? 'مدير' : 'عضو'),
        self ? h('span',{class:'mini'},'أنت') : h('button',{class:'btn sm danger',type:'button',onclick:()=>confirmDelete('إزالة صلاحية '+s.email+'؟', async()=>{ await must(S.sb.from('staff').delete().eq('email',s.email)); await loadStaff(); })},'إزالة')));
    }
  }

  function renderControls(){
    document.body.classList.toggle('editing', S.editing);
    $('adminbar').hidden = !S.me;
    $('editToggle').parentElement.hidden = !S.canWrite;
    $('inboxBtn').hidden = !S.canEdit;
    $('staffBtn').hidden = !S.canEdit;
    $('loginBtn').hidden = !!S.me;
    document.querySelectorAll('[data-edit="team"]').forEach(b=>b.hidden=!S.canEdit);
    document.querySelectorAll('[data-add]').forEach(b=>b.hidden=!addAllowed(b.dataset.add));
  }
  function renderAll(){ renderControls(); renderTeam(); renderServices(); renderMembers(); renderFilters(); renderWorks(); renderSupporters(); renderFaq(); }

  $('editToggle').addEventListener('change', e => { S.editing = e.target.checked; try{ localStorage.setItem('onyx_edit', S.editing?'1':''); }catch{} renderAll(); });
  $('inboxBtn').addEventListener('click', async () => { await loadMessages(); openModal('inboxModal'); });
  $('staffBtn').addEventListener('click', async () => { await loadStaff(); $('s_err').textContent=''; openModal('staffModal'); });
  $('staffForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('s_email').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ $('s_err').textContent='اكتب إيميل صحيح'; return; }
    try{ await must(S.sb.from('staff').upsert({ email, is_admin: $('s_admin').value==='1' })); $('s_email').value=''; $('s_err').textContent=''; await loadStaff(); toast('تمت إضافة الصلاحية'); }
    catch(err){ $('s_err').textContent = errMsg(err); }
  });

  // ---------- auth
  $('loginBtn').addEventListener('click', () => { $('l_err').textContent=''; openModal('loginModal'); });
  $('logoutBtn').addEventListener('click', async () => { await S.sb.auth.signOut(); toast('تم تسجيل الخروج'); });
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email=$('l_email').value.trim().toLowerCase(), password=$('l_pass').value;
    if (!email || password.length < 6){ $('l_err').textContent='اكتب الإيميل وكلمة مرور (6 أحرف على الأقل)'; return; }
    const { error } = await S.sb.auth.signInWithPassword({ email, password });
    if (error){ $('l_err').textContent = /confirm/i.test(error.message) ? 'أكّد إيميلك من الرسالة اللي وصلتك أول.' : 'الإيميل أو كلمة المرور غير صحيحة.'; return; }
    closeModal('loginModal'); toast('أهلًا فيك');
  });
  $('l_up').addEventListener('click', async () => {
    const email=$('l_email').value.trim().toLowerCase(), password=$('l_pass').value;
    if (!email || password.length < 6){ $('l_err').textContent='اكتب الإيميل وكلمة مرور (6 أحرف على الأقل)'; return; }
    const { data, error } = await S.sb.auth.signUp({ email, password, options:{ emailRedirectTo: location.origin + location.pathname } });
    if (error){ $('l_err').textContent = /registered/i.test(error.message) ? 'هذا الإيميل مسجّل، اختر «دخول».' : 'ما قدرنا ننشئ الحساب: ' + error.message; return; }
    if (!data.session){ $('l_err').textContent='أرسلنا لك رسالة تأكيد على الإيميل. أكّدها ثم سجّل دخول.'; return; }
    closeModal('loginModal'); toast('تم إنشاء الحساب');
  });

  async function applySession(session){
    S.me = session?.user?.id || null;
    S.email = (session?.user?.email || '').toLowerCase() || null;
    S.canWrite = false; S.canEdit = false;
    if (S.me){
      const { data } = await S.sb.from('staff').select('email,is_admin').eq('email', S.email).maybeSingle();
      if (data){ S.canWrite = true; S.canEdit = !!data.is_admin; }
      else notice('حسابك مسجّل بس ما عنده صلاحية تعديل. اطلب من مدير الفريق يضيف إيميلك.');
    }
    try{ S.editing = S.canWrite && localStorage.getItem('onyx_edit')==='1'; }catch{ S.editing=false; }
    $('editToggle').checked = S.editing;
    renderAll();
    if (S.canEdit) loadMessages();
  }

  // ---------- data
  async function load(coll){
    const { data, error } = await S.sb.from(coll).select('*');
    if (error){ console.error(error); notice('تعذّر تحميل جزء من البيانات. حدّث الصفحة لاحقًا.'); return; }
    S[coll] = data || [];
    ({ members:()=>{renderMembers(); renderWorks();}, works:()=>{renderFilters(); renderWorks(); renderMembers();},
       services:renderServices, supporters:renderSupporters, faq:renderFaq })[coll]();
  }
  async function loadTeam(){ const { data } = await S.sb.from('team_info').select('*').eq('id',1).maybeSingle(); S.team = data || {}; renderTeam(); }
  async function loadMessages(){ const { data } = await S.sb.from('messages').select('*'); S.messages = data || []; renderInbox(); }
  async function loadStaff(){ const { data } = await S.sb.from('staff').select('*').order('created_at'); S.staff = data || []; renderStaff(); }

  // ---------- contact form
  $('msgForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name=$('q_name').value.trim(), contact=$('q_contact').value.trim(), text=$('q_msg').value.trim(), type=$('q_type').value;
    if (!name || !contact || !text){ $('q_err').textContent='عبّ الاسم وطريقة التواصل والرسالة'; return; }
    if (!S.sb){ $('q_err').textContent='الموقع غير متصل بقاعدة البيانات.'; return; }
    $('q_err').textContent=''; const btn=$('q_send'); btn.disabled=true; btn.textContent='جارٍ الإرسال…';
    try{
      await must(S.sb.from('messages').insert({ name, contact, type, text }));
      $('q_msg').value=''; $('q_note').textContent='وصلت رسالتك للفريق، وبنرد عليك قريبًا.'; toast('تم إرسال الرسالة');
      if (S.canEdit) loadMessages();
    }catch(err){ $('q_err').textContent = errMsg(err); }
    finally{ btn.disabled=false; btn.textContent='إرسال'; }
  });

  // ---------- modals
  let lastFocus = null;
  function openModal(id){ lastFocus=document.activeElement; $(id).hidden=false; const f=$(id).querySelector('input,textarea,select,button'); f && f.focus(); }
  function closeModal(id){ $(id).hidden=true; lastFocus && lastFocus.focus && lastFocus.focus(); }
  document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',e=>{ if(e.target===o || e.target.closest('[data-close]')) closeModal(o.id); }));
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') document.querySelectorAll('.overlay:not([hidden])').forEach(o=>closeModal(o.id)); });
  let pendingDelete=null;
  function confirmDelete(text, fn){ $('c_text').textContent=text; pendingDelete=fn; openModal('confirmModal'); }
  $('c_yes').addEventListener('click',async()=>{
    const fn=pendingDelete; pendingDelete=null; closeModal('confirmModal'); if(!fn) return;
    try{ await fn(); toast('تم الحذف'); }catch(err){ toast(errMsg(err)); }
  });
  function errMsg(err){
    const c = err && (err.code || ''); const m = (err && err.message) || '';
    if (c === '42501' || /row-level security|permission/i.test(m)) return 'ما عندك صلاحية لهذا التعديل.';
    if (c === '23514') return 'فيه حقل أطول من المسموح أو فاضي.';
    if (/fetch|network/i.test(m)) return 'تأكد من الاتصال بالإنترنت وحاول مرة ثانية.';
    return 'ما قدرنا نحفظ: ' + (m || 'حاول مرة ثانية');
  }
  function notice(text){ const n=$('globalNotice'); n.textContent=text||''; n.hidden=!text; }

  // ---------- boot
  renderTeam();
  const configured = window.supabase && CFG.SUPABASE_URL && !/YOUR-PROJECT/.test(CFG.SUPABASE_URL) && CFG.SUPABASE_ANON_KEY && !/YOUR-ANON/.test(CFG.SUPABASE_ANON_KEY);
  if (!configured){
    renderAll();
    notice('الموقع غير مربوط بقاعدة البيانات بعد: عبّ ملف config.js ببيانات مشروع Supabase.');
    return;
  }
  S.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  renderAll();
  Promise.all(['members','works','services','supporters','faq'].map(load).concat(loadTeam()));
  S.sb.auth.getSession().then(({ data }) => applySession(data.session));
  S.sb.auth.onAuthStateChange((_ev, session) => { if ((session?.user?.id || null) !== S.me) applySession(session); });
})();
