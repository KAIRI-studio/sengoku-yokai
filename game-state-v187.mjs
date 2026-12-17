import{normalizeRecords,recordClear}from'./companion-info-v144.mjs';
import{createRound,normalizeRound,roundScore,ROUND_SIZE,REWARD,questionFor,createReviewRound}from'./quiz-bank-v178.mjs';
import{getStage}from'./expansion-v182.mjs';
import{allies}from'./catalog-v182.mjs';
const KEY='sengoku-yokai-progress-v070',LEGEND_BACKUP=KEY+'-before-legend-rules-v180',ids=allies.map(a=>a.id),starter=['ashigaru','kazutoyo'];
export const TEST_UNLOCKS=false;
export const LEGEND_GUARANTEE=25;
const MAX_PITY=LEGEND_GUARANTEE-1;
export let storageOK=true;
let data={legendRulesVersion:1,pity:0,coins:100,owned:[...starter],team:[...starter],wins:0,cleared:[],selectedStage:1,quiz:null,reviewIds:[],records:{}};
let savedRaw=null,stale=false;
try{savedRaw=localStorage.getItem(KEY);let saved=JSON.parse(savedRaw||'null');if(saved&&Array.isArray(saved.owned)&&Array.isArray(saved.team)){if(saved.legendRulesVersion!==1){try{if(!localStorage.getItem(LEGEND_BACKUP))localStorage.setItem(LEGEND_BACKUP,JSON.stringify(saved));const legends=new Set(allies.filter(a=>a.rarity==='legend').map(a=>a.id));saved={...saved,legendRulesVersion:1,owned:saved.owned.filter(id=>!legends.has(id)),team:[...new Set([...starter,...saved.team.filter(id=>!legends.has(id))])].slice(0,6)};if(localStorage.getItem(KEY)!==savedRaw)throw Error('changed');localStorage.setItem(KEY,JSON.stringify(saved));savedRaw=JSON.stringify(saved)}catch{storageOK=false}}data={pity:Number.isInteger(saved.pity)?Math.max(0,Math.min(MAX_PITY,saved.pity)):0,legendRulesVersion:saved.legendRulesVersion===1?1:0,coins:Number.isFinite(saved.coins)?Math.max(0,Math.floor(saved.coins)):100,owned:[...new Set([...starter,...saved.owned.filter(id=>ids.includes(id))])],team:[],wins:Math.max(0,Number(saved.wins)||0),cleared:Array.isArray(saved.cleared)?[...new Set(saved.cleared.filter(n=>Number.isInteger(n)&&n>=1&&n<=5))]:Number(saved.wins)>0?[1]:[],selectedStage:Number(saved.selectedStage)||1,quiz:normalizeRound(saved.quiz),reviewIds:Array.isArray(saved.reviewIds)?[...new Set(saved.reviewIds.filter(id=>!!questionFor(id)))]:[],records:normalizeRecords(saved.records)};if(!Array.isArray(saved.reviewIds)&&data.quiz)data.reviewIds=[...new Set(data.quiz.answers.flatMap((choice,i)=>data.quiz.items[i].order[choice]===0?[]:[data.quiz.items[i].id]))];data.team=[...new Set(['ashigaru',...saved.team.filter(id=>TEST_UNLOCKS?ids.includes(id):data.owned.includes(id))])].slice(0,6)}else{if(savedRaw!==null)storageOK=false;const legacy=JSON.parse(localStorage.getItem('sengoku-yokai-team-v1')||'null');if(Array.isArray(legacy)){data.team=[...new Set(['ashigaru',...legacy.filter(id=>ids.includes(id))])].slice(0,6);data.team=data.team.filter(id=>starter.includes(id));data.owned=[...starter]}}}catch{storageOK=false}
if(!stageUnlocked(data.selectedStage))data.selectedStage=[1,2,3,4,5].find(id=>!data.cleared.includes(id))||5;
function notifySave(){globalThis.document?.dispatchEvent(new Event("kairi-save"))}
// Compare the exact input, including fields from older versions. Never merge rewards.
function currentSave(){
 if(stale)return false;
 if(localStorage.getItem(KEY)===savedRaw)return true;
 stale=true;
 if(globalThis.document){
  const dialog=document.createElement('dialog');
  dialog.id='save-conflict';
  dialog.setAttribute('aria-labelledby','conflict-title');
  dialog.setAttribute('aria-describedby','conflict-note');
  dialog.innerHTML=`<div class="save-message">
    <img src="./assets/standing-nobunaga-v111.webp" alt="">
    <div><strong id="conflict-title">きろくが かわったよ</strong>
    <p id="conflict-note">ほかの がめんで すすんだよ。<br>あたらしい きろくを よみなおそう。</p></div>
  </div>
  <button type="button" autofocus><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/></svg>よみなおす</button>`;
  dialog.oncancel=e=>e.preventDefault();
  dialog.querySelector('button').onclick=()=>location.reload();
  document.body.append(dialog);
  dialog.showModal();
 }
 return false;
}
export function withProgressLock(action){
 return globalThis.navigator?.locks ? navigator.locks.request(KEY,action) : action();
}
function save(){
 if(!storageOK||stale)return;
 const raw=JSON.stringify(data);
 function reportFailure(){
  storageOK=false;
  globalThis.document?.dispatchEvent(new Event('progress-save-failed'));
 }
 function commit(){
  if(!storageOK||!currentSave())return;
  localStorage.setItem(KEY,raw);
  savedRaw=raw;
  notifySave();
 }
 try{withProgressLock(commit)?.catch(reportFailure)}catch{reportFailure()}
}
export const snapshot=()=>structuredClone({...data,collected:[...data.owned],owned:TEST_UNLOCKS?[...ids]:data.owned});
export const getLoadout=()=>[...data.team];
export function setTeam(team){if(!Array.isArray(team)||team.length>6||team[0]!=='ashigaru'||new Set(team).size!==team.length||team.some(id=>!(TEST_UNLOCKS?ids:data.owned).includes(id)))return false;data.team=[...team];save();return true}
function validStageId(id){return Number.isInteger(id)&&id>=1&&id<=5}
function previousStagesCleared(id,cleared){
 for(let previous=1;previous<id;previous++)if(!cleared.includes(previous))return false;
 return true;
}
export function stageUnlocked(id){return validStageId(id)&&(TEST_UNLOCKS||previousStagesCleared(id,data.cleared))}
export function selectStage(id){if(!stageUnlocked(id))return false;data.selectedStage=id;save();return true}
export function creditWin(stageId=1,seconds){if(!stageUnlocked(stageId))return 0;const reward=getStage(stageId).reward;data.records=recordClear(data.records,stageId,seconds);data.coins+=reward;data.wins++;if(!data.cleared.includes(stageId))data.cleared.push(stageId);if(stageId<5&&stageUnlocked(stageId+1))data.selectedStage=stageId+1;save();return reward}
export const rates=Object.freeze({legend:4,rare:27,normal:69});
export function chance(id){const a=allies.find(a=>a.id===id);if(!a||id==='ashigaru')return 0;return rates[a.rarity]/allies.filter(v=>v.id!=='ashigaru'&&v.rarity===a.rarity).length}
export function pull(random=Math.random){if(data.coins<100)return null;const r=Math.max(0,Math.min(.999999,random()))*100,rank=r<rates.legend?'legend':r<rates.legend+rates.rare?'rare':'normal',pool=allies.filter(a=>a.id!=='ashigaru'&&a.rarity===rank);const start=rank==='legend'?0:rank==='rare'?rates.legend:rates.legend+rates.rare;const index=Math.min(pool.length-1,Math.floor((r-start)/rates[rank]*pool.length));let id=pool[index].id;const missing=allies.filter(a=>a.rarity==='legend'&&!data.owned.includes(a.id));const guaranteed=missing.length>0&&(data.pity||0)>=MAX_PITY;if(guaranteed)id=missing[Math.min(missing.length-1,Math.floor(r/100*missing.length))].id;const isNew=!data.owned.includes(id);data.pity=allies.find(a=>a.id===id).rarity==='legend'&&isNew?0:Math.min(MAX_PITY,(data.pity||0)+1);data.coins-=100;if(isNew)data.owned.push(id);else data.coins+=30;save();return{id,isNew,guaranteed,refund:isNew?0:30}}

