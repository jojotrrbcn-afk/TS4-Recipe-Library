(() => {
'use strict';
const api=window.PalatePlannerBridge;
if(!api)return;
const meals=[
  ['breakfast','Breakfast / Brunch'],
  ['lunch','Lunch'],
  ['dinner','Dinner'],
  ['snack','Snack'],
  ['dessert','Dessert']
];
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const drinkCategory='drinks';
const drinkSlot=(day,meal)=>day+':'+meal+':drink';
const isDrinkSlot=slot=>slot.endsWith(':drink');
let simId='',week='',selected='',drag=null;

function keyForDate(date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
function dateFromKey(key){
  const m=String(key).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m?new Date(+m[1],+m[2]-1,+m[3]):new Date();
}
function mondayOf(date){
  const d=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  d.setDate(d.getDate()-(d.getDay()+6)%7);
  return keyForDate(d);
}
function currentWeek(){if(!week)week=mondayOf(new Date());return week}
function storage(){
  const state=api.getState();
  if(!state.mealPlans||typeof state.mealPlans!=='object'||Array.isArray(state.mealPlans))state.mealPlans={};
  return state.mealPlans;
}
function currentSim(){
  const sims=api.getState().sims;
  if(!sims.some(s=>s.id===simId))simId=sims[0]?.id||'';
  return sims.find(s=>s.id===simId);
}
function currentPlan(){
  const sim=currentSim();
  return sim?storage()[sim.id+'::'+currentWeek()]:null;
}
function recipeMeal(recipe){
  const source=api.clean(recipe.kitchenMeal||'');
  const types=Array.isArray(recipe.types)?recipe.types.map(api.clean):[];
  const tags=source&&!['other','ingredient','baking'].includes(source)?[source]:types;
  if(recipe.kind==='Drink'||tags.includes('drink')||tags.includes('drinks'))return 'drinks';
  if(tags.includes('breakfast')||tags.includes('brunch'))return 'breakfast';
  for(const [key] of meals){
    if(key!=='breakfast'&&key!=='drinks'&&tags.includes(key))return key;
  }
  return '';
}
function candidates(sim){
  api.pvals(sim);
  return api.getState().recipes.filter(recipe=>Number(sim.ratings[recipe.id]?.score)>=3&&recipeMeal(recipe));
}
function shuffled(source){
  const arr=source.slice();
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(api.rand()*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}
function groupsFor(sim){
  const suitable=candidates(sim),groups={};
  for(const [key] of [...meals,[drinkCategory,'Drinks']]){
    const recipes=suitable.filter(r=>recipeMeal(r)===key);
    groups[key]={
      tiers:[5,4,3].map(score=>({score,weight:score===5?5:score===4?3:1,
        pool:recipes.filter(r=>Number(sim.ratings[r.id]?.score)===score).map(r=>r.id),bag:[],last:''}))
    };
  }
  return groups;
}
function drawFrom(group,previousId){
  const tiers=group.tiers.filter(tier=>tier.pool.length);
  if(!tiers.length)return '';
  // Preserve the original 5:3:1 weighting for loved, liked and neutral recipes.
  const total=tiers.reduce((sum,tier)=>sum+tier.weight,0);
  let roll=api.rand()*total,chosenTier=tiers[tiers.length-1];
  for(const tier of tiers){
    roll-=tier.weight;
    if(roll<0){chosenTier=tier;break}
  }
  if(!chosenTier.bag.length){
    chosenTier.bag=shuffled(chosenTier.pool);
    if(chosenTier.bag.length>1&&chosenTier.bag[0]===chosenTier.last){
      const index=chosenTier.bag.findIndex(id=>id!==chosenTier.last);
      [chosenTier.bag[0],chosenTier.bag[index]]=[chosenTier.bag[index],chosenTier.bag[0]];
    }
  }
  const alternative=chosenTier.bag.length>1?
    chosenTier.bag.findIndex(id=>id!==previousId&&id!==chosenTier.last):-1;
  const choice=chosenTier.bag.splice(alternative<0?0:alternative,1)[0];
  chosenTier.last=choice;
  return choice;
}
function makeDrinkSlots(sim,previous,groups=groupsFor(sim)){
  const result={};
  for(let d=0;d<7;d++){
    for(const [mealKey] of meals){
      const slot=drinkSlot(d,mealKey);
      result[slot]=drawFrom(groups[drinkCategory],previous?.[slot]||'');
    }
  }
  return result;
}
function makeSlots(sim,previous){
  const groups=groupsFor(sim),slots={};
  for(let d=0;d<7;d++){
    for(const [key] of meals){
      const slot=d+':'+key;
      slots[slot]=drawFrom(groups[key],previous?.[slot]||'');
    }
  }
  Object.assign(slots,makeDrinkSlots(sim,previous,groups));
  return slots;
}
// Add companion drinks to previously generated plans without changing any saved
// meals. Keep the old once-daily drink as the dinner drink for that day.
function ensureDrinkSlots(sim,plan){
  if(!plan?.slots||plan.drinkPairingVersion===1)return;
  const oldSlots=plan.slots,oldVersion=plan.drinkPairingVersion;
  const proposed=makeDrinkSlots(sim,oldSlots),added=[];
  for(let d=0;d<7;d++){
    for(const [mealKey] of meals){
      const key=drinkSlot(d,mealKey);
      if(Object.prototype.hasOwnProperty.call(oldSlots,key))continue;
      const legacy=d+':drinks';
      oldSlots[key]=mealKey==='dinner'&&typeof oldSlots[legacy]==='string'&&oldSlots[legacy]
        ?oldSlots[legacy]:proposed[key];
      added.push(key);
    }
  }
  plan.drinkPairingVersion=1;
  if(!api.save()){
    for(const key of added)delete oldSlots[key];
    if(oldVersion===undefined)delete plan.drinkPairingVersion;
    else plan.drinkPairingVersion=oldVersion;
  }
}
function generate(){
  const sim=currentSim();
  if(!sim)return;
  if(!candidates(sim).length){
    api.toast('Taste-test recipes first. Meal plans use saved neutral, liked and loved opinions.');
    return;
  }
  const all=storage(),key=sim.id+'::'+currentWeek(),old=all[key];
  all[key]={simId:sim.id,weekStart:currentWeek(),slots:makeSlots(sim,old?.slots||{}),drinkPairingVersion:1,createdAt:new Date().toISOString()};
  if(!api.save()){if(old)all[key]=old;else delete all[key];return}
  selected='';
  api.render();
  api.toast(old?'Weekly menu randomised again.':'Weekly menu saved.');
}
function changeWeek(amount){
  const date=dateFromKey(currentWeek());
  date.setDate(date.getDate()+amount*7);
  week=keyForDate(date);
  selected='';
  api.render();
}
function move(from,to){
  const sim=currentSim(),plan=currentPlan();
  if(!sim||!plan?.slots||from===to||isDrinkSlot(from)!==isDrinkSlot(to))return false;
  if(!Object.prototype.hasOwnProperty.call(plan.slots,from)||!Object.prototype.hasOwnProperty.call(plan.slots,to))return false;
  const allowed=new Set(candidates(sim).map(r=>r.id));
  if(!allowed.has(plan.slots[from]))return false;
  const source=plan.slots[from],target=plan.slots[to]||'';
  plan.slots[from]=target;
  plan.slots[to]=source;
  if(!api.save()){plan.slots[from]=source;plan.slots[to]=target;return false}
  selected='';
  api.render();
  api.toast('Meal moved and saved.');
  return true;
}
function selectSlot(slot){
  const sim=currentSim(),plan=currentPlan();
  if(!sim||!plan?.slots||!Object.prototype.hasOwnProperty.call(plan.slots,slot))return;
  if(selected){
    const from=selected;
    selected='';
    if(from!==slot){if(!move(from,slot))api.render();return}
    api.render();
    return;
  }
  if(!new Set(candidates(sim).map(r=>r.id)).has(plan.slots[slot]))return;
  selected=slot;
  api.render();
}
function renderPlanSlot(slot,dayLabel,mealLabel,plan,sim,byId){
  const id=plan.slots?.[slot]||'',r=byId.get(id),isDrink=isDrinkSlot(slot);
  const stillExists=id?api.getState().recipes.some(x=>x.id===id):false;
  let content='';
  if(r){
    const score=Number(sim.ratings[r.id]?.score);
    const ratingName=score===5?'Loved':score===4?'Liked':'Neutral';
    const status=score===5?'love':score===4?'like':'neutral';
    const favourite=api.isFavouriteRecipe(sim,r);
    content='<span class="plan-dish">'+api.esc(r.name)+'</span>'+
      '<span class="plan-rating '+status+'">'+(favourite?'★ ':'')+ratingName+'</span>';
  }else if(id){
    content='<span class="plan-no-food">'+
      (stillExists?'Opinion changed':'Recipe unavailable')+
      '<small>Randomise again</small></span>';
  }else{
    content='<span class="plan-no-food">'+(isDrink?'No rated drink yet':'Not yet planned')+'</span>';
  }
  const isSelected=selected===slot;
  const typeClass=isDrink?' plan-drink-slot':'';
  const title=isDrink?'Drag or click to swap this drink with another drink':
    'Drag or click to swap this food with another food';
  return '<button type="button" class="plan-slot'+typeClass+(isSelected?' selected':'')+
    '" data-plan-slot="'+api.esc(slot)+'" '+(r?'draggable="true"':'')+
    ' aria-pressed="'+isSelected+'" aria-label="'+api.esc(dayLabel+', '+mealLabel+': '+(r?r.name:id?'unavailable':'empty'))+
    '" title="'+title+'">'+(isDrink?'<span class="plan-drink-label">♧ Drink</span>':'')+content+'</button>';
}
function render(){
  const sim=currentSim(),start=dateFromKey(currentWeek());
  const end=new Date(start.getFullYear(),start.getMonth(),start.getDate()+6);
  const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'});
  const weekLabel=dateFormat.format(start)+' – '+dateFormat.format(end);
  const plan=currentPlan(),suitable=sim?candidates(sim):[];
  if(sim&&plan)ensureDrinkSlots(sim,plan);
  const byId=new Map(suitable.map(r=>[r.id,r]));
  const counts={5:0,4:0,3:0};
  suitable.forEach(recipe=>{counts[Number(sim.ratings[recipe.id].score)]++});

  let output=api.section('Weekly meal plan','Your personalised week at a glance, with a drink beside every meal, snack and dessert.')+
    '<div class="card plan-top"><div class="plan-controls"><div class="field"><label for="plan-sim">Whose menu?</label><select id="plan-sim">'+
    api.opts(api.getState().sims,sim?.id||'','Choose a Sim')+'</select></div>'+
    '<div class="plan-week"><button type="button" class="btn ghost small" data-plan-action="previous" aria-label="Previous week">←</button>'+
    '<strong>Week of '+api.esc(weekLabel)+'</strong>'+
    '<button type="button" class="btn ghost small" data-plan-action="next" aria-label="Next week">→</button></div></div>'+
    '<div class="plan-legend" aria-label="Meal selection priorities">'+
    '<span><i class="legend-dot love"></i><b>Loved</b> · 5 chances</span>'+
    '<span><i class="legend-dot like"></i><b>Liked</b> · 3 chances</span>'+
    '<span><i class="legend-dot neutral"></i><b>Neutral</b> · 1 chance</span>'+
    '</div>'+
    '<p class="plan-help">The randomiser chooses from a Sim’s <b>saved taste ratings</b>. Loved recipes are most likely, liked recipes follow, and neutral foods occasionally appear. Untested, disliked and hated recipes are excluded. If only one suitable dish or drink exists for a slot, it repeats as needed. Each food slot gets its own drink; drinks must also be taste-tested first.</p>'+
    '<div class="plan-generate"><button type="button" class="btn" data-plan-action="generate"'+(!sim||!suitable.length?' disabled':'')+'>'+
    (plan?'↻ Randomise again':'✦ Create weekly menu')+'</button>'+
    (sim?'<span class="plan-count">'+counts[5]+' loved · '+counts[4]+' liked · '+counts[3]+' neutral recipes</span>':'')+
    '</div>';

  if(!sim)return output+'<div class="empty plan-empty"><strong>No Sims yet</strong>Create a Sim under My Sims to begin planning meals.</div></div>';
  if(!suitable.length)return output+'<div class="empty plan-empty"><strong>No saved recipe opinions yet</strong>Use Taste test to discover recipes this Sim loves, likes or feels neutral about.</div></div>';
  if(!plan)return output+'<div class="empty plan-empty"><strong>Ready to plan '+api.esc(sim.name)+'’s week?</strong>Choose Create weekly menu to fill the table.</div></div>';

  if(selected)output+='<p class="plan-selected" role="status">Slot selected. Click another food slot to swap meals, or another drink slot to swap beverages. Click this slot again to cancel.</p>';
  output+='</div><div class="plan-table-scroll" role="region" tabindex="0" aria-label="Weekly meal timetable, scroll horizontally for more days">'+
    '<table class="plan-table"><thead><tr><th scope="col" class="plan-corner">MEAL <span>✿</span></th>';
  for(let d=0;d<7;d++){
    const day=new Date(start.getFullYear(),start.getMonth(),start.getDate()+d);
    output+='<th scope="col"><span class="day-name">'+days[d]+'</span><span class="day-date">'+api.esc(dateFormat.format(day))+'</span></th>';
  }
  output+='</tr></thead><tbody>';

  for(const [mealKey,mealName] of meals){
    output+='<tr><th scope="row" class="plan-row-label"><span class="meal-symbol" aria-hidden="true">'+
      ({breakfast:'☀',lunch:'◒',dinner:'✦',snack:'✿',dessert:'♡'}[mealKey])+
      '</span><span>'+api.esc(mealName)+'</span></th>';
    for(let d=0;d<7;d++){
      const foodSlot=d+':'+mealKey,beverageSlot=drinkSlot(d,mealKey);
      output+='<td class="plan-meal-cell"><div class="plan-meal-pair">'+
        renderPlanSlot(foodSlot,days[d],mealName,plan,sim,byId)+
        renderPlanSlot(beverageSlot,days[d],mealName+' drink',plan,sim,byId)+
        '</div></td>';
    }
    output+='</tr>';
  }
  output+='</tbody></table></div>'+
    '<p class="plan-footer"><span aria-hidden="true">↔</span> Scroll sideways to see every day on smaller screens. Every meal, snack and dessert has its own paired drink. Drag food to another food slot or a drink to another drink slot; on touchscreens or with a keyboard, select a slot and then its destination. Changes save automatically, and Randomise again replaces this week’s plan.</p>';
  return output;
}
document.addEventListener('click',e=>{
  const slot=e.target.closest?.('[data-plan-slot]');
  if(slot){selectSlot(slot.dataset.planSlot);return}
  const button=e.target.closest?.('[data-plan-action]');
  if(!button)return;
  switch(button.dataset.planAction){
    case 'generate':generate();break;
    case 'previous':changeWeek(-1);break;
    case 'next':changeWeek(1);break;
  }
});
document.addEventListener('change',e=>{
  if(e.target.id!=='plan-sim')return;
  simId=e.target.value;
  selected='';
  api.render();
});
document.addEventListener('dragstart',e=>{
  const slot=e.target.closest?.('[data-plan-slot]');
  if(!slot)return;
  const sim=currentSim(),plan=currentPlan();
  if(!sim||!plan||!new Set(candidates(sim).map(r=>r.id)).has(plan.slots[slot.dataset.planSlot])){
    e.preventDefault();return;
  }
  drag={slot:slot.dataset.planSlot,simId:sim.id,week:currentWeek()};
  e.dataTransfer.effectAllowed='move';
  e.dataTransfer.setData('text/plain',drag.slot);
  slot.classList.add('dragging');
});
document.addEventListener('dragover',e=>{
  const slot=e.target.closest?.('[data-plan-slot]');
  if(!slot||!drag)return;
  e.preventDefault();
  e.dataTransfer.dropEffect='move';
  slot.classList.add('drag-over');
});
document.addEventListener('dragleave',e=>{
  const slot=e.target.closest?.('[data-plan-slot]');
  if(slot&&!slot.contains(e.relatedTarget))slot.classList.remove('drag-over');
});
document.addEventListener('drop',e=>{
  const target=e.target.closest?.('[data-plan-slot]');
  if(!target||!drag)return;
  e.preventDefault();
  const from=drag;drag=null;
  if(currentSim()?.id!==from.simId||currentWeek()!==from.week)return;
  selected='';
  move(from.slot,target.dataset.planSlot);
});
document.addEventListener('dragend',()=>{
  drag=null;
  document.querySelectorAll('.plan-slot.dragging,.plan-slot.drag-over').forEach(el=>el.classList.remove('dragging','drag-over'));
});
window.PalateMealPlanner={render,generate,move,createPlanSlots:makeSlots,recipeMeal};
})();