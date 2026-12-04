import { api, html as h, formatDate, classForStatus } from './api.js';
import { TanoBot } from './tanobot.js';

const S={page:'login',user:null,mode:'student',authMode:'login',catalog:null,projects:[],apps:[],notifs:[],mentorApps:[],adminUsers:[],reports:null,selectedId:null,detailReturn:'opportunities',prevScroll:0,filters:{area:'Todas',query:'',recommended:false,status:'Activas',notifications:'Todas'},bot:null,projectEdit:null};
const $=selector=>document.querySelector(selector);
const allSkills=()=>Object.values(S.catalog?.skills||{}).flat();
const allInterests=()=>Object.values(S.catalog?.interests||{}).flat();
const labById=id=>S.catalog.labs.find(x=>x.id===id)||{name:'Laboratorio por confirmar'};
const fmt=v=>formatDate(v);
const badge=(label,kind='')=>`<span class="badge ${kind}">${h(label)}</span>`;
const card=(content,css='')=>`<div class="card ${css}">${content}</div>`;
const iconTitle=(name,description)=>`<div><h1>${name}</h1><p class="muted" style="margin-top:6px">${description}</p></div>`;
const options=(items,value,blank)=>`${blank?`<option value="">${h(blank)}</option>`:''}${items.map(x=>`<option value="${h(x)}" ${x===value?'selected':''}>${h(x)}</option>`).join('')}`;
const input=(id,label,value='',type='text',extra='')=>`<div class="field"><label for="${id}">${h(label)}</label><input id="${id}" name="${id}" type="${type}" value="${h(value)}" ${extra}></div>`;
const select=(id,label,opts,current,blank='')=>`<div class="field"><label for="${id}">${h(label)}</label><select id="${id}" name="${id}">${options(opts,current,blank)}</select></div>`;
const dateRemaining=d=>{const a=new Date(d+'T12:00:00'),now=new Date();a.setHours(12,0,0,0);now.setHours(12,0,0,0);return Math.max(0,Math.ceil((a-now)/86400000));};
let toastTimeout;
function toast(msg,fail=false){const el=$('#toast');el.textContent=msg;el.className='toast'+(fail?' error':'');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.add('hidden'),3800)}
function errorsafe(e){console.error(e);toast(e?.message||'Ocurrió un error',true)}
function loading(){ $('#app').innerHTML='<main class="loading"><div class="loader"></div><p>Cargando información…</p></main>'; }
async function reloadMe(){ S.user=(await api('/me')).user; }
async function reloadProjects(){S.projects=(await api('/projects')).projects;}
async function reloadApps(){S.apps=(await api('/applications')).applications;}
async function reloadNotifications(){S.notifs=(await api('/notifications')).notifications;}
async function reloadMentor(){S.mentorApps=(await api('/mentor/applications')).applications;}
async function reloadAdmin(){[S.adminUsers,S.reports]=await Promise.all([api('/admin/users').then(x=>x.users),api('/admin/reports')]);}
async function goto(page,opts={}){
  if(page==='project'){S.detailReturn=opts.from||S.page;S.prevScroll=scrollY;S.selectedId=Number(opts.id);}
  if(page==='opportunities'&&opts.recommended!==undefined)S.filters.recommended=opts.recommended;
  S.page=page;
  if(S.user && page==='opportunities' && !S.user.is_admin && !S.user.explored_at){
    await api('/progress/explored',{method:'POST'});S.user.explored_at=new Date().toISOString();
  }
  if(S.user && !opts.fromHistory){
    const params=new URLSearchParams({vista:page});
    if(page==='project')params.set('proyecto',String(S.selectedId));
    history.pushState({page,id:S.selectedId,scroll:window.scrollY},'',`/?${params}`);
  }
  if(S.user){
    if(['home','opportunities','project','labs','mentor','admin'].includes(page))await reloadProjects();
    if(['home','applications','project','mentor','admin'].includes(page))await reloadApps();
    if(['notifications','home','admin'].includes(page))await reloadNotifications();
    if(page==='mentor')await reloadMentor();
    if(page==='admin')await reloadAdmin();
  }
  render();
  if(opts.restore)window.scrollTo({top:S.prevScroll,behavior:'instant'});
  else window.scrollTo(0,0);
}
function showModal(content){$('#modal-root').innerHTML=`<div class="modal-screen" role="presentation"><div class="modal" role="dialog" aria-modal="true">${content}</div></div>`;$('#modal-root [autofocus]')?.focus();}
function closeModal(){$('#modal-root').innerHTML='';}
function modalButtons(confirmText,action,extra=''){return `<div class="modal-footer"><button class="btn secondary" data-act="close-modal">Cancelar</button><button class="btn primary" ${extra} data-act="${action}">${h(confirmText)}</button></div>`;}
function currentNav(){return S.user?.is_admin?[['admin','Panel de control'],['opportunities','Proyectos'],['labs','Laboratorios']]:S.mode==='mentor'?[['mentor','Investigador'],['opportunities','Oportunidades'],['labs','Laboratorios']]:[['home','Inicio'],['opportunities','Oportunidades'],['labs','Laboratorios'],['applications','Mis postulaciones']];}
function shell(content){const u=S.user;const nav=currentNav();const unread=S.notifs.filter(n=>!n.is_read).length; const items=nav.map(([key,name])=>`<button data-act="nav" data-page="${key}" class="${S.page===key?'active':''}">${name}</button>`).join('');
  const profilePage=u.is_admin?'admin':S.mode==='mentor'?'mentor':'profile';
  return `<header class="top"><div class="top-inner">
    <div class="brand" data-act="nav" data-page="${u.is_admin?'admin':'home'}"><span class="brand-mark">◆</span><span>InvestíGate <strong>UPCH</strong></span></div>
    <nav class="nav" aria-label="Navegación principal">${items}</nav>
    <div class="nav-extras">
      ${u.mentor_lab&&!u.is_admin?`<button class="btn small ghost" data-act="toggle-mode" title="Cambiar entre estudiante e investigador">${S.mode==='mentor'?'Modo estudiante':'Modo investigador'}</button>`:''}
      <button class="bell" aria-label="Notificaciones" data-act="nav" data-page="notifications" title="Notificaciones">🔔${unread?`<span class="dot">${unread}</span>`:''}</button>
      ${u.is_admin?`<span class="avatar" title="Administrador"><span class="avatar-icon">A</span><span class="name">Admin</span></span>`:`<button class="avatar" data-act="nav" data-page="profile" title="Mi perfil"><span class="avatar-icon">${h(u.name.slice(0,1).toUpperCase())}</span><span class="name">${h(u.name.split(' ')[0])}</span></button>`}
      <button class="btn secondary small" data-act="logout">Salir</button>
    </div></div><nav class="mobile-nav nav" aria-label="Menú móvil">${items}</nav></header>
    <main class="layout">${content}</main><div id="bot-root"></div>`;
}
function render(){const el=$('#app');if(!S.user){el.innerHTML=authHTML();return;}
  if(S.user.must_change_password){el.innerHTML=changePassHTML();return;}
  let content='';
  if(S.page==='home')content=homeHTML();
  else if(S.page==='opportunities')content=opportunitiesHTML();
  else if(S.page==='project')content=projectHTML();
  else if(S.page==='labs')content=labsHTML();
  else if(S.page==='profile')content=profileHTML();
  else if(S.page==='applications')content=applicationsHTML();
  else if(S.page==='notifications')content=notificationsHTML();
  else if(S.page==='mentor')content=mentorHTML();
  else if(S.page==='admin')content=adminHTML();
  else content=homeHTML();
  el.innerHTML=shell(content);
  renderBot();
}
function renderBot(){const root=$('#bot-root');if(root&&S.bot){root.innerHTML=S.bot.render();const chat=$('#bot-chat');if(chat)chat.scrollTop=chat.scrollHeight;}}
function authHTML(){const registering=S.authMode==='register';return `<div class="access"><section class="access-left"><div class="stack"><div class="brand" style="font-size:1.3rem"><span class="brand-mark" style="background:linear-gradient(120deg,#d9a92b,#f3d579);color:#421421">◆</span><span>InvestíGate <strong>UPCH</strong></span></div><h1>Impulsa tu vocación por la <span>investigación</span></h1><p>Explora proyectos, identifica tus intereses y participa en oportunidades de investigación en la universidad.</p></div><div class="access-foot"><div class="divider" style="background:#ffffff35"></div><small style="color:#dfcbd1">Un ecosistema de investigación formativa · Versión funcional de evaluación</small></div></section>
  <section class="access-right"><div class="access-card">${card(`<h2>${registering?'Crear cuenta estudiantil':'Iniciar sesión'}</h2><p class="muted" style="text-align:center;margin:8px 0 22px">${registering?'Los permisos de investigador se solicitan desde tu perfil.':'Accede con tus credenciales registradas.'}</p><div class="tabs" style="margin-bottom:22px"><button class="${registering?'active':''}" data-act="auth-tab" data-tab="register">Crear cuenta</button><button class="${!registering?'active':''}" data-act="auth-tab" data-tab="login">Ingresar</button></div><form id="auth-form" class="form-section">${registering?`${input('au-name','Nombre completo','','text','required minlength="2"')}${input('au-career','Carrera universitaria','','text','required')}${input('au-cycle','Ciclo académico','','text','placeholder="Ej. 6"')}`:''}${input('au-email','Correo electrónico','','email','required autocomplete="email"')}${input('au-pass','Contraseña','','password',`required minlength="${registering?10:1}" autocomplete="${registering?'new-password':'current-password'}"`)}${registering?input('au-confirm','Confirmar contraseña','','password','required minlength="10"'):''}<button class="btn primary block" type="submit">${registering?'Crear cuenta e ingresar':'Ingresar'}</button></form><p class="muted" style="font-size:.75rem;margin-top:14px">No se permite registrar administradores públicamente. Las credenciales son personales.</p>`)}</div></section></div>`;}