export const getQuiz=()=>data.quiz?structuredClone(data.quiz):null;
export function startQuiz(level='easy',random=Math.random){if(data.quiz&&data.quiz.answers.length<data.quiz.items.length)return getQuiz();data.quiz=createRound(level,random,data.quiz?.items.map(i=>i.id)||[]);save();return getQuiz()}
// The answer and its coin award share one save; stale/double clicks cannot award twice.
export function answerQuiz(roundId,index,choice){const r=data.quiz;if(!r||r.id!==roundId||index!==r.answers.length||index>=r.items.length||!Number.isInteger(choice)||choice<0||choice>2)return null;const correct=r.items[index].order[choice]===0;r.answers.push(choice);const qid=r.items[index].id;data.reviewIds=data.reviewIds.filter(id=>id!==qid);if(!correct)data.reviewIds.push(qid);const earned=correct?REWARD:0;data.coins+=earned;save();return{correct,earned,score:roundScore(r),saved:storageOK}}

export const getReviewIds=(level)=>[...data.reviewIds].filter(id=>!level||questionFor(id)?.level===level);
export const getStageRecord=id=>data.records[id]?{...data.records[id]}:null;
export function startReview(level='easy',random=Math.random){if(data.quiz&&data.quiz.answers.length<data.quiz.items.length)return getQuiz();const round=createReviewRound(getReviewIds(level),level,random);if(!round)return null;data.quiz=round;save();return getQuiz()}

