/* archives.js — historique du Super Site du Zuc
 * Les archives sont stockées dans /archives/{id} (classement complet avec noms),
 * indépendamment des comptes joueurs. Les anciennes entrées /history/{pid}
 * restent lues pour compatibilité.
 */
(function(){
  const FB='https://prono-2026-515b8-default-rtdb.firebaseio.com';
  const CATS=[
    {key:'cdm',    icon:'⚽', label:'CDM / Euro',          color:'#14c47d'},
    {key:'ldc',    icon:'⭐', label:'Ligue des Champions',  color:'#1a73e8'},
    {key:'l1',     icon:'🇫🇷', label:'Ligue 1',             color:'#4f8cff'},
    {key:'missf',  icon:'👑', label:'Miss France',          color:'#e040fb'},
    {key:'special',icon:'⚡', label:'Match Spécial',        color:'#f5c842'},
    {key:'other',  icon:'📁', label:'Autres',               color:'#9aa7bd'},
  ];
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const catKey=c=>CATS.some(x=>x.key===c)?c:'other';

  async function jget(path){
    const r=await fetch(`${FB}/${path}.json`,{cache:'no-store'});
    if(!r.ok)throw new Error('Lecture refusée ('+r.status+') : '+path);
    return (await r.json())||{};
  }
  async function jsend(path,method,body){
    const r=await fetch(`${FB}/${path}.json`,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    if(!r.ok)throw new Error('Écriture refusée ('+r.status+') : '+path);
  }

  /* Enregistre une archive complète. Lève une erreur si l'écriture échoue,
   * puis relit pour vérifier : l'appelant ne doit rien supprimer avant. */
  async function save(a){
    const id=a.id||(a.competition+'_'+Date.now()+'_'+Math.random().toString(36).slice(2,6));
    const rec={competition:a.competition,label:a.label,date:a.date||new Date().toISOString().slice(0,10),
      ranking:(a.ranking||[]).map((r,i)=>({pid:r.pid||null,name:r.name||'?',score:r.score,rank:r.rank||i+1})),
      createdAt:Date.now()};
    if(a.extra)rec.extra=a.extra;
    await jsend('archives/'+id,'PUT',rec);
    const back=await jget('archives/'+id);
    if(!back.ranking||back.ranking.length!==rec.ranking.length)throw new Error('Vérification de l\'archive échouée');
    return id;
  }

  function entryFromArchive(id,a,me){
    const rk=(a.ranking||[]);
    const mine=rk.find(r=>(me.pid&&r.pid===me.pid)||norm(r.name)===norm(me.name));
    if(!mine)return null;
    return {id,src:'archive',competition:a.competition,label:a.label,date:a.date,rank:mine.rank,totalScore:mine.score,
      totalPlayers:rk.length,ranking:rk.map(r=>({name:r.name,score:r.score,rank:r.rank}))};
  }

  async function loadMine(me){
    const [hist,arch]=await Promise.all([jget('history/'+me.pid).catch(e=>{throw e;}),jget('archives')]);
    const items=[];const seen=new Set();
    Object.entries(hist).forEach(([id,e])=>{if(e.aid)seen.add(e.aid);items.push({id,src:'history',...e});});
    Object.entries(arch).forEach(([id,a])=>{if(seen.has(id))return;const it=entryFromArchive(id,a,me);if(it)items.push(it);});
    return items;
  }

  function rankingHtml(rk,meName,editable,aid){
    return (rk||[]).map((r,i)=>{
      const me=meName&&norm(r.name)===norm(meName);
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:12px">
        <div style="display:flex;align-items:center;gap:8px;min-width:0"><span style="min-width:24px">${r.rank===1?'🥇':r.rank===2?'🥈':r.rank===3?'🥉':(r.rank||i+1)+'.'}</span>
        <span style="font-weight:${me?800:400};color:${me?'#f5c842':'#e8f0fe'};overflow:hidden;text-overflow:ellipsis">${esc(r.name)}${me?' 👤':''}</span>
        ${editable?`<button data-ren="${esc(aid)}" data-i="${i}" style="background:none;border:none;color:#6ab4ff;cursor:pointer;font-size:12px">✏️</button>`:''}</div>
        <span style="font-weight:700;color:${me?'#f5c842':'#e8f0fe'}">${esc(r.score)}pts</span></div>`;
    }).join('');
  }

  function card(it,cat,me,admin){
    const medal=it.rank===1?'🥇':it.rank===2?'🥈':it.rank===3?'🥉':it.rank+'e';
    const color=cat.color;
    const canDel=admin||it.src==='history'&&!it.aid;
    return `<div style="background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px 14px;margin-bottom:8px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:800;overflow:hidden;text-overflow:ellipsis">${esc(it.label||cat.label)}</div>
        <div style="font-size:11px;color:rgba(255,255,255,.4);margin-top:2px">${esc(it.date||'')}</div></div>
        <div style="display:flex;align-items:center;gap:10px;flex-shrink:0">
          ${admin?`<div style="text-align:right"><div style="font-size:13px;font-weight:800;color:${color}">${it.totalPlayers} joueurs</div></div>`
          :`<div style="text-align:right"><div style="font-size:16px;font-weight:900;color:${color}">${esc(it.totalScore)}pts</div><div style="font-size:11px;color:rgba(255,255,255,.4)">${medal} / ${it.totalPlayers}</div></div>`}
          ${canDel?`<button data-del="${esc(it.id)}" data-src="${it.src}" style="background:rgba(220,50,50,.12);border:1px solid rgba(220,50,50,.25);color:#ff6b6b;border-radius:8px;padding:5px 8px;font-size:13px;cursor:pointer">🗑</button>`:''}
        </div></div>
      ${it.ranking&&it.ranking.length?`<details style="margin-top:10px"><summary style="font-size:12px;color:rgba(255,255,255,.4);cursor:pointer;user-select:none">▸ Voir le classement (${it.ranking.length})</summary>
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.07)">${rankingHtml(it.ranking,admin?'':me.name,admin,it.id)}</div></details>`:''}
    </div>`;
  }

  /* Détecte les entrées /history rangées sous des joueurs qui n'existent plus et
   * qui n'ont pas encore d'archive : on peut les récupérer en un clic. */
  async function findOrphans(){
    const [hist,players,arch,chat]=await Promise.all([jget('history'),jget('players'),jget('archives'),jget('chat').catch(()=>({}))]);
    const names={};
    const scan=o=>{if(!o||typeof o!=='object')return;if(o.pid&&o.name&&!o.isAdmin&&!names[o.pid]){names[o.pid]=o.name;return;}Object.values(o).forEach(scan);};
    scan(chat);
    Object.entries(players).forEach(([pid,p])=>{if(p&&p.name)names[pid]=p.name;});
    const groups={};
    Object.entries(hist).forEach(([pid,h])=>{
      Object.entries(h||{}).forEach(([key,e])=>{
        if(e.aid)return;
        if(players[pid])return;                 // joueur existant : déjà visible chez lui
        const gid='legacy_'+key;
        if(arch[gid])return;
        (groups[gid]=groups[gid]||{gid,competition:e.competition,label:e.label,date:e.date,rows:[]}).rows.push({pid,e});
      });
    });
    return Object.values(groups).map(g=>{
      const rows=g.rows.sort((a,b)=>(a.e.rank||99)-(b.e.rank||99));
      const full=rows.find(r=>r.e.ranking&&r.e.ranking.length);
      const ranking=full?full.e.ranking.map(r=>({pid:null,name:r.name,score:r.score,rank:r.rank}))
        :rows.map(r=>({pid:r.pid,name:names[r.pid]||('Joueur inconnu n°'+r.e.rank),score:r.e.totalScore,rank:r.e.rank}));
      return {gid:g.gid,competition:g.competition,label:g.label,date:g.date,ranking,unknown:ranking.filter(r=>/inconnu/.test(r.name)).length};
    });
  }

  function overlay(){
    const m=document.createElement('div');
    m.style.cssText='position:fixed;inset:0;background:rgba(0,0,10,.75);display:flex;align-items:flex-start;justify-content:center;z-index:9999;overflow-y:auto;padding:20px;backdrop-filter:blur(4px);color:#e8f0fe;font-family:inherit';
    m.innerHTML='<div style="margin:auto;padding:40px">⏳ Chargement…</div>';
    document.body.appendChild(m);
    m.addEventListener('click',e=>{if(e.target===m)m.remove();});
    return m;
  }

  async function openHistory(session){
    const admin=session&&session.role==='admin';
    const me={pid:session&&session.pid,name:session&&session.name};
    const m=overlay();
    let items=[],orphans=[],err='',active=null;
    async function load(){
      err='';
      try{
        if(admin){
          const arch=await jget('archives');
          items=Object.entries(arch).map(([id,a])=>({id,src:'archive',competition:a.competition,label:a.label,date:a.date,
            totalPlayers:(a.ranking||[]).length,ranking:a.ranking||[]}));
          orphans=await findOrphans();
        }else{
          items=await loadMine(me);
        }
        items.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||String(b.id).localeCompare(String(a.id)));
      }catch(e){err=e.message;}
    }
    function draw(){
      const grouped={};items.forEach(it=>{const k=catKey(it.competition);(grouped[k]=grouped[k]||[]).push(it);});
      const avail=CATS.filter(c=>grouped[c.key]);
      if(!avail.some(c=>c.key===active))active=avail[0]&&avail[0].key;
      const cat=CATS.find(c=>c.key===active)||CATS[0];
      const tabs=avail.map(c=>{const on=c.key===active;return `<button data-tab="${c.key}" style="padding:7px 14px;border:1px solid ${on?c.color:'rgba(255,255,255,.1)'};border-radius:999px;background:${on?'rgba(255,255,255,.1)':'transparent'};color:${on?'#fff':'rgba(255,255,255,.5)'};font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">${c.icon} ${c.label} <span style="opacity:.6">(${grouped[c.key].length})</span></button>`;}).join('');
      const orph=admin&&orphans.length?`<div style="background:rgba(245,200,66,.08);border:1px solid rgba(245,200,66,.3);border-radius:12px;padding:12px 14px;margin-bottom:14px">
        <div style="font-size:13px;font-weight:800;color:#f5c842;margin-bottom:6px">🛟 Archives à récupérer (${orphans.length})</div>
        <div style="font-size:11px;color:rgba(255,255,255,.55);margin-bottom:8px">Ces anciens résultats existent encore mais sont rangés sous des comptes joueurs disparus. « Récupérer » les remet dans les archives ; ensuite tu peux corriger les noms avec ✏️.</div>
        ${orphans.map(o=>`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid rgba(255,255,255,.07)">
          <div style="min-width:0;font-size:12px"><b>${esc(o.label||o.competition)}</b> · ${o.ranking.length} joueurs${o.unknown?` · <span style="color:#ff9f43">${o.unknown} nom(s) inconnu(s)</span>`:''}</div>
          <button data-rec="${esc(o.gid)}" style="flex-shrink:0;background:rgba(20,196,125,.15);border:1px solid rgba(20,196,125,.3);color:#14c47d;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer">Récupérer</button></div>`).join('')}</div>`:'';
      m.innerHTML=`<div style="background:#0d1628;border:1px solid rgba(255,255,255,.1);border-radius:16px;width:100%;max-width:520px;margin:auto;overflow:hidden">
        <div style="background:rgba(255,255,255,.04);border-bottom:1px solid rgba(255,255,255,.08);padding:16px 20px;display:flex;align-items:center;justify-content:space-between">
          <div><div style="font-size:18px;font-weight:900">${admin?'📚 Toutes les archives':'📊 Mon historique'}</div>
          <div style="font-size:11px;color:rgba(255,255,255,.4);margin-top:2px">${items.length} archive${items.length>1?'s':''}</div></div>
          <button id="zaClose" style="background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">✕ Fermer</button></div>
        <div style="padding:16px 20px;max-height:75vh;overflow-y:auto">
          ${err?`<div style="background:rgba(220,50,50,.12);border:1px solid rgba(220,50,50,.3);color:#ff9b9b;border-radius:10px;padding:10px 12px;font-size:12px;margin-bottom:12px">⚠️ ${esc(err)}<br>Reconnecte-toi puis réessaie. Tes archives ne sont pas perdues.</div>`:''}
          ${orph}
          ${items.length?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">${tabs}</div>${(grouped[active]||[]).map(it=>card(it,cat,me,admin)).join('')}`
            :(err?'':'<div style="text-align:center;padding:40px 20px;color:rgba(255,255,255,.3)"><div style="font-size:40px;margin-bottom:10px">📭</div><div>Aucune compétition archivée</div></div>')}
        </div></div>`;
      m.querySelector('#zaClose').onclick=()=>m.remove();
      m.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{active=b.dataset.tab;draw();});
      m.querySelectorAll('[data-del]').forEach(b=>b.onclick=async e=>{
        e.stopPropagation();
        const id=b.dataset.del;
        if(!confirm(admin?'Supprimer cette archive pour TOUT LE MONDE ?\nCette action est définitive.':'Supprimer cette archive de ton historique ?\n(Ça ne supprime rien pour les autres joueurs)'))return;
        try{await jsend(admin?'archives/'+id:'history/'+me.pid+'/'+id,'DELETE');}catch(x){alert('❌ '+x.message);return;}
        await load();draw();
      });
      m.querySelectorAll('[data-rec]').forEach(b=>b.onclick=async()=>{
        const o=orphans.find(x=>x.gid===b.dataset.rec);if(!o)return;
        b.disabled=true;b.textContent='…';
        try{await save({id:o.gid,competition:o.competition,label:o.label,date:o.date,ranking:o.ranking,extra:{recovered:true}});}
        catch(x){alert('❌ '+x.message);b.disabled=false;b.textContent='Récupérer';return;}
        await load();active=catKey(o.competition);draw();
      });
      m.querySelectorAll('[data-ren]').forEach(b=>b.onclick=async e=>{
        e.preventDefault();e.stopPropagation();
        const id=b.dataset.ren,i=+b.dataset.i;
        const it=items.find(x=>x.id===id);if(!it)return;
        const cur=it.ranking[i].name;
        const nv=prompt('Nom du joueur n°'+it.ranking[i].rank+' :',cur);
        if(nv==null||!nv.trim()||nv.trim()===cur)return;
        try{await jsend('archives/'+id+'/ranking/'+i+'/name','PUT',nv.trim());}catch(x){alert('❌ '+x.message);return;}
        await load();draw();
        const d=m.querySelector('details');if(d)d.open=true;
      });
    }
    await load();draw();
  }

  window.ZucArch={save,openHistory,norm};
})();