function changePassHTML(){return `<div class="access-right" style="min-height:100vh">${card(`<h2>Cambio de contraseña obligatorio</h2><p class="muted" style="margin:12px 0">Por seguridad, cambia la contraseña temporal del administrador antes de utilizar la plataforma.</p><form id="change-password" class="form-section">${input('old-password','Contraseña temporal','','password','required')}${input('new-password','Nueva contraseña (mínimo 10 caracteres)','','password','required minlength="10"')}${input('confirm-password','Confirmar nueva contraseña','','password','required minlength="10"')}<button class="btn primary" type="submit">Actualizar contraseña</button></form>`)} </div>`;}
function projectCard(p){const c=p.compatibility;const applied=!!p.applied_status;return `<article class="card project-card"><div class="flex-between">${badge(p.area)}${p.kind==='ejemplo'?badge('Ejemplo','gold'):''}</div><div class="grow"><h3>${h(p.title)}</h3><p>${h(p.description)}</p></div><div class="meta"><span>◷ ${p.hours} h/semana</span><span>◇ ${h(p.mode)}</span><span>◉ ${h(labById(p.lab).name)}</span></div><div class="flex-between"><span class="muted" style="font-size:.78rem">Cierre: ${fmt(p.closes_at)}</span>${applied?badge(p.applied_status,classForStatus(p.applied_status)):!p.is_open?badge('Cerrada','gray'):badge('Abierta','ok')}</div>
    ${c?`<div><div class="flex-between"><small>Afinidad orientativa</small><span class="match-score">${c.total}%</span></div><div class="match-bar"><span style="width:${c.total}%"></span></div></div>`:''}<button class="btn ${applied?'secondary':'primary'} block" data-act="project" data-id="${p.id}">Ver detalles</button></article>`;}
function topSuggestions(){return [...S.projects].filter(p=>p.is_open&&!p.applied_status).sort((a,b)=>(b.compatibility?.total||0)-(a.compatibility?.total||0));}
function routeHTML(){const u=S.user;const stages=[['Crear cuenta',true],['Completar perfil',!!u.interests.length&&!!u.skills.length&&u.hours_max!==null],['Adjuntar CV',!!u.has_cv],['Explorar oportunidades',!!u.explored_at],['Enviar primera postulación',S.apps.length>0]];return `<div class="route-steps">${stages.map(([name,done],i)=>`<div class="route-step ${done?'complete':''}"><span class="route-num">${done?'✓':i+1}</span><b style="font-size:.85rem">${h(name)}</b>${done?badge('Completado','ok'):''}</div>`).join('')}</div>`;}
function homeHTML(){const u=S.user;const ranked=topSuggestions().slice(0,3);const active=S.apps.filter(a=>!['Retirada','Rechazada','Aceptada'].includes(a.status)).length;return `<div class="hero"><h1>Hola, ${h(u.name.split(' ')[0])} 👋</h1><p>Descubre oportunidades relacionadas con tus intereses, fortalezas y disponibilidad. Tu afinidad es orientativa, nunca un criterio automático de selección.</p></div>
    <div class="grid three" style="margin-bottom:24px"><div class="stat"><span>Oportunidades disponibles</span><strong>${S.projects.filter(p=>p.is_open&&!p.applied_status).length}</strong></div><div class="stat"><span>Postulaciones en proceso</span><strong>${active}</strong></div><div class="stat"><span>Competencias registradas</span><strong>${u.skills.length}</strong></div></div>
    <div class="grid two" style="margin-bottom:26px">${card(`<h3>🧭 Mi ruta · primeros pasos</h3><p style="margin-bottom:14px">Esta guía te orienta desde el registro hasta la postulación.</p>${routeHTML()}`)}${card(`<h3>Tu perfil científico</h3><p>Registra intereses por área, días disponibles, un rango de horas y tu currículum.</p><div class="divider"></div><div class="stack-sm"><div>${badge(`${u.interests.length} intereses`)} ${badge(`${u.skills.length} competencias`)}</div><p><b>Disponibilidad:</b> ${u.hours_max==null?'Pendiente':u.hours_min+'–'+u.hours_max+' horas/semana'}</p><p><b>Currículum:</b> ${u.has_cv?h(u.cv_name):'Pendiente de adjuntar'}</p></div><div style="margin-top:17px"><button data-act="nav" data-page="profile" class="btn secondary">Completar perfil</button></div>`)}</div>
    <div class="section-head">${iconTitle('Recomendaciones para ti','No se incluyen proyectos ya postulados o retirados.')}<button class="btn secondary" data-act="recommend">Ver todas</button></div><div class="grid three">${ranked.length?ranked.map(projectCard).join(''):card('<div class="empty">No hay nuevas recomendaciones disponibles.</div>')}</div>`;}
function opportunitiesHTML(){let results=[...S.projects];const f=S.filters;
  if(f.recommended)results=results.filter(p=>p.is_open&&!p.applied_status).sort((a,b)=>(b.compatibility?.total||0)-(a.compatibility?.total||0));
  if(f.area!=='Todas')results=results.filter(p=>p.area===f.area);
  if(f.lab && f.lab!=='Todas')results=results.filter(p=>p.lab===f.lab);
  if(f.query.trim()){const q=f.query.trim().toLowerCase();results=results.filter(p=>[p.title,p.description,p.area,p.lab,p.line].some(x=>String(x).toLowerCase().includes(q)));}
  return `<div class="section-head">${iconTitle(f.recommended?'Recomendaciones personalizadas':'Explora oportunidades','Consulta proyectos, requisitos y afinidad antes de postular.')}<button class="btn secondary" data-act="toggle-recommended">${f.recommended?'Ver catálogo completo':'Solo recomendaciones'}</button></div>
  <div class="notice" style="margin-bottom:20px">Las convocatorias marcadas como «Ejemplo» proceden del prototipo original y no acreditan una oferta real de la universidad.</div>
  <div class="card" style="margin-bottom:21px"><div class="form-grid"><div class="field"><label for="project-query">Buscar proyecto o laboratorio</label><input id="project-query" value="${h(f.query)}" placeholder="Nombre, área, línea de investigación…"></div>${select('project-area','Filtrar por área',['Todas',...S.catalog.areas],f.area)}</div><div class="form-actions" style="margin-top:12px"><button data-act="apply-search" class="btn primary small">Buscar / Filtrar</button><button data-act="clear-search" class="btn secondary small">Limpiar filtros</button></div></div>
  <div class="grid three">${results.length?results.map(projectCard).join(''):card('<div class="empty">No se encontraron oportunidades con los filtros seleccionados.</div>')}</div>`;
}
function scoreHTML(c){return `<div class="card" style="margin-top:16px"><div class="flex-between"><h3>¿Por qué se recomienda esta oportunidad?</h3><span class="match-score">${c.total}%</span></div><p style="margin:0 0 13px">${h(c.disclaimer)}</p><div class="match-bar" style="margin-bottom:15px"><span style="width:${c.total}%"></span></div>
  <div class="score-grid">${[['Intereses',c.parts.intereses,35],['Habilidades',c.parts.habilidades_declaradas,20],['Horas',c.parts.horas,20],['Días',c.parts.dias,15],['Historial',c.parts.historial,10]].map(([name,score,max])=>`<div><b>${score}/${max}</b><small>${name}</small></div>`).join('')}</div>
  <div class="grid two" style="margin-top:17px"><div><b class="smalltitle">Coinciden con tu perfil</b><div class="pill-list" style="margin-top:9px">${c.matched_skills.length?c.matched_skills.map(s=>badge(s,'ok')).join(''):'Ninguna declarada'}</div></div><div><b class="smalltitle">Competencias por reforzar</b><div class="pill-list" style="margin-top:9px">${c.missing_skills.length?c.missing_skills.map(s=>badge(s,'gold')).join(''):'No faltan habilidades declaradas'}</div></div></div>
  <p class="muted" style="font-size:.78rem;margin-top:14px">${h(c.days_reason)}. ${c.incomplete.length?'Completa para una recomendación más informativa: '+h(c.incomplete.join(', '))+'.':''}</p>
  </div>`;}
function projectHTML(){const p=S.projects.find(x=>x.id===S.selectedId);if(!p)return card('<p>Proyecto no encontrado.</p>');const c=p.compatibility;const canApply=!S.user.is_admin&&p.is_open&&!p.applied_status;const ownApplication=S.apps.find(a=>a.project_id===p.id);
  return `<div style="margin-bottom:17px"><button class="btn secondary small" data-act="project-back">← Volver a ${S.detailReturn==='home'?'Inicio':'Oportunidades'}</button></div>
  <div class="hero"><div class="flex-wrap" style="margin-bottom:12px">${badge(p.area)}${p.kind==='ejemplo'?badge('Proyecto de ejemplo','gold'):badge('Convocatoria publicada','ok')}</div><h1>${h(p.title)}</h1><p>${h(labById(p.lab).name)}</p></div>
  <div class="grid two"><div class="stack">${card(`<h3>Sobre la oportunidad</h3><p>${h(p.description)}</p><div class="divider"></div><h3>Actividades principales</h3><p>${h(p.tasks)}</p><div class="divider"></div><h3>Requisitos</h3><p>${h(p.requirements)}</p><div style="margin-top:12px" class="pill-list">${p.skills.map(s=>badge(s)).join('')}</div>`)}
  ${card(`<h3>Información científica</h3><div class="stack-sm"><p><b>Línea de investigación:</b> ${h(p.line||p.area)}</p><p><b>Investigador principal:</b> ${h(p.lead_name||'No especificado')}</p><p><b>Equipo:</b> ${h(p.team||'Por confirmar')}</p><p><b>Colaboración:</b> ${h(p.scope||'Por confirmar')}</p></div>`)}</div>
  <div class="stack">${card(`<h3>Características de la convocatoria</h3><div class="stack-sm"><p>🗓️ <b>Cierre:</b> ${fmt(p.closes_at)} ${p.is_open?`(${dateRemaining(p.closes_at)} días restantes)`:'(cerrada)'}</p><p>◷ <b>Dedicación:</b> ${p.hours} horas semanales</p><p>◈ <b>Modalidad:</b> ${h(p.mode)}</p><p>📍 <b>Ubicación:</b> ${h(p.location)}</p><p>⏳ <b>Duración:</b> ${h(p.duration)}</p><p>👥 <b>Vacantes:</b> ${p.max_admitted}</p><p><b>Días presenciales:</b> ${p.mode==='Remoto'?'No requiere':p.days.length?h(p.days.join(', ')):'Aún no especificados; consultar antes de postular'}</p></div><div class="divider"></div>
    ${p.applied_status?`<div class="stack-sm">${badge('Solicitud: '+p.applied_status,classForStatus(p.applied_status))}<button class="btn secondary" data-act="nav" data-page="applications">Consultar mi postulación</button>${ownApplication&&['Enviada','En revisión','Entrevista'].includes(ownApplication.status)?`<button class="btn danger small" data-act="withdraw-confirm" data-id="${h(ownApplication.id)}">Retirar postulación</button>`:''}</div>`:
    canApply?`<button class="btn primary block" data-act="apply-confirm" data-id="${p.id}">Postular ahora</button>`:badge(S.user.is_admin?'Vista administrativa':'Convocatoria cerrada','gray')}
    ${canApply&&!S.user.has_cv?'<p class="muted" style="margin-top:9px;font-size:.76rem">Necesitas adjuntar tu CV en Mi perfil antes de enviar la postulación.</p>':''}`)}
    ${c?scoreHTML(c):''}</div></div>`;
}
function labsHTML(){return `<div class="section-head">${iconTitle('Directorio de laboratorios','Conoce las líneas generales y las oportunidades asociadas a cada laboratorio.')}</div>
  <div class="grid three">${S.catalog.labs.map(l=>card(`<div class="stack-sm"><div>${badge(l.area)}</div><h3>${h(l.name)}</h3><p>${h(l.desc)}</p><p><b>Proyectos disponibles:</b> ${S.projects.filter(p=>p.lab===l.id&&p.is_open).length}</p><button class="btn secondary small" data-act="lab-filter" data-lab="${h(l.id)}">Explorar proyectos asociados</button></div>`)).join('')}</div>`;}
function checksForGroups(groups,selected,name){return Object.entries(groups).map(([section,items])=>`<section><h3 class="group-title">${h(section)}</h3><div class="check-grid">${items.map(item=>`<label class="check-item"><input type="checkbox" name="${name}" value="${h(item)}" ${selected.includes(item)?'checked':''}><span>${h(item)}</span></label>`).join('')}</div></section>`).join('');}
function profileHTML(){const u=S.user;return `<div class="section-head">${iconTitle('Mi perfil académico','Completa tu experiencia, competencias y disponibilidad de forma precisa.')}</div>
  <form id="profile-form" class="stack">${card(`<h3>Información académica</h3><div class="form-grid">${input('pf-name','Nombre completo',u.name,'text','required')}${input('pf-career','Carrera universitaria',u.career)}${input('pf-cycle','Ciclo académico',u.cycle)}${input('pf-country','País de procedencia',u.country||'')}</div><div class="field" style="margin-top:15px"><label for="pf-bio">Presentación breve</label><textarea id="pf-bio" maxlength="1200">${h(u.bio||'')}</textarea></div>`)}
    ${card(`<h3>Intereses de investigación</h3><p>Selecciona las líneas en las que deseas participar.</p><div class="field" style="margin-top:14px"><label for="interest-search">Buscar interés</label><input type="search" id="interest-search" placeholder="Filtrar intereses por nombre…"></div><div id="interest-options">${checksForGroups(S.catalog.interests,u.interests,'interest')}</div>`)}
    ${card(`<h3>Competencias y herramientas</h3><p>Declara únicamente habilidades que realmente posees. Estas selecciones no acreditan tu nivel de dominio.</p><div class="field" style="margin-top:14px"><label for="skill-search">Buscar competencia</label><input type="search" id="skill-search" placeholder="Filtrar competencias por nombre…"></div><div id="skill-options">${checksForGroups(S.catalog.skills,u.skills,'skill')}</div>`)}
    ${card(`<h3>Disponibilidad</h3><p>Registra rangos de horas y días para mejorar las recomendaciones de oportunidades presenciales o híbridas.</p><div class="form-grid" style="margin:15px 0"><div class="field"><label for="pf-hours-min">Mínimo de horas semanales</label><input id="pf-hours-min" type="number" min="0" max="80" value="${u.hours_min??''}" placeholder="Sin definir"></div><div class="field"><label for="pf-hours-max">Máximo de horas semanales</label><input id="pf-hours-max" type="number" min="0" max="80" value="${u.hours_max??''}" placeholder="Sin definir"></div></div><div class="check-grid">${S.catalog.days.map(day=>`<label class="check-item"><input type="checkbox" name="weekday" value="${h(day)}" ${u.days.includes(day)?'checked':''}>${h(day)}</label>`).join('')}</div>`)}
    ${card(`<h3>Currículum vitae</h3><p>PDF, DOC o DOCX, máximo 10 MB. El archivo se almacena de forma privada en el servidor.</p><div class="panel" style="margin:13px 0">${u.has_cv?`<div class="flex-between"><div><b>📄 ${h(u.cv_name)}</b><p>${Math.ceil((u.cv_size||0)/1024)} KB</p></div><div class="flex-wrap"><a class="btn secondary small" href="/api/profile/cv" target="_blank" rel="noopener">Ver CV</a><button class="btn danger small" type="button" data-act="delete-cv">Quitar</button></div></div>`:'Todavía no adjuntaste un archivo.'}</div><div class="field"><label for="cv-file">Seleccionar un CV</label><input id="cv-file" type="file" accept=".pdf,.doc,.docx"></div><button class="btn secondary small" data-act="upload-cv" type="button" style="margin-top:13px">Adjuntar CV</button>`)}
    ${!u.mentor_lab?card(`<h3>Solicitar funciones de investigador</h3><p>Un estudiante puede solicitar acceso como investigador sin crear una cuenta adicional. La solicitud deberá ser aprobada por el administrador.</p>${u.mentor_request_lab?`<div style="margin-top:12px">${badge('Solicitud pendiente: '+labById(u.mentor_request_lab).name,'gold')}</div>`:`<div class="form-grid" style="margin-top:15px"><div class="field"><label for="request-lab">Laboratorio</label><select id="request-lab">${S.catalog.labs.map(x=>`<option value="${h(x.id)}">${h(x.name)}</option>`).join('')}</select></div><div class="field" style="justify-content:end"><button type="button" class="btn secondary" data-act="request-mentor">Solicitar autorización</button></div></div>`}`):card(`<h3>Acceso investigador habilitado</h3><p>Laboratorio: ${h(labById(u.mentor_lab).name)}. Puedes alternar ambos modos desde la cabecera.`)}
    <div class="bottom-bar"><button type="submit" class="btn primary">Guardar cambios del perfil</button></div></form>`;}
function applicationTimeline(a){const stage=['Enviada','En revisión','Entrevista'];let pos=stage.indexOf(a.status);if(['Aceptada','Rechazada'].includes(a.status))pos=3;const steps=[...stage,a.status==='Rechazada'?'Rechazada':a.status==='Retirada'?'Retirada':'Aceptada'];return `<div class="timeline">${steps.map((label,i)=>`<div class="step ${i<pos?'done':i===pos?'active':''}"><span>${h(label)}</span></div>`).join('')}</div>`;}
function applicationItem(a,mentorView=false){const p=a.project;const s=a.student;const canWithdraw=!mentorView&&['Enviada','En revisión','Entrevista'].includes(a.status);const steps={'Enviada':['En revisión','Rechazada'],'En revisión':['Entrevista','Rechazada'],'Entrevista':['Aceptada','Rechazada']}[a.status]||[];
  return `<details class="accordion"><summary><div><b>${h(p?.title||'Proyecto')}</b><div class="muted" style="font-size:.76rem;margin-top:5px">${mentorView?`Estudiante: ${h(s?.name||'')}`:`Enviada: ${fmt(a.created_at)}`} · ${h(labById(p?.lab).name)}</div></div>${badge(a.status,classForStatus(a.status))}</summary>
  <div class="accordion-body">${applicationTimeline(a)}<div class="grid two"><div><h3>Historial</h3>${a.history.map(x=>`<div class="list-row"><b>${h(x.status)}</b><small> · ${fmt(x.date)}</small></div>`).join('')}${a.reason?`<p><b>Motivo de retiro:</b> ${h(a.reason)}</p>`:''}</div><div><h3>Información de solicitud</h3><p><b>Línea:</b> ${h(p?.line||p?.area||'')}</p><p><b>Modalidad:</b> ${h(p?.mode||'')}</p><p><b>Cierre:</b> ${fmt(p?.closes_at)}</p>${mentorView?`<p><b>Contacto:</b> ${h(s?.email||'')}</p>${s?.has_cv?`<a class="btn secondary small" href="/api/mentor/applications/${h(a.id)}/cv" target="_blank" rel="noopener">Consultar CV</a>`:''}`:''}</div></div>
  <div class="form-actions" style="margin-top:17px">${canWithdraw?`<button class="btn danger small" data-act="withdraw-confirm" data-id="${h(a.id)}">Retirar postulación</button>`:''}${mentorView?steps.map(step=>`<button class="btn ${step==='Rechazada'?'danger':'primary'} small" data-act="mentor-status-confirm" data-id="${h(a.id)}" data-status="${h(step)}">${h(step)}</button>`).join(''):''}</div></div></details>`;}
function applicationsHTML(){const f=S.filters.status;const apps=S.apps.filter(a=>f==='Todas'||(f==='Activas'?!['Aceptada','Rechazada','Retirada'].includes(a.status):f==='Histórico'?['Aceptada','Rechazada','Retirada'].includes(a.status):a.status===f));return `<div class="section-head">${iconTitle('Mis postulaciones','Consulta tus solicitudes, su estado y las acciones registradas.')}</div><div class="card" style="margin-bottom:16px"><div class="field"><label for="apps-filter">Filtrar postulaciones</label><select id="apps-filter">${options(['Activas','Todas','Enviada','En revisión','Entrevista','Aceptada','Rechazada','Retirada','Histórico'],f)}</select></div></div><div class="stack">${apps.length?apps.map(a=>applicationItem(a)).join(''):`${card('<div class="empty">No hay solicitudes en este filtro.</div>')}`}</div>`;}
function notificationsHTML(){const f=S.filters.notifications;const list=S.notifs.filter(n=>f==='Todas'||!n.is_read);return `<div class="section-head">${iconTitle('Notificaciones','Avisos importantes sobre entrevistas, decisiones y acciones administrativas.')}<button class="btn secondary" data-act="notifications-read-all">Marcar todas como leídas</button></div><div class="card"><div class="field" style="margin-bottom:15px"><label for="notif-filter">Filtrar</label><select id="notif-filter">${options(['Todas','No leídas'],f)}</select></div>${list.length?list.map(n=>`<div class="list-row flex-between"><div><b>${h(n.title)}</b>${!n.is_read?badge('Nueva','gold'):''}<p>${h(n.body)}</p><small>${fmt(n.created_at)}</small></div>${!n.is_read?`<button class="btn secondary small" data-act="notif-read" data-id="${h(n.id)}">Leída</button>`:''}</div>`).join(''):'<div class="empty">No hay notificaciones en este filtro.</div>'}</div>`;}
function mentorHTML(){const own=S.projects.filter(p=>p.lab===S.user.mentor_lab);return `<div class="section-head">${iconTitle('Panel de investigador','Gestiona proyectos y evalúa solicitudes del laboratorio autorizado.')}<button class="btn primary" data-act="project-form-new">+ Publicar proyecto</button></div>
  <div class="grid two" style="margin-bottom:24px"><div class="stat"><span>Proyectos de mi laboratorio</span><strong>${own.length}</strong></div><div class="stat"><span>Postulaciones recibidas</span><strong>${S.mentorApps.length}</strong></div></div>
  ${card(`<h3>Mis proyectos</h3><div class="stack">${own.map(p=>`<div class="list-row flex-between"><div><b>${h(p.title)}</b><p>${h(p.area)} · ${h(p.mode)} · ${fmt(p.closes_at)}</p></div><button class="btn secondary small" data-act="project-form-edit" data-id="${p.id}">Editar detalles</button></div>`).join('')||'<p>No hay proyectos registrados.</p>'}</div>`)}
  <div style="height:22px"></div><h2 style="margin-bottom:14px">Solicitudes recibidas</h2><div class="stack">${S.mentorApps.length?S.mentorApps.map(a=>applicationItem(a,true)).join(''):card('<div class="empty">Aún no hay postulaciones para este laboratorio.</div>')}</div>`;}