export function exportProgress(){return JSON.stringify({game:'sengoku-yokai',version:1,savedAt:new Date().toISOString(),progress:data},null,2)}
export function validateProgress(text){
 const x=JSON.parse(text);if(x.game!=='sengoku-yokai'||x.version!==1)throw Error('このゲームのバックアップを えらんでね');const p=x.progress;
 if(!p||p.legendRulesVersion!==1||!Number.isSafeInteger(p.coins)||p.coins<0||p.coins>1e9||!Number.isSafeInteger(p.wins)||p.wins<0||!Array.isArray(p.owned)||p.owned.length>ids.length||p.owned.some(id=>!ids.includes(id))||!starter.every(id=>p.owned.includes(id))||new Set(p.owned).size!==p.owned.length||!Array.isArray(p.team)||!p.team.length||p.team.length>6||p.team[0]!=='ashigaru'||new Set(p.team).size!==p.team.length||p.team.some(id=>!p.owned.includes(id))||!Array.isArray(p.cleared)||p.cleared.length>5||!p.cleared.every(validStageId)||new Set(p.cleared).size!==p.cleared.length||!validStageId(p.selectedStage)||!previousStagesCleared(p.selectedStage,p.cleared))throw Error('バックアップの中身を かくにんできませんでした');
 return {legendRulesVersion:1,coins:p.coins,wins:p.wins,owned:[...p.owned],team:[...p.team],cleared:[...p.cleared],selectedStage:p.selectedStage,pity:Number.isInteger(p.pity)?Math.max(0,Math.min(MAX_PITY,p.pity)):0,quiz:normalizeRound(p.quiz),reviewIds:Array.isArray(p.reviewIds)?[...new Set(p.reviewIds.filter(id=>!!questionFor(id)))]:[],records:normalizeRecords(p.records)};
}
export function restoreProgress(text){const next=validateProgress(text);try{if(!currentSave())throw Error('changed');localStorage.setItem(KEY+'-before-restore',savedRaw??JSON.stringify(data));localStorage.setItem(KEY,JSON.stringify(next));savedRaw=JSON.stringify(next)}catch{throw Error('ほぞんできませんでした。今の きろくは かえていません')}data=next;storageOK=true;notifySave();return snapshot()}
