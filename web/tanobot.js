/** Orientador guiado (sin prometer IA generativa ni NLP). */
import { api, html } from './api.js';

export class TanoBot {
  constructor(state, helpers) {
    this.state=state; this.helpers=helpers;
    this.open=false; this.mode='';
    this.messages=[{who:'bot',text:'¡Hola! Soy TanoBot, un orientador guiado. Puedo ayudarte a revisar tu perfil, registrar intereses y descubrir oportunidades. ¿Qué deseas hacer?'}];
  }
  add(who,text) { this.messages.push({who,text}); if(this.messages.length>50)this.messages=this.messages.slice(-50); }
  render() {
    const s=this.state;
    if(!s.user || s.user.is_admin || s.mode==='mentor')return '';
    const allOptions=this.mode==='interests' ? Object.values(s.catalog.interests).flat():Object.values(s.catalog.skills).flat();
    const options=allOptions.map(x=>`<option value="${html(x)}">${html(x)}</option>`).join('');
    return `<button class="floating-bot" data-act="bot-toggle" aria-label="Abrir TanoBot" title="Orientador TanoBot">🤖</button>
    ${this.open ? `<aside class="bot-panel" aria-label="TanoBot, orientador guiado">
      <div class="bot-head"><b>🤖 TanoBot · Orientador</b><button class="btn small secondary" data-act="bot-toggle" aria-label="Cerrar TanoBot">✕</button></div>
      <div class="bot-chat" id="bot-chat">${this.messages.map(m=>`<div class="bubble ${m.who==='you'?'you':''}">${html(m.text)}</div>`).join('')}</div>
      ${this.mode?`<div style="padding:9px 13px;border-top:1px solid var(--border)" class="stack-sm"><label class="label">Selecciona ${this.mode==='interests'?'un interés':'una competencia'}</label><select id="bot-choice" class="select">${options}</select><button class="btn primary small" data-act="bot-add">Agregar al perfil</button></div>`:''}
      <div class="bot-actions"><button class="btn ghost small" data-act="bot-recommend">Recomendaciones</button><button class="btn ghost small" data-act="bot-profile">Analizar perfil</button><button class="btn ghost small" data-act="bot-interests">Intereses</button><button class="btn ghost small" data-act="bot-skills">Competencias</button></div>
      <div class="bot-info">Las competencias son autodeclaradas. TanoBot no verifica formación ni decide postulaciones.</div>
    </aside>`:''}`;
  }
  async act(action) {
    const s=this.state;
    if(action==='bot-toggle') { this.open=!this.open; this.helpers.renderBot(); return; }
    if(action==='bot-recommend') {
      this.add('you','Ver recomendaciones'); this.add('bot','Mostraré las oportunidades disponibles ordenadas por afinidad orientativa.');this.open=false;
      await this.helpers.goto('opportunities',{recommended:true}); return;
    }
    if(action==='bot-profile') {
      this.mode='';this.add('you','Analizar mi perfil');
      const u=s.user;
      const sorted=s.projects.filter(p=>!p.applied_status && p.is_open).sort((a,b)=>(b.compatibility?.total||0)-(a.compatibility?.total||0));
      const top=sorted[0];
      this.add('bot',`Perfil: ${u.interests.length} intereses, ${u.skills.length} competencias declaradas. Disponibilidad: ${u.hours_max==null?'por completar':u.hours_min+'–'+u.hours_max+' horas/semana'}.\n${top?'Oportunidad con mayor afinidad: '+top.title+' ('+top.compatibility.total+'%).\nFaltaría reforzar: '+(top.compatibility.missing_skills.join(', ')||'ninguna de las competencias listadas')+'.':'No hay nuevas oportunidades abiertas en este momento.'}`);
    }
    if(action==='bot-interests'||action==='bot-skills') {
      this.mode=action==='bot-interests'?'interests':'skills';
      this.add('you',this.mode==='interests'?'Agregar interés':'Agregar competencia');
      this.add('bot','Selecciona una opción del catálogo y quedará sincronizada con tu perfil.');
    }
    if(action==='bot-add') {
      const choice=document.querySelector('#bot-choice')?.value;
      if(!choice)return;
      const prop=this.mode;
      const user=s.user;
      if(!user[prop].includes(choice)) {
        const data={name:user.name,career:user.career,cycle:user.cycle,country:user.country,bio:user.bio,interests:user.interests,skills:user.skills,hours_min:user.hours_min,hours_max:user.hours_max,days:user.days};
        data[prop]=[...data[prop],choice];
        const result=await api('/profile',{method:'PATCH',data});
        s.user=result.user;
        await this.helpers.reloadProjects();
        this.add('bot',`✓ ${choice} añadido al perfil. Las recomendaciones fueron recalculadas.`);
      } else this.add('bot',`${choice} ya está registrado en tu perfil.`);
    }
    this.helpers.renderBot();
  }
}