function reportHTML(){const r=S.reports;return `<div class="grid three" style="margin:17px 0"><div class="stat"><span>Usuarios registrados (sin admin)</span><strong>${r.users}</strong></div><div class="stat"><span>Proyectos del catálogo</span><strong>${r.projects}</strong></div><div class="stat"><span>Solicitudes registradas</span><strong>${Object.values(r.applications).reduce((a,b)=>a+b,0)}</strong></div></div>
  <div class="grid two">${card(`<h3>Estados de postulaciones</h3>${Object.keys(r.applications).length?Object.entries(r.applications).map(([key,count])=>`<div class="list-row flex-between"><span>${badge(key,classForStatus(key))}</span><b>${count}</b></div>`).join(''):'<p>Aún no hay postulaciones.</p>'}`)}${card(`<h3>Motivos de retiro</h3><p>Estadísticas agregadas basadas en respuestas opcionales.</p>${r.withdrawal_reasons.length?r.withdrawal_reasons.map(x=>`<div class="list-row flex-between"><span>${h(x.reason)}</span><b>${x.n}</b></div>`).join(''):'<div class="empty">No hay retiros con motivo registrado.</div>'}`)}</div>`;}
function adminHTML(){const u=S.adminUsers;return `<div class="section-head">${iconTitle('Administración general','Gestión institucional, autorizaciones y seguimiento de actividad.')}
    <button class="btn primary" data-act="project-form-new">+ Publicar proyecto</button></div>
    ${reportHTML()}
    <h2 style="margin:27px 0 15px">Solicitudes de funciones de investigador</h2>
    <div class="card">${u.filter(x=>x.mentor_request_lab).length?u.filter(x=>x.mentor_request_lab).map(x=>`<div class="list-row flex-between"><div><b>${h(x.name)}</b><p>${h(x.email)} · ${h(labById(x.mentor_request_lab).name)}</p></div><div class="flex-wrap"><button class="btn primary small" data-act="admin-approve" data-id="${h(x.id)}">Aprobar</button><button class="btn danger small" data-act="admin-reject" data-id="${h(x.id)}">Rechazar</button></div></div>`).join(''):'<p>No existen solicitudes pendientes.</p>'}</div>
    <h2 style="margin:27px 0 15px">Cuentas registradas</h2>
    <div class="card table-wrap"><table class="table"><thead><tr><th>Usuario</th><th>Correo</th><th>Permisos</th><th>Fecha</th></tr></thead><tbody>${u.map(x=>`<tr><td>${h(x.name)}</td><td>${h(x.email)}</td><td>${x.is_admin?badge('Administrador'):x.mentor_lab?badge('Estudiante + investigador','ok'):badge('Estudiante')}</td><td>${fmt(x.created_at)}</td></tr>`).join('')}</tbody></table></div>
    <h2 style="margin:27px 0 15px">Catálogo de proyectos</h2><div class="card">${S.projects.map(p=>`<div class="list-row flex-between"><div><b>${h(p.title)}</b><p>${h(p.area)} · ${badge(p.kind==='ejemplo'?'Ejemplo':'Publicada',p.kind==='ejemplo'?'gold':'ok')}</p></div><button class="btn secondary small" data-act="project-form-edit" data-id="${p.id}">Editar</button></div>`).join('')}</div>`;}
