(()=>{'use strict';
const KEY='little-sim-kitchen-bitlife-challenges-v1';
const PALATE_KEY='ts4-the-palate-v1';
const seed=Array.isArray(window.BITLIFE_CHALLENGE_SEED)?window.BITLIFE_CHALLENGE_SEED:[];
const $=id=>document.getElementById(id);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=s=>String(s).toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const defaultState=()=>({version:1,custom:[],progress:{},notes:{},assignments:Object.create(null),selectedId:'',currentId:''});
function cleanAssignments(value){
 const out=Object.create(null);
 if(value&&typeof value==='object'&&!Array.isArray(value))for(const [id,a] of Object.entries(value)){
  if(a&&typeof a.simId==='string'&&a.simId&&typeof a.simName==='string'&&typeof a.challengeName==='string')out[id]={simId:a.simId,simName:a.simName,challengeName:a.challengeName};
 }
 return out;
}
function getSims(){
 try{const data=JSON.parse(localStorage.getItem(PALATE_KEY));return Array.isArray(data?.sims)?data.sims.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string').sort((a,b)=>a.name.localeCompare(b.name)):[];}catch(_){return []}
}
function load(){
 try{
  const found=JSON.parse(localStorage.getItem(KEY));
  if(found&&found.version===1&&Array.isArray(found.custom)&&found.progress&&typeof found.progress==='object'&&found.notes&&typeof found.notes==='object'){
   return {...defaultState(),...found,assignments:cleanAssignments(found.assignments),custom:found.custom.filter(c=>c&&typeof c.name==='string'&&typeof c.id==='string').slice(0,20000)};
  }
 }catch(_){}
 return defaultState();
}
let state=load(),term='',statusFilter='all',yearFilter='all',limit=60,toastTimer=null;
const all=()=>[...seed,...state.custom];
const find=id=>all().find(x=>x.id===id);
const status=id=>['started','completed','skipped'].includes(state.progress[id])?state.progress[id]:'unplayed';
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(state));return true}
 catch(_){alert('This browser could not save challenge data. Check your available storage and export a backup.');return false}
}
function toast(message){
 const node=$('toast');node.textContent=message;node.classList.add('show');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),3500);
}
function assignment(id){return state.assignments[id]||null}
function assignedName(id,sims){const a=assignment(id);if(!a)return '';return sims.find(s=>s.id===a.simId)?.name||a.simName+' (profile unavailable)'}
function simOptions(c,sims){
 const a=assignment(c.id),current=a?.simId||'';
 return '<option value="">Unassigned</option>'+sims.map(s=>'<option value="'+escapeHtml(s.id)+'"'+(s.id===current?' selected':'')+'>'+escapeHtml(s.name)+'</option>').join('')+
 (current&&!sims.some(s=>s.id===current)?'<option value="'+escapeHtml(current)+'" selected>'+escapeHtml(a.simName+' (profile unavailable)')+'</option>':'');
}
function stats(){
 const items=all();$('totalCount').textContent=String(items.length);
 for(const type of ['unplayed','started','completed'])$(type+'Count').textContent=String(items.filter(x=>status(x.id)===type).length);
}
function results(){
 const query=term.trim().toLocaleLowerCase();
 return all().filter(c=>(!query||c.name.toLocaleLowerCase().includes(query))&&
   (statusFilter==='all'||status(c.id)===statusFilter)&&
   (yearFilter==='all'||(yearFilter==='custom'?!!c.custom:String(c.year)===yearFilter)))
  .sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));
}
function renderList(){
 const items=results(),sims=getSims();
 $('listCount').textContent=items.length+' matching '+(items.length===1?'challenge':'challenges');
 $('challengeList').innerHTML=items.slice(0,limit).map(c=>{
  const s=status(c.id),linked=assignedName(c.id,sims);
  return '<button type="button" class="item '+(state.selectedId===c.id?'active':'')+'" data-select="'+escapeHtml(c.id)+'"><span><strong>'+escapeHtml(c.name)+'</strong><small>'+escapeHtml(c.custom?'Your addition':String(c.year))+(linked?' · '+escapeHtml(linked):'')+'</small></span><span class="tag '+s+'">'+
  ({unplayed:'Unplayed',started:'In progress',completed:'Completed',skipped:'Skipped'}[s])+'</span></button>';
 }).join('')||'<div class="empty">No matching challenges. Try different search terms or filters.</div>';
 $('showMore').classList.toggle('hidden',items.length<=limit);
}
function renderDetail(){
 const c=find(state.selectedId);
 if(!c){
  $('detail').innerHTML='<h2>Choose a storyline</h2><p class="muted">Click Randomise or select a challenge from the archive. Mark completed challenges to keep them out of future random draws.</p>';
  return;
 }
 const sims=getSims(),s=status(c.id),year=c.custom?'Your own challenge':c.year+' · Original BitLife release';
 $('detail').innerHTML=
 '<div class="eyebrow">'+escapeHtml(year)+'</div>'+
 '<h2>'+escapeHtml(c.name)+'</h2>'+
 '<div class="buttons"><span class="tag '+s+'">'+escapeHtml({unplayed:'Unplayed',started:'In progress',completed:'Completed',skipped:'Skipped'}[s])+'</span>'+
 (state.currentId===c.id?'<span class="tag started">Current storyline</span>':'')+'</div>'+
 '<div class="buttons" style="margin:15px 0 0">'+
 '<button type="button" class="btn" data-status="started">Start challenge</button>'+
 '<button type="button" class="btn secondary small" data-status="completed">Complete</button>'+
 '<button type="button" class="btn danger small" data-status="skipped">Skip</button>'+
 '<button type="button" class="btn ghost small" data-status="unplayed">Reset to unplayed</button></div>'+
 '<div class="field"><label for="assignedSim">Assigned Sim</label>'+
 '<select id="assignedSim">'+simOptions(c,sims)+'</select>'+
 '<p class="tiny" id="simLinkHint">'+(sims.length?'Choose a Sim from The Palate. You can change or remove the link at any time.':'Create a Sim in The Palate → My Sims, then return here to link them.')+'</p></div>'+
 '<div class="notice">The original objectives and dates are on the <a href="https://bitlife-life-simulator.fandom.com/wiki/Challenges" target="_blank" rel="noopener noreferrer">BitLife challenge wiki</a>. Find this title there, then adapt its goals for The Sims 4. This tracker does not automatically import or change the original objectives.</div>'+
 '<div class="field"><label for="simsNotes">Your Sims 4 adaptation, rules and story notes</label>'+
 '<textarea id="simsNotes" rows="8" maxlength="10000" placeholder="Starting Sim, careers, aspirations, relationships, milestones, mods, restrictions…">'+escapeHtml(state.notes[c.id]||'')+'</textarea></div>'+
 '<div class="buttons" style="margin-top:12px">'+
 '<button type="button" class="btn secondary small" id="saveNotes">Save notes</button>'+
 '<button type="button" class="btn ghost small" id="copySelected">Copy name</button>'+
 (c.custom?'<button type="button" class="btn danger small" id="deleteCustom">Delete custom challenge</button>':'')+
 '</div><p class="tiny" style="margin-top:14px">Challenge progress and notes belong to your Sims 4 save, not your BitLife account.</p>';
}
function render(){stats();renderList();renderDetail()}
function changeStatus(next){
 const c=find(state.selectedId);if(!c)return;
 if(next==='unplayed'){delete state.progress[c.id];if(state.currentId===c.id)state.currentId=''}
 else{
  state.progress[c.id]=next;
  if(next==='started')state.currentId=c.id;
  else if(state.currentId===c.id)state.currentId='';
 }
 if(save()){render();toast('Challenge status updated.')}
}
function pick(){
 const eligible=all().filter(c=>status(c.id)==='unplayed');
 if(!eligible.length){toast('No unplayed challenges remain. Reset a completed or skipped one to return it to the randomiser.');return}
 let index;
 if(typeof crypto!=='undefined'&&crypto.getRandomValues){
  const values=new Uint32Array(1),range=4294967296;
  const bound=range-range%eligible.length;
  do{crypto.getRandomValues(values)}while(values[0]>=bound);
  index=values[0]%eligible.length;
 }else index=Math.floor(Math.random()*eligible.length);
 const c=eligible[index];
 state.selectedId=c.id;state.currentId=c.id;state.progress[c.id]='started';
 if(save()){render();$('detail').scrollIntoView({behavior:'smooth',block:'start'});toast('Picked: '+c.name);}
}
function choose(id){if(!find(id))return;state.selectedId=id;if(save())render()}
function formatForPerchance(items){return items.map(c=>'  '+c.name).join('\n')}
function copy(text){
 if(!text){toast('No entries to copy.');return}
 const fallback=()=>{
  const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';
  document.body.append(area);area.focus();area.select();
  const ok=document.execCommand('copy');area.remove();toast(ok?'Copied to clipboard.':'Copy failed. Please try in another browser.');
 };
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>toast('Copied to clipboard.'),fallback);
 else fallback();
}
function addCustom(){
 const raw=$('customNames').value.split(/\r?\n/).map(x=>x.trim().slice(0,140)).filter(Boolean);
 if(!raw.length){toast('Paste at least one challenge name.');return}
 const keys=new Set(all().map(x=>slug(x.name)));let added=0,last='';
 for(const text of raw){
  const name=/\bchallenge$/i.test(text)?text:text+' Challenge',key=slug(name);
  if(!key||keys.has(key))continue;
  keys.add(key);const id='custom-'+Date.now()+'-'+(++added)+'-'+Math.random().toString(36).slice(2);
  state.custom.push({id,name,year:0,custom:true});last=id;
 }
 if(!added){toast('All of those challenges are already in your library.');return}
 $('customNames').value='';state.selectedId=last;statusFilter='all';yearFilter='all';term='';
 $('statusFilter').value='all';$('yearFilter').value='all';$('search').value='';
 if(save()){render();toast('Added '+added+' challenge'+(added===1?'':'s')+'.')}
}
function exportBackup(){
 const payload=JSON.stringify(state,null,2);
 const blob=new Blob([payload],{type:'application/json'});
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='simscapades-bitlife-'+new Date().toISOString().slice(0,10)+'.json';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),15000);toast('Challenge backup exported.');
}
async function restoreBackup(file){
 if(!file)return;
 if(file.size>6*1024*1024){toast('Challenge backup must be smaller than 6 MB.');return}
 try{
  const obj=JSON.parse(await file.text());
  if(!obj||obj.version!==1||!Array.isArray(obj.custom)||!obj.progress||typeof obj.progress!=='object'||!obj.notes||typeof obj.notes!=='object')throw Error('Invalid backup');
  if(!confirm('Restore challenges from this backup? Existing challenge progress, custom challenges, Sim links and notes will be replaced. Recipes and Sims are untouched.'))return;
  state={...defaultState(),custom:obj.custom.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&x.name.length<160).slice(0,20000),
    progress:obj.progress,notes:obj.notes,assignments:cleanAssignments(obj.assignments),selectedId:typeof obj.selectedId==='string'?obj.selectedId:'',
    currentId:typeof obj.currentId==='string'?obj.currentId:''};
  if(!find(state.selectedId))state.selectedId='';
  if(save()){render();toast('Challenge backup restored.')}
 }catch(_){toast('Invalid challenge backup. Nothing was imported.')}
}
$('randomPick').addEventListener('click',pick);
$('copyAll').addEventListener('click',()=>copy(formatForPerchance(all().slice().sort((a,b)=>a.name.localeCompare(b.name)))));
$('copyUnplayed').addEventListener('click',()=>copy(formatForPerchance(all().filter(c=>status(c.id)==='unplayed').sort((a,b)=>a.name.localeCompare(b.name)))));
$('search').addEventListener('input',e=>{term=e.target.value;limit=60;renderList()});
$('statusFilter').addEventListener('change',e=>{statusFilter=e.target.value;limit=60;renderList()});
$('yearFilter').addEventListener('change',e=>{yearFilter=e.target.value;limit=60;renderList()});
$('showMore').addEventListener('click',()=>{limit+=60;renderList()});
$('challengeList').addEventListener('click',e=>{const item=e.target.closest('[data-select]');if(item)choose(item.dataset.select)});
$('detail').addEventListener('click',e=>{
 const statusButton=e.target.closest('[data-status]');
 if(statusButton){changeStatus(statusButton.dataset.status);return}
 const c=find(state.selectedId);if(!c)return;
 if(e.target.id==='saveNotes'){state.notes[c.id]=$('simsNotes').value;if(save())toast('Sims 4 notes saved.')}
 if(e.target.id==='copySelected')copy('  '+c.name);
 if(e.target.id==='deleteCustom'){
  if(!c.custom||!confirm('Delete '+c.name+' from your custom challenges?'))return;
  state.custom=state.custom.filter(x=>x.id!==c.id);delete state.notes[c.id];delete state.progress[c.id];delete state.assignments[c.id];
  if(state.currentId===c.id)state.currentId='';state.selectedId='';
  if(save()){render();toast('Custom challenge deleted.')}
 }
});
$('detail').addEventListener('change',e=>{
 if(e.target.id==='assignedSim'){
  const c=find(state.selectedId);if(!c)return;
  const id=e.target.value,sim=getSims().find(s=>s.id===id);
  if(!id)delete state.assignments[c.id];
  else if(sim)state.assignments[c.id]={simId:sim.id,simName:sim.name,challengeName:c.name};
  else return;
  if(save()){renderList();toast(id?'Challenge linked to '+sim.name+'.':'Sim link removed.')}
 }
 if(e.target.id==='simsNotes'&&find(state.selectedId)){state.notes[state.selectedId]=e.target.value;save()}
});
window.addEventListener('storage',e=>{
 if(e.key!==PALATE_KEY&&e.key!==null)return;
 renderList();const c=find(state.selectedId),select=$('assignedSim'),hint=$('simLinkHint');
 if(c&&select){const sims=getSims();select.innerHTML=simOptions(c,sims);if(hint)hint.textContent=sims.length?'Choose a Sim from The Palate. You can change or remove the link at any time.':'Create a Sim in The Palate → My Sims, then return here to link them.'}
});
$('addCustom').addEventListener('click',addCustom);
$('export').addEventListener('click',exportBackup);
$('importBtn').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async e=>{const file=e.target.files?.[0];e.target.value='';await restoreBackup(file)});
if(!find(state.selectedId))state.selectedId=state.currentId&&find(state.currentId)?state.currentId:'';
render();
})();