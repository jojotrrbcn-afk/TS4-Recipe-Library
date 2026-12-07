'use strict';
(() => {
  const KEY = 'simscapades-little-names-v1', SIM_KEY = 'ts4-the-palate-v1';
  const SHORTLISTS = ['Girls','Boys'];
  const POOLS = [...SHORTLISTS,'Unisex'];
  const eligible = (n,pool) => !!n && SHORTLISTS.includes(pool) && (n.pool===pool||n.pool==='Unisex');
  const REACTIONS = ['Hate','Dislike','Undecided','Like','Love'];
  const START_TAGS = ['Classic','Vintage','Modern','Traditional','Unusual','Rare','Literary','Nature-inspired','Royal','Elegant','Playful','Strong','Soft','Biblical','Unisex','International','Old-fashioned','Trendy'];
  const CATS = {impression:'First impression',genderImpression:'First impression by baby’s sex',length:'Length',ending:'Ending',syllables:'Syllables',origin:'Origin',meaning:'Meaning',popularity:'Popularity',tag:'Style / association',nickname:'Nickname',similarity:'Similarity to own name'};
  const $ = id => document.getElementById(id);
  const esc = x => String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean = x => String(x ?? '').trim().replace(/\s+/g,' ');
  const norm = x => clean(x).toLowerCase();
  const limited = (x,n) => clean(x).slice(0,n);
  const uid = () => globalThis.crypto?.randomUUID?.() || ('name-'+Date.now()+'-'+Math.random().toString(36).slice(2));
  const unique = xs => [...new Map(xs.filter(Boolean).map(v=>[norm(v),v])).values()];
  const split = (x,max=30) => unique((Array.isArray(x)?x:String(x||'').split(/[,;|\n]+/)).map(v=>limited(v,80))).slice(0,max);
  const blank = () => ({version:1,names:[],profiles:[]});
  let blocked = false, state = blank(), sims = [], draftTags = [], activeName = '';
  const badge = r => '<span class="verdict '+r.toLowerCase()+'">'+esc(r)+'</span>';
  const status = (text,error=false) => {$('status').textContent=text;$('status').classList.toggle('error',error);};
  const poolLabel = pool => pool==='Girls'?"As a girl’s name":"As a boy’s name";
  const shortLabel = pool => pool==='Girls'?'Girl':'Boy';
  function validateReaction(r){
    if(!r||!REACTIONS.includes(r.verdict)||!Array.isArray(r.parts)||r.parts.length>150)throw Error('Invalid saved reaction.');
    const parts=r.parts.map(t=>{
      if(!t||!Object.hasOwn(CATS,t.category)||typeof t.value!=='string'||!Number.isInteger(t.v)||t.v< -2||t.v>2)throw Error('Invalid name reaction detail.');
      return {category:t.category,value:limited(t.value,300),v:t.v};
    });
    return {verdict:r.verdict,parts,time:typeof r.time==='string'?r.time:'',manual:!!r.manual};
  }
  function validate(raw) {
    if (!raw || raw.version!==1 || !Array.isArray(raw.names) || !Array.isArray(raw.profiles) || raw.names.length>20000 || raw.profiles.length>20000) throw Error('Not a valid Little Names backup.');
    const names=[], ids=new Set(), keys=new Set(), profileIds=new Set(), profiles=[];
    for(const n of raw.names){
      if(!n||typeof n.id!=='string'||!n.id||ids.has(n.id)||!limited(n.name,100)||!POOLS.includes(n.pool))throw Error('Invalid name record.');
      const key=norm(n.name)+'|'+n.pool;
      if(keys.has(key))throw Error('Duplicate name record.');
      ids.add(n.id);keys.add(key);
      names.push({id:n.id,name:limited(n.name,100),pool:n.pool,nicknames:split(n.nicknames),origins:split(n.origins),meaning:limited(n.meaning,300),popularity:limited(n.popularity,40),syllables:limited(n.syllables,4),tags:split(n.tags),notes:String(n.notes||'').slice(0,3000)});
    }
    for(const p of raw.profiles){
      if(!p||typeof p.simId!=='string'||!p.simId||profileIds.has(p.simId)||!Array.isArray(p.prefs)||!Array.isArray(p.ratings)||!Array.isArray(p.shortlist)||p.prefs.length>50000||p.ratings.length>20000)throw Error('Invalid naming profile.');
      profileIds.add(p.simId);
      const prefKeys=new Set(), ratingIds=new Set();
      const prefs=p.prefs.map(t=>{
        if(!t||!Object.hasOwn(CATS,t.category)||typeof t.value!=='string'||!clean(t.value)||!Number.isInteger(t.v)||t.v< -2||t.v>2)throw Error('Invalid saved preference.');
        const key=t.category+'|'+norm(t.value);
        if(prefKeys.has(key))throw Error('Duplicate preference.');
        prefKeys.add(key);
        return {category:t.category,value:limited(t.value,300),v:t.v};
      });
      const ratings=p.ratings.map(r=>{
        if(!r||!ids.has(r.nameId)||ratingIds.has(r.nameId))throw Error('Invalid saved reaction.');
        ratingIds.add(r.nameId);
        const n=names.find(n=>n.id===r.nameId);
        const record={nameId:r.nameId};
        if(r.verdict!==undefined)Object.assign(record,validateReaction(r));
        if(r.variants!==undefined){
          if(n.pool!=='Unisex'||!r.variants||typeof r.variants!=='object'||Array.isArray(r.variants)||Object.keys(r.variants).some(pool=>!SHORTLISTS.includes(pool)))throw Error('Invalid unisex reactions.');
          record.variants={};
          for(const pool of SHORTLISTS)if(Object.hasOwn(r.variants,pool))record.variants[pool]=validateReaction(r.variants[pool]);
        }
        if(!record.verdict&&!Object.keys(record.variants||{}).length)throw Error('Missing saved reaction.');
        return record;
      });
      // Restore original backups as well as independent girls'/boys' lists.
      const shortlists={};
      for(const pool of SHORTLISTS){
        const source=Array.isArray(p.shortlists?.[pool])?p.shortlists[pool]:p.shortlist;
        shortlists[pool]=[...new Set(source)].filter(id=>ratingIds.has(id)&&eligible(names.find(n=>n.id===id),pool)).slice(0,3);
      }
      profiles.push({simId:p.simId,prefs,ratings,shortlist:[...new Set(SHORTLISTS.flatMap(pool=>shortlists[pool]))],shortlists});
    }
    return {version:1,names,profiles};
  }
  function load(){
    try {const raw=localStorage.getItem(KEY);state=raw?validate(JSON.parse(raw)):blank();blocked=false;}
    catch(e){blocked=true;status('Little Names could not read its saved data. Nothing has been overwritten. Restore a valid backup to continue.',true);}
  }
  function commit(next,restore=false){
    if(blocked&&!restore){status('Saved data is unreadable. Restore a valid backup before making changes.',true);return false;}
    try{
      for(const p of next.profiles)p.shortlist=[...new Set(SHORTLISTS.flatMap(pool=>p.shortlists[pool]))];
      localStorage.setItem(KEY,JSON.stringify(next));state=next;blocked=false;return true;
    }
    catch(e){status('Could not save in this browser. No changes were applied. Check storage space or export a backup.',true);return false;}
  }
  function profile(data,simId,create=false){
    let p=data.profiles.find(x=>x.simId===simId);
    if(!p&&create){p={simId,prefs:[],ratings:[],shortlist:[],shortlists:{Girls:[],Boys:[]}};data.profiles.push(p);}
    return p;
  }
  function rating(p,id){return p?.ratings.find(x=>x.nameId===id);}
  function reactionFor(p,n,pool){
    if(!eligible(n,pool))return;
    const r=rating(p,n.id);
    return n.pool==='Unisex'?r?.variants?.[pool]:r;
  }
  function list(p,pool){return p?.shortlists?.[pool]||[];}
  function addLoved(p,n,r,pool){
    if(r?.verdict==='Love'&&eligible(n,pool)&&!list(p,pool).includes(n.id)&&list(p,pool).length<3)p.shortlists[pool].push(n.id);
  }
  function byName(id){return state.names.find(x=>x.id===id);}
  function picked(){return [$('parentA').value,$('parentB').value].filter((v,i,a)=>v&&a.indexOf(v)===i).map(id=>sims.find(s=>s.id===id)).filter(Boolean);}
  function refreshSims(preselect){
    let a=preselect||$('parentA').value,b=$('parentB').value;
    try{const p=JSON.parse(localStorage.getItem(SIM_KEY)||'{}');sims=Array.isArray(p.sims)?p.sims.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string'):[];}
    catch(e){sims=[];}
    if(!sims.some(s=>s.id===a))a=sims[0]?.id||'';
    if(!sims.some(s=>s.id===b)||a===b)b='';
    $('parentA').innerHTML='<option value="">Choose a Sim…</option>'+sims.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
    $('parentA').value=a;
    renderB(b);
    $('goSims').hidden=!!sims.length;
    $('testName').disabled=!sims.length||blocked;
    $('simHint').textContent=sims.length?'Sims are shared with The Palate → My Sims. Their preferences and tested names stay with their individual profiles.':'No Sims yet. Add a Sim in The Palate → My Sims first.';
  }
  function renderB(b=$('parentB').value){
    $('parentB').innerHTML='<option value="">Just one Sim</option>'+sims.filter(s=>s.id!==$('parentA').value).map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
    $('parentB').value=b!==$('parentA').value&&sims.some(s=>s.id===b)?b:'';
  }
  function allTags(){
    return unique([...START_TAGS,...state.names.flatMap(n=>n.tags)]).sort((a,b)=>a.localeCompare(b));
  }
  function renderTags(){
    $('selectedTags').innerHTML=draftTags.map((t,i)=>'<span class="tag-picked">'+esc(t)+' <button type="button" data-remove-tag="'+i+'" aria-label="Remove '+esc(t)+'">×</button></span>').join('')||'<span class="hint">No tags added yet.</span>';
    const query=norm($('tagInput').value);
    $('tagSuggestions').innerHTML=allTags().filter(t=>!draftTags.some(s=>norm(s)===norm(t))&&(!query||norm(t).includes(query))).map(t=>'<button type="button" class="chip-button" data-add-tag="'+esc(t)+'">+ '+esc(t)+'</button>').join('');
  }
  function addTags(text){
    draftTags=unique([...draftTags,...split(text)]).slice(0,30);
    $('tagInput').value='';renderTags();
  }
  function readName(){
    const name=limited($('babyName').value,100);
    let pool=document.querySelector('input[name="pool"]:checked').value;
    const matches=state.names.filter(x=>norm(x.name)===norm(name));
    const canonical=matches.find(x=>x.pool==='Unisex');
    const opened=matches.find(x=>x.id===activeName);
    let old=matches.find(x=>x.pool===pool);
    if(canonical){
      // One unisex record, even when a parent enters the name under Girls or Boys.
      old=canonical;pool='Unisex';
    }else if(pool==='Unisex'){
      if(matches.length>1&&!opened)throw Error('This name has separate older girls’ and boys’ records. Open the one you want to use and change it to Unisex; the other saved record will remain intact.');
      old=opened||matches[0];
    }
    return {id:old?.id||uid(),name,pool,nicknames:split($('nicknames').value),origins:split($('origin').value),meaning:limited($('meaning').value,300),popularity:$('popularity').value,syllables:$('syllables').value,tags:[...draftTags],notes:$('notes').value.trim().slice(0,3000)};
  }
  function nameFields(n){
    $('babyName').value=n.name;$('nicknames').value=n.nicknames.join(', ');$('origin').value=n.origins.join(', ');
    $('meaning').value=n.meaning;$('popularity').value=n.popularity;$('syllables').value=n.syllables;$('notes').value=n.notes;
    document.querySelectorAll('input[name="pool"]').forEach(x=>x.checked=x.value===n.pool);
    draftTags=[...n.tags];$('tagInput').value='';renderTags();activeName=n.id;renderAll();
  }
  function genderImpression(n,pool){return n.name+' · '+shortLabel(pool);}
  function elements(n,sim,pool){
    const groups=[];
    const add=(category,values)=>{for(const value of unique(values.filter(Boolean)))groups.push({category,value});};
    const chars=[...n.name.replace(/[^\p{L}]/gu,'')].length;
    if(n.pool==='Unisex')add('genderImpression',[genderImpression(n,pool)]);else add('impression',[n.name]);add('length',[chars<=4?'Short':chars<=7?'Medium':'Long']);
    const last=norm(n.name).normalize('NFD').replace(/\p{M}/gu,'').slice(-1);
    if(/[a-z]/.test(last))add('ending',[/[aeiouy]/.test(last)?'Vowel ending':'Consonant ending']);
    add('syllables',[n.syllables]);add('origin',n.origins);add('meaning',[n.meaning]);add('popularity',[n.popularity]);add('tag',n.tags);add('nickname',n.nicknames);
    const own=norm(sim.name).split(/\s+/)[0];
    if(own.length>=3&&[n.name,...n.nicknames].some(v=>norm(v).startsWith(own.slice(0,3))))add('similarity',['Similar to own first name']);
    return groups;
  }
  function assess(n,sim,p,pool){
    const parts=elements(n,sim,pool).map(t=>{
      let pref=p.prefs.find(x=>x.category===t.category&&norm(x.value)===norm(t.value));
      if(!pref){pref={...t,v:Math.floor(Math.random()*5)-2};p.prefs.push(pref);}
      return {...t,v:pref.v};
    });
    // Equalise categories so adding lots of style tags cannot drown out other traits.
    const averages=Object.keys(CATS).filter(c=>!['impression','genderImpression'].includes(c)&&parts.some(t=>t.category===c)).map(c=>{
      const a=parts.filter(t=>t.category===c);return a.reduce((sum,t)=>sum+t.v,0)/a.length;
    });
    const first=parts[0].v,details=averages.length?averages.reduce((sum,x)=>sum+x,0)/averages.length:0;
    const v=.6*first+.4*details;
    const verdict=v>=1.15?'Love':v>=.35?'Like':v<=-1.15?'Hate':v<=-.35?'Dislike':'Undecided';
    return {verdict,parts,time:new Date().toISOString(),manual:false};
  }
  function test(recalc=false){
    const people=picked();if(!$('parentA').value||!people.length){status('Choose a Sim first.',true);return;}
    if($('tagInput').value.trim())addTags($('tagInput').value);
    let n;
    try{n=readName();}catch(err){status(err.message,true);return;}
    if(!n.name){$('babyName').reportValidity();status('Enter a baby name first.',true);return;}
    const existing=byName(n.id), reused=!!existing&&activeName!==n.id;
    const upgraded=!!existing&&existing.pool!=='Unisex'&&n.pool==='Unisex';
    if(reused){n={...existing,pool:n.pool};nameFields(n);}
    const next=structuredClone(state);
    const i=next.names.findIndex(x=>x.id===n.id);
    if(i<0)next.names.push(n);else next.names[i]=n;
    // A previously sex-specific rating stays attached to its original sex.
    // A legacy unisex overall opinion remains as history, never assumed to be sex-specific.
    if(upgraded)for(const p of next.profiles){
      const old=rating(p,n.id);
      if(!old)continue;
      const {nameId,...prior}=old;
      const initial=p.prefs.find(t=>t.category==='impression'&&norm(t.value)===norm(n.name))||prior.parts.find(t=>t.category==='impression');
      const value=genderImpression(n,existing.pool);
      if(initial&&!p.prefs.some(x=>x.category==='genderImpression'&&norm(x.value)===norm(value)))p.prefs.push({category:'genderImpression',value,v:initial.v});
      old.variants={[existing.pool]:prior};
      delete old.verdict;delete old.parts;delete old.time;delete old.manual;
    }
    let fresh=0;
    for(const sim of people){
      const p=profile(next,sim.id,true),old=rating(p,n.id);
      if(n.pool==='Unisex'){
        const r=old||{nameId:n.id,variants:{}};
        r.variants=r.variants||{};
        for(const pool of SHORTLISTS){
          if(r.variants[pool]&&!recalc)continue;
          r.variants[pool]=assess(n,sim,p,pool);
          fresh++;
          addLoved(p,n,r.variants[pool],pool);
        }
        if(!old)p.ratings.push(r);
      }else{
        if(old&&!recalc)continue;
        const r={nameId:n.id,...assess(n,sim,p,n.pool)};
        if(old)p.ratings[p.ratings.findIndex(x=>x.nameId===n.id)]=r;else p.ratings.push(r);
        fresh++;
        addLoved(p,n,r,n.pool);
      }
    }
    if(commit(next)){activeName=n.id;document.querySelectorAll('input[name="pool"]').forEach(x=>x.checked=x.value===n.pool);renderTags();renderAll();status(upgraded?'Name changed to Unisex. Original sex-specific opinions kept; missing opinions tested for the selected Sims.':reused?'Existing name details reused; opinions saved or retrieved. Open the name to edit its details.':fresh?(recalc?'Re-evaluated using known tastes. New details were discovered if necessary.':'Reactions saved to the selected Sim profiles.'):'Existing opinions retrieved, not rerolled. Re-evaluate to include changed details.');}
  }
  function renderReaction(n,sim,p,pool,showLabel){
    const r=reactionFor(p,n,pool);
    const heading='<strong>'+(showLabel?poolLabel(pool):esc(sim.name))+'</strong>';
    if(!r)return '<div class="variant-card"><div class="reaction-top">'+heading+'</div><p class="hint">Not tested for this sex yet. Select Discover name tastes to generate the missing opinion.</p></div>';
    const star='<button type="button" class="button button-subtle" data-star="'+esc(n.id)+'" data-sim="'+esc(sim.id)+'" data-pool="'+pool+'">'+(list(p,pool).includes(n.id)?'★ Remove from ':'☆ Add to ')+pool.toLowerCase()+'’ shortlist</button>';
    const manualId='manual-'+esc(sim.id)+'-'+pool;
    return '<div class="'+(showLabel?'variant-card':'')+'"><div class="reaction-top">'+heading+badge(r.verdict)+'</div><p class="hint">'+(r.manual?'Personal opinion set manually.':'Saved name taste · no percentages')+'</p><div class="actions">'+star+'</div><details class="reaction-details"><summary>What influenced their opinion?</summary>'+r.parts.map(t=>'<div class="detail-row"><span>'+esc(CATS[t.category])+'<small>'+esc(t.value)+'</small></span>'+badge(REACTIONS[t.v+2])+'</div>').join('')+'<div class="field" style="margin-top:12px"><label for="'+manualId+'">Personal exception</label><select id="'+manualId+'" data-manual="'+esc(n.id)+'" data-sim="'+esc(sim.id)+'" data-pool="'+pool+'"><option value="">Change this opinion…</option>'+REACTIONS.map(v=>'<option>'+v+'</option>').join('')+'</select></div></details></div>';
  }
  function renderVerdicts(){
    const n=byName(activeName),people=picked();
    $('recalculate').disabled=!n||!people.length||blocked;
    if(!n){$('verdicts').innerHTML='<div class="notice">Select a Sim, enter a name and discover their reaction.</div>';return;}
    $('verdicts').innerHTML='<div class="result-heading"><h2>'+esc(n.name)+'</h2><span class="chip">'+esc(n.pool)+'</span></div>'+people.map(sim=>{
      const p=profile(state,sim.id),r=rating(p,n.id);
      if(!r)return '<div class="reaction-card"><strong>'+esc(sim.name)+'</strong><p class="hint">Not tested by this Sim yet.</p></div>';
      return '<article class="reaction-card">'+(n.pool==='Unisex'?'<div class="reaction-top"><strong>'+esc(sim.name)+'</strong></div><div class="variant-grid">'+SHORTLISTS.map(pool=>renderReaction(n,sim,p,pool,true)).join('')+'</div>'+(r.verdict?'<p class="hint">Previous overall opinion (before separate sex-specific tastes): '+badge(r.verdict)+'</p>':''):renderReaction(n,sim,p,n.pool,false))+'</article>';
    }).join('');
  }
  function renderShortlists(){
    const people=picked();
    $('shortlists').innerHTML=people.map(sim=>{
      const p=profile(state,sim.id);
      return '<div class="reaction-card"><h3>'+esc(sim.name)+'</h3><div class="shortlist-grid">'+SHORTLISTS.map(pool=>{
        const names=list(p,pool).map(byName).filter(n=>eligible(n,pool));
        return '<div class="shortlist-box"><h4>'+pool+' · '+names.length+'/3</h4>'+(names.length?'<ul>'+names.map(n=>'<li><button type="button" class="chip-button" data-open="'+esc(n.id)+'">'+esc(n.name)+'</button> <button type="button" class="chip-button" data-star="'+esc(n.id)+'" data-sim="'+esc(sim.id)+'" data-pool="'+pool+'" aria-label="Remove '+esc(n.name)+' from '+pool.toLowerCase()+' shortlist">×</button></li>').join('')+'</ul>':'<p class="hint">No shortlisted names yet.</p>')+'</div>';
      }).join('')+'</div></div>';
    }).join('')||'<p class="hint">Select a Sim to see their shortlist.</p>';
    if(people.length!==2){$('agreement').innerHTML='';return;}
    const a=profile(state,people[0].id),b=profile(state,people[1].id);
    const shared=SHORTLISTS.flatMap(pool=>state.names.filter(n=>list(a,pool).includes(n.id)&&list(b,pool).includes(n.id)).map(n=>({name:n.name,pool})));
    const mutual=SHORTLISTS.flatMap(pool=>state.names.filter(n=>[reactionFor(a,n,pool)?.verdict,reactionFor(b,n,pool)?.verdict].every(v=>v==='Love'||v==='Like')).map(n=>({name:n.name,pool})));
    $('agreement').innerHTML='<div class="reaction-card"><h3>Two yeses, one little name.</h3><p class="hint"><strong>On both shortlists:</strong> '+(shared.map(n=>esc(n.name)+' ('+n.pool+')').join(', ')||'None yet')+'</p><p class="hint"><strong>Both love or like:</strong> '+(mutual.map(n=>esc(n.name)+' ('+n.pool+')').join(', ')||'None yet')+'</p></div>';
  }
  function renderHistory(){
    const people=picked(),pool=$('historyFilter').value;
    const items=state.names.filter(n=>(!pool||n.pool===pool||eligible(n,pool))&&people.some(s=>rating(profile(state,s.id),n.id))).slice().reverse();
    $('history').innerHTML=items.map(n=>'<div class="name-row"><div><strong>'+esc(n.name)+'</strong><small>'+esc(n.pool)+(n.tags.length?' · '+esc(n.tags.join(', ')):'')+'</small></div><div class="actions">'+people.map(s=>{
      const p=profile(state,s.id),r=rating(p,n.id);
      if(!r)return '<span class="hint">'+esc(s.name)+': Not tested</span>';
      if(n.pool!=='Unisex')return '<span class="hint">'+esc(s.name)+': '+badge(r.verdict)+'</span>';
      const pools=SHORTLISTS.includes(pool)?[pool]:SHORTLISTS;
      return '<div class="hint history-reactions"><strong>'+esc(s.name)+'</strong>'+pools.map(k=>'<span>'+shortLabel(k)+': '+(reactionFor(p,n,k)?badge(reactionFor(p,n,k).verdict):'Not tested')+'</span>').join('')+(r.verdict&&!Object.keys(r.variants||{}).length?'<span>Previous overall: '+badge(r.verdict)+'</span>':'')+'</div>';
    }).join('')+'<button class="button button-subtle" type="button" data-open="'+esc(n.id)+'">Open →</button></div></div>').join('')||'<p class="hint">No tested names for these Sims yet.</p>';
  }
  function renderPreferences(){
    $('preferences').innerHTML=picked().map(sim=>{
      const p=profile(state,sim.id),prefs=p?.prefs||[];
      return '<details class="reaction-card"><summary><strong>'+esc(sim.name)+'</strong> · '+prefs.length+' discovered tastes</summary>'+((prefs.length?Object.keys(CATS).filter(c=>prefs.some(t=>t.category===c)).map(c=>'<h4 style="margin:14px 0 5px">'+esc(CATS[c])+'</h4>'+prefs.map((t,i)=>t.category===c?'<div class="detail-row"><span>'+esc(t.value)+'</span><select data-pref="'+i+'" data-sim="'+esc(sim.id)+'" aria-label="'+esc(t.value)+' preference">'+REACTIONS.map((r,v)=>'<option value="'+(v-2)+'" '+(t.v===v-2?'selected':'')+'>'+r+'</option>').join('')+'</select></div>':'').join('')).join(''):'<p class="hint">Their naming taste will develop as names are tested.</p>'))+'</details>';
    }).join('');
  }
  function renderNamePicker(){
    const options=state.names.slice().sort((a,b)=>a.name.localeCompare(b.name)||a.pool.localeCompare(b.pool));
    $('savedNamePicker').innerHTML='<option value="">Start a new name…</option>'+options.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.name)+' · '+esc(n.pool)+'</option>').join('');
    $('savedNamePicker').value=activeName;
  }
  function renderAll(){renderNamePicker();renderVerdicts();renderShortlists();renderHistory();renderPreferences();announceHeight();}
  function toggleStar(simId,id,pool){
    const next=structuredClone(state),p=profile(next,simId),n=byName(id);
    if(!p||!n||!rating(p,id)||!eligible(n,pool))return;
    if(list(p,pool).includes(id))p.shortlists[pool]=list(p,pool).filter(x=>x!==id);
    else{if(!reactionFor(p,n,pool)){status('Test this name for this sex before shortlisting it.',true);return;}if(list(p,pool).length>=3){status('This shortlist already has three '+pool.toLowerCase()+' names. Remove one before adding another.',true);return;}p.shortlists[pool].push(id);}
    if(commit(next)){renderAll();status('Shortlist updated.');}
  }
  function announceHeight(){if(parent!==window)parent.postMessage({type:'simscapades-names-height',height:Math.ceil(document.querySelector('.names-shell').getBoundingClientRect().height+24)},location.origin);}
  $('nameForm').addEventListener('submit',e=>{e.preventDefault();test();});
  $('recalculate').addEventListener('click',()=>{if($('nameForm').reportValidity())test(true);});
  $('newName').addEventListener('click',()=>{const pool=document.querySelector('input[name="pool"]:checked').value;$('nameForm').reset();document.querySelectorAll('input[name="pool"]').forEach(x=>x.checked=x.value===pool);draftTags=[];activeName='';renderTags();renderAll();$('babyName').focus();status('Ready for another name.');});
  $('tagInput').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===','){e.preventDefault();addTags(e.target.value);}});
  $('tagInput').addEventListener('input',renderTags);
  $('addTag').addEventListener('click',()=>addTags($('tagInput').value));
  $('parentA').addEventListener('change',()=>{renderB();renderAll();});
  $('parentB').addEventListener('change',renderAll);
  $('historyFilter').addEventListener('change',renderHistory);
  $('savedNamePicker').addEventListener('change',e=>{const n=byName(e.target.value);if(n){nameFields(n);status('Saved name and details loaded.');}else $('newName').click();});
  $('goSims').addEventListener('click',()=>{if(parent!==window)parent.postMessage({type:'simscapades-names-go-sims'},location.origin);else location.href='./palate.html';});
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-add-tag'))addTags(b.dataset.addTag);
    else if(b.hasAttribute('data-remove-tag')){draftTags.splice(Number(b.dataset.removeTag),1);renderTags();}
    else if(b.dataset.open){const n=byName(b.dataset.open);if(n){nameFields(n);status('Saved name and reactions loaded.');$('babyName').scrollIntoView({block:'nearest'});}}
    else if(b.dataset.star)toggleStar(b.dataset.sim,b.dataset.star,b.dataset.pool);
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.dataset.manual&&REACTIONS.includes(el.value)){
      const next=structuredClone(state),p=profile(next,el.dataset.sim),n=byName(el.dataset.manual),pool=el.dataset.pool||n?.pool,r=reactionFor(p,n,pool);
      if(r){r.verdict=el.value;r.manual=true;addLoved(p,n,r,pool);if(commit(next)){renderAll();status('Personal opinion saved. Their underlying tastes are unchanged.');}}
    }else if(el.hasAttribute('data-pref')){
      const next=structuredClone(state),p=profile(next,el.dataset.sim),v=Number(el.value),pref=p?.prefs[Number(el.dataset.pref)];
      if(pref&&Number.isInteger(v)&&v>=-2&&v<=2){pref.v=v;if(commit(next)){renderAll();status('Preference updated. Existing opinions remain saved until re-evaluated.');}}
    }
  });
  $('exportNames').addEventListener('click',()=>{
    if(blocked){status('Saved data is unreadable. Restore a backup first.',true);return;}
    const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download='little-names-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  });
  $('importNames').addEventListener('click',()=>$('importFile').click());
  $('importFile').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{if(file.size>10*1024*1024)throw Error('Backup is larger than 10 MB.');const next=validate(JSON.parse(await file.text()));
      if(!confirm('Replace Little Names data with this backup? Your Palate, recipes and previous relationships will not be changed.'))return;
      if(commit(next,true)){activeName='';refreshSims();renderTags();renderAll();status('Little Names backup restored.');}
    }catch(err){status('Could not restore backup: '+err.message,true);}
  });
  window.addEventListener('storage',e=>{
    if(e.key===SIM_KEY||e.key===null){refreshSims();renderAll();}
    if(e.key===KEY){load();refreshSims();renderTags();renderAll();}
  });
  window.addEventListener('message',e=>{
    if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='simscapades-names-open')return;
    load();refreshSims(typeof e.data.simId==='string'?e.data.simId:undefined);renderTags();renderAll();
  });
  load();refreshSims();renderTags();renderAll();
  if(typeof ResizeObserver==='function')new ResizeObserver(announceHeight).observe(document.querySelector('.names-shell'));
  window.addEventListener('load',announceHeight);window.addEventListener('resize',announceHeight);
})();