function projectFormHTML(project){const p=project||{title:'',lab:S.user.mentor_lab||S.catalog.labs[0].id,area:S.catalog.areas[0],line:'',skills:[],hours:8,days:[],mode:'Híbrido',description:'',tasks:'',requirements:'',duration:'',location:'',max_admitted:2,closes_at:'',lead_name:'',team:'',scope:''};
  return `<h2>${project?'Editar proyecto':'Publicar nueva oportunidad'}</h2><p>Publica datos completos de modalidad, línea científica, días presenciales y requisitos.</p><form id="project-form" class="form-section" style="margin-top:17px" data-project-id="${project?.id||''}">
    ${input('pr-title','Título del proyecto',p.title,'text','required minlength="6"')}
    <div class="form-grid"><div class="field"><label for="pr-lab">Laboratorio</label><select id="pr-lab">${S.catalog.labs.map(l=>`<option value="${h(l.id)}" ${l.id===p.lab?'selected':''}>${h(l.name)}</option>`).join('')}</select></div>${select('pr-area','Área de investigación',S.catalog.areas,p.area)}</div>
    ${input('pr-line','Línea de investigación',p.line,'text','required')}
    <div class="form-grid">${select('pr-mode','Modalidad',['Híbrido','Presencial','Remoto'],p.mode)}${input('pr-hours','Horas semanales',p.hours,'number','required min="1" max="80"')}</div>
    <div class="field"><label>Días de asistencia presencial (obligatorios para Híbrido/Presencial)</label><div class="check-grid">${S.catalog.days.map(x=>`<label class="check-item"><input type="checkbox" name="project-day" value="${h(x)}" ${p.days.includes(x)?'checked':''}>${h(x)}</label>`).join('')}</div></div>
    <div class="field"><label>Competencias requeridas</label><div class="check-grid">${allSkills().map(x=>`<label class="check-item"><input type="checkbox" name="project-skill" value="${h(x)}" ${p.skills.includes(x)?'checked':''}>${h(x)}</label>`).join('')}</div></div>
    <div class="field"><label for="pr-desc">Descripción</label><textarea id="pr-desc" required minlength="15">${h(p.description)}</textarea></div>
    <div class="field"><label for="pr-tasks">Actividades principales</label><textarea id="pr-tasks" required minlength="10">${h(p.tasks)}</textarea></div>
    <div class="field"><label for="pr-req">Requisitos</label><textarea id="pr-req" required>${h(p.requirements)}</textarea></div>
    <div class="form-grid">${input('pr-duration','Duración estimada',p.duration,'text','required')}${input('pr-location','Lugar',p.location,'text','required')}${input('pr-max','Vacantes',p.max_admitted,'number','required min="1"')}${input('pr-closes','Fecha de cierre',p.closes_at,'date','required')}</div>
    <div class="form-grid">${input('pr-lead','Investigador responsable',p.lead_name)}${input('pr-scope','Alcance / colaboración',p.scope)}</div>
    <div class="field"><label for="pr-team">Equipo de investigación</label><textarea id="pr-team">${h(p.team)}</textarea></div>
    <div class="modal-footer"><button type="button" class="btn secondary" data-act="close-modal">Cancelar</button><button class="btn primary" type="submit">${project?'Guardar cambios':'Publicar proyecto'}</button></div></form>`;
}
function getFormValue(id){return $('#'+id)?.value?.trim()||'';}
function checked(name){return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(x=>x.value);}
async function handleAuth(){const registering=S.authMode==='register';const pass=getFormValue('au-pass');if(registering&&pass!==getFormValue('au-confirm'))throw new Error('Las contraseñas no coinciden');const data=registering?{name:getFormValue('au-name'),career:getFormValue('au-career'),cycle:getFormValue('au-cycle'),email:getFormValue('au-email'),password:pass}:{email:getFormValue('au-email'),password:pass};
  const r=await api('/auth/'+(registering?'register':'login'),{method:'POST',data});S.user=r.user;S.mode='student';S.bot=new TanoBot(S,{renderBot,goto,reloadProjects});
  if(S.user.must_change_password){render();return;}
  await goto(S.user.is_admin?'admin':'home');toast(`Bienvenido, ${S.user.name.split(' ')[0]}`);
}
async function saveProfile(){const min=getFormValue('pf-hours-min'),max=getFormValue('pf-hours-max');if((!min)!==(!max))throw new Error('Indica ambos extremos del rango o deja ambos campos vacíos');const data={name:getFormValue('pf-name'),career:getFormValue('pf-career'),cycle:getFormValue('pf-cycle'),country:getFormValue('pf-country'),bio:getFormValue('pf-bio'),interests:checked('interest'),skills:checked('skill'),hours_min:min===''?null:Number(min),hours_max:max===''?null:Number(max),days:checked('weekday')};const result=await api('/profile',{method:'PATCH',data});S.user=result.user;await reloadProjects();render();toast('Perfil guardado y recomendaciones recalculadas');}
async function saveProject(){const id=$('#project-form')?.dataset.projectId;const payload={title:getFormValue('pr-title'),lab:getFormValue('pr-lab'),area:getFormValue('pr-area'),line:getFormValue('pr-line'),skills:checked('project-skill'),days:checked('project-day'),hours:Number(getFormValue('pr-hours')),mode:getFormValue('pr-mode'),description:getFormValue('pr-desc'),tasks:getFormValue('pr-tasks'),requirements:getFormValue('pr-req'),duration:getFormValue('pr-duration'),location:getFormValue('pr-location'),max_admitted:Number(getFormValue('pr-max')),closes_at:getFormValue('pr-closes'),lead_name:getFormValue('pr-lead'),team:getFormValue('pr-team'),scope:getFormValue('pr-scope')};
  await api('/mentor/projects'+(id?'/'+id:''),{method:id?'PATCH':'POST',data:payload});closeModal();toast(id?'Proyecto actualizado':'Proyecto publicado');await goto(S.user.is_admin?'admin':'mentor');}
function confirmApply(id){const p=S.projects.find(x=>x.id===id);if(!p)return;if(!S.user.has_cv){showModal(`<h2>Debes adjuntar tu CV</h2><p>Registra tu currículum desde «Mi perfil» antes de enviar una solicitud.</p><div class="modal-footer"><button class="btn secondary" data-act="close-modal">Cancelar</button><button class="btn primary" data-act="nav" data-page="profile">Ir a mi perfil</button></div>`);return;}
  showModal(`<h2>Confirmar postulación</h2><p>¿Deseas postular al proyecto <b>${h(p.title)}</b>? Revisa requisitos, modalidad y horarios presenciales antes de confirmar.</p><p style="margin-top:12px">Solo se permite una postulación a esta convocatoria, incluso si posteriormente decides retirarla.</p>${modalButtons('Sí, enviar solicitud','apply-send',`data-id="${id}"`)}`);}
function confirmWithdraw(id){showModal(`<h2>Retirar postulación</h2><p>Esta acción finalizará la solicitud. No podrás volver a postular a esta misma convocatoria.</p><div class="field" style="margin-top:16px"><label for="withdraw-reason">Motivo (opcional)</label><select id="withdraw-reason"><option value="">Prefiero no responder</option><option>No cumplo con las competencias</option><option>No tengo disponibilidad horaria</option><option>No puedo asistir los días presenciales</option><option>El proyecto no coincide con mis intereses</option><option>Otro motivo</option></select></div>${modalButtons('Confirmar retiro','withdraw-send',`data-id="${h(id)}"`)}`);}
function confirmMentorStatus(id,status){showModal(`<h2>Confirmar cambio de estado</h2><p>¿Deseas cambiar la solicitud al estado <b>${h(status)}</b>? ${['Entrevista','Aceptada','Rechazada'].includes(status)?'Se enviará una notificación importante al estudiante.':''}</p>${modalButtons('Confirmar estado','mentor-status-send',`data-id="${h(id)}" data-status="${h(status)}"`)}`);}
async function handleAction(button){const act=button.dataset.act,id=button.dataset.id,page=button.dataset.page;
  if(act==='close-modal'){closeModal();return;}
  if(act==='nav'){closeModal();await goto(page);return;}
  if(act==='logout'){await api('/auth/logout',{method:'POST'});S.user=null;S.bot=null;S.authMode='login';S.page='login';render();toast('Sesión cerrada');return;}
  if(act==='auth-tab'){S.authMode=button.dataset.tab;render();return;}
  if(act==='toggle-mode'){S.mode=S.mode==='student'?'mentor':'student';await goto(S.mode==='mentor'?'mentor':'home');return;}
  if(act==='recommend'){await goto('opportunities',{recommended:true});return;}
  if(act==='toggle-recommended'){S.filters.recommended=!S.filters.recommended;render();return;}
  if(act==='clear-search'){S.filters.query='';S.filters.area='Todas';S.filters.lab='Todas';render();return;}
  if(act==='apply-search'){S.filters.query=getFormValue('project-query');S.filters.area=getFormValue('project-area')||'Todas';render();return;}
  if(act==='project'){await goto('project',{id,from:S.page});return;}
  if(act==='project-back'){const origin=S.detailReturn;await goto(origin,{restore:true});return;}
  if(act==='lab-filter'){S.filters.query='';S.filters.lab=button.dataset.lab;S.filters.area='Todas';S.filters.recommended=false;await goto('opportunities');return;}
  if(act==='upload-cv'){const file=$('#cv-file')?.files?.[0];if(!file)throw new Error('Selecciona un archivo para adjuntar');if(file.size>10*1024*1024)throw new Error('El archivo excede 10 MB');S.user=(await api('/profile/cv',{method:'POST',file})).user;render();toast('CV almacenado correctamente');return;}
  if(act==='delete-cv'){showModal(`<h2>Quitar CV</h2><p>¿Quieres eliminar el archivo adjunto a tu perfil?</p>${modalButtons('Eliminar archivo','delete-cv-confirm')}`);return;}
  if(act==='delete-cv-confirm'){await api('/profile/cv',{method:'DELETE'});closeModal();await reloadMe();render();toast('CV eliminado');return;}
  if(act==='request-mentor'){await api('/mentor/request',{method:'POST',data:{lab_id:getFormValue('request-lab')}});await reloadMe();render();toast('Solicitud enviada a administración');return;}
  if(act==='apply-confirm'){confirmApply(Number(id));return;}
  if(act==='apply-send'){await api('/applications',{method:'POST',data:{project_id:Number(id)}});closeModal();toast('Postulación registrada correctamente');await goto('applications');return;}
  if(act==='withdraw-confirm'){confirmWithdraw(id);return;}
  if(act==='withdraw-send'){await api('/applications/'+id+'/withdraw',{method:'POST',data:{reason:getFormValue('withdraw-reason')}});closeModal();await reloadProjects();toast('Postulación retirada');await goto('applications');return;}
  if(act==='mentor-status-confirm'){confirmMentorStatus(id,button.dataset.status);return;}
  if(act==='mentor-status-send'){await api('/mentor/applications/'+id+'/status',{method:'POST',data:{status:button.dataset.status}});closeModal();toast('Estado actualizado');await goto('mentor');return;}
  if(act==='notifications-read-all'){await api('/notifications/read-all',{method:'POST'});await reloadNotifications();render();toast('Notificaciones marcadas como leídas');return;}
  if(act==='notif-read'){await api('/notifications/'+id+'/read',{method:'POST'});await reloadNotifications();render();return;}
  if(act==='admin-approve'||act==='admin-reject'){await api('/admin/mentor/'+id+'/'+(act==='admin-approve'?'approve':'reject'),{method:'POST'});toast('Solicitud revisada');await goto('admin');return;}
  if(act==='project-form-new'||act==='project-form-edit'){const project=act==='project-form-edit'?S.projects.find(p=>p.id===Number(id)):null;showModal(projectFormHTML(project));return;}
  if(act?.startsWith('bot-')){await S.bot.act(act);return;}
}
async function handleSubmit(form){if(form.id==='auth-form'){await handleAuth();return;}
  if(form.id==='change-password'){const next=getFormValue('new-password');if(next!==getFormValue('confirm-password'))throw new Error('Las contraseñas nuevas no coinciden');await api('/auth/change-password',{method:'POST',data:{old_password:getFormValue('old-password'),new_password:next}});await reloadMe();await goto('admin');toast('Contraseña actualizada');return;}
  if(form.id==='profile-form'){await saveProfile();return;}
  if(form.id==='project-form'){await saveProject();return;}
}
// Delegación de eventos para que la navegación y los modales no pierdan acciones.
document.addEventListener('click',e=>{const button=e.target.closest('[data-act]');if(!button)return;e.preventDefault();handleAction(button).catch(errorsafe)});
document.addEventListener('submit',e=>{if(!e.target?.id)return;e.preventDefault();handleSubmit(e.target).catch(errorsafe)});
document.addEventListener('change',e=>{const id=e.target.id;
  if(id==='apps-filter'){S.filters.status=e.target.value;render();}
  if(id==='notif-filter'){S.filters.notifications=e.target.value;render();}
});
document.addEventListener('input',e=>{
  if(['interest-search','skill-search'].includes(e.target.id)){
    const list=$('#'+(e.target.id==='interest-search'?'interest-options':'skill-options'));
    if(!list)return;
    const query=e.target.value.toLowerCase().trim();
    list.querySelectorAll('.check-item').forEach(row=>row.style.display=row.textContent.toLowerCase().includes(query)?'':'none');
  }
});
window.addEventListener('popstate',event=>{if(!S.user)return;const prev=event.state;if(prev&&prev.page){if(prev.page==='project'&&prev.id)S.selectedId=Number(prev.id);goto(prev.page,{fromHistory:true,restore:true}).catch(errorsafe);}else goto(S.user.is_admin?'admin':'home',{fromHistory:true}).catch(errorsafe);});
document.addEventListener('auth-expired',()=>{if(S.user){S.user=null;S.bot=null;S.page='login';render();toast('La sesión venció, vuelve a iniciar sesión',true);}});
async function boot(){loading();try{S.catalog=await api('/catalog');try{S.user=(await api('/me')).user;}catch{S.user=null;}
  S.bot=new TanoBot(S,{renderBot,goto,reloadProjects});
  if(S.user&&!S.user.must_change_password){const params=new URLSearchParams(location.search);const wanted=params.get('vista');const valid=['home','opportunities','project','labs','profile','applications','notifications','mentor','admin'];if(wanted==='project'&&params.get('proyecto'))S.selectedId=Number(params.get('proyecto'));await goto(valid.includes(wanted)?wanted:(S.user.is_admin?'admin':'home'),{fromHistory:true});history.replaceState({page:S.page,id:S.selectedId},'',location.href);}
  else render();
}catch(e){$('#app').innerHTML=`<div class="loading"><h2>No se pudo cargar InvestíGate</h2><p>${h(e.message)}</p><button class="btn primary" onclick="location.reload()">Reintentar</button></div>`;}}
boot();
