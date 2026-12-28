import { firebaseConfig, aiSettings } from './firebase-config.js';
import {chooseAvatarCrop} from './avatar-crop-ui.mjs?v=2.4';
import {chooseWideCrop} from './wide-crop-ui.mjs?v=2.4';
import {prepareImageSource} from './image-source.mjs?v=2.4';
import { COLORS, colorOf, safeText as e, shortId, formatDate, assertMatch, computeStats, aggregatePersonalStats, aggregateDeckWinRates, filterMatches, filteredMatchStats, matchDurationMs, manualDuration, dayStartMs, taipeiDate, trendDeckKey, battleTrends, dailyChampionships, trendViewport, nearestTrendIndex, MAX_TREND_ZOOM, matchTimeMs, matchDateValue, parsePlayedAt, sideRecordStats, deckDetailStats, topDecksByWinRate, sortDeckLibrary, playerWinStreak, streakTier, resolvePlayerDeckSelection, GUEST_PLAYER_ID, GUEST_DECK_ID, guestPlayer, personalGroupId, isGuestMatch, guestDeckLabel } from './core.mjs?v=2.11.0';
import { demoAdapter } from './demo-adapter.js?v=2.11.0';
import { QUICK_MATCH_LIMIT_MS, quickClock, mmss } from './quick-core.mjs?v=2.6';
import { progressionFromMatches, levelFromExperience, highestStreakAcrossGroups, unlockedStreakFrames, validFrameChoice, levelFrameFor, LEVEL_FRAME_THRESHOLDS, STREAK_FRAME_TIERS } from './progression.mjs?v=2.8.1';
import { deserializeTournamentRounds, tournamentPodium, tournamentPlacement, tournamentMedals, publicTournamentSnapshot, swissStandings, swissRoundLimit, isTournamentGuest } from './tournament-core.mjs?v=2.1';

const $=q=>document.querySelector(q);
const safeStoreGet=k=>{try{return localStorage.getItem(k)}catch{return null}};
const safeStoreSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const app=$('#app');
const configured=Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
const params=new URLSearchParams(location.search);
let adapter=null, unsub=()=>{}, historyUnsub=()=>{}, personalTournamentUnsub=()=>{}, tournamentRequestUnsub=()=>{}, toastTimer;
const defaultTrend=()=>({metric:'rate',interval:'day',cumulative:true,playerId:'',deckId:'',from:'',to:'',minGames:1,dayPage:0});
const state={trend:defaultTrend(),durationFilter:'',modalStack:[],user:null,profile:{},personalHistory:{},historyReady:false,personalTournaments:{},tournamentHistoryReady:false,tournamentHistoryRequested:false,historyStarted:false,myCard:null,playerCard:null,groupDetails:{},tournaments:[],tournamentRequests:[],myTournamentRequest:false,tournamentId:'',publicTournament:null,publicWatchError:'',groupId:'',groupIds:[],group:null,players:[],decks:[],matches:[],tab:'overview',modal:null,draft:{},filter:'ALL',deckSort:'rate',playerFilter:'',matchFrom:'',matchTo:'',inviteId:params.get('join')||'',authMode:'login',preview:false,rulesReply:'',rulesQuestion:'',rulesEdition:'繁體中文版',busy:false,quickMatches:[],quickSessionId:'',quickCreate:true,quickDraft:{},quickPending:null,quickResultOpen:false,quickHistorySearch:'',quickHistoryFrom:'',quickHistoryTo:'',quickHistoryLimit:5,rewardQueue:[],progressSyncing:false};
const player=id=>state.players.find(x=>x.id===id);
const playerName=id=>player(id)?.nickname||'未知玩家';
const deck=id=>state.decks.find(x=>x.id===id);
const deckName=id=>deck(id)?.name||'已封存牌組';
const battleDeckName=(m,side)=>guestDeckLabel(m,side)||deckName(m[side==='A'?'deckA':'deckB']);
const icon={overview:'◈',matches:'⚔',trends:'↗',decks:'▤',players:'♟',rules:'✦',quick:'⏱',tournaments:'🏆',groups:'⇄',profile:'◉',more:'☰'};
const pathIcon=(i)=>icon[i]||'◈';
// Cache statistics by source identity; avoid recalculating them for every avatar.
let groupStatsMemo={players:null,decks:null,matches:null,value:null};
const getStats=()=>{
 const m=groupStatsMemo;
 if(m.players===state.players&&m.decks===state.decks&&m.matches===state.matches&&m.value)return m.value;
 const value=computeStats(state.players,state.decks,state.matches);
 groupStatsMemo={players:state.players,decks:state.decks,matches:state.matches,value};
 return value;
};
let cachedStreakMatches=null,streakCache=new Map();
function groupStreak(uid){
 if(cachedStreakMatches!==state.matches){cachedStreakMatches=state.matches;streakCache.clear();}
 if(!streakCache.has(uid))streakCache.set(uid,playerWinStreak(uid,state.matches));
 return streakCache.get(uid);
}
let renderScheduled=false,historyStartTimer=null;
function scheduleRender(){
 if(renderScheduled)return;
 renderScheduled=true;
 requestAnimationFrame(()=>{renderScheduled=false;if(state.user)render()});
}
const inMatchForm=()=>['match','match-edit','match-edit-timed','match-edit-tournament'].includes(state.modal);
async function requestPlayerDecks(uid){
 if(!uid||uid===GUEST_PLAYER_ID||isTournamentGuest(uid)||uid===state.user?.uid||!state.groupId||
    typeof adapter?.loadPlayerDecks!=='function')return;
 const gid=state.groupId;
 await adapter.loadPlayerDecks(gid,uid);
 if(gid!==state.groupId)return;
 if(state.quickResultOpen||(state.modal&&!['match-detail','player','tournament-match'].includes(state.modal)&&!inMatchForm()))return;
 if(inMatchForm()){
   const d=state.draft;
   // Preserve edits made while an opponent's deck library was loading.
   const form=document.querySelector('[data-modal] form');
   if(form){
     d.playedAt=form.querySelector('[name="playedAt"]')?.value||d.playedAt;
     d.note=form.querySelector('[name="note"]')?.value??d.note;
     d.firstPlayer=form.querySelector('[name="firstPlayer"]')?.value??d.firstPlayer;
   }
   for(const side of ['A','B']){
     if(d['player'+side]===uid&&!d['deck'+side]&&d['query'+side]===undefined)d['deck'+side]=pickDeck(uid);
   }
 }else if(state.tab==='quick'&&state.quickCreate&&!state.modal){
   const d=state.quickDraft;
   if(d.playerA===uid&&!d.deckA)d.deckA=pickDeck(uid);
   if(d.playerB===uid&&!d.deckB)d.deckB=pickDeck(uid);
 }
 scheduleRender();
}
function loadPlayerDecksSoon(uid){
 void requestPlayerDecks(uid).catch(err=>console.warn('讀取其他玩家牌組未完成',uid,err));
}

const canRemoveQuick=q=>Boolean(q&&([q.playerA,q.playerB,q.createdBy].includes(state.user?.uid)||isOwner()));
let personalStatsMemo={uid:null,history:null,value:null};
const ownStats=()=>{
 const uid=state.user?.uid||'';
 if(personalStatsMemo.uid===uid&&personalStatsMemo.history===state.personalHistory&&personalStatsMemo.value)
   return personalStatsMemo.value;
 const value=aggregatePersonalStats(uid,state.personalHistory);
 personalStatsMemo={uid,history:state.personalHistory,value};
 return value;
};
let personalProgressMemo={};

function ownProgress(){
 const uid=state.user?.uid||'';
 const previous=personalProgressMemo.progress;
 if(previous&&personalProgressMemo.uid===uid&&
    personalProgressMemo.history===state.personalHistory&&
    personalProgressMemo.historyReady===state.historyReady&&
    personalProgressMemo.level===state.profile?.level&&
    personalProgressMemo.totalXp===state.profile?.totalXp)return previous;
 const current=state.historyReady&&state.user?
   progressionFromMatches(state.user.uid,state.personalHistory):{wins:0,losses:0,totalXp:0};
 const totalXp=Math.max(current.totalXp,Number(state.profile?.totalXp)||0);
 const computed=levelFromExperience(totalXp);
 const progress={...current,...computed,level:Math.max(computed.level,Number(state.profile?.level)||1)};
 personalProgressMemo={uid,history:state.personalHistory,historyReady:state.historyReady,
   level:state.profile?.level,totalXp:state.profile?.totalXp,progress};
 return progress;
}
let bestStreakMemo={};
function ownedBestStreak(){
 const uid=state.user?.uid||'',recorded=Math.max(0,Number(state.profile?.bestStreak)||0);
 if(bestStreakMemo.uid===uid&&bestStreakMemo.history===state.personalHistory&&
   bestStreakMemo.ready===state.historyReady&&
   bestStreakMemo.matches===state.matches&&bestStreakMemo.recorded===recorded)
     return bestStreakMemo.value;
 const value=!uid?recorded:Math.max(recorded,state.historyReady?
   highestStreakAcrossGroups(uid,state.personalHistory,playerWinStreak):
   groupStreak(uid).best);
 bestStreakMemo={uid,history:state.personalHistory,ready:state.historyReady,
   matches:state.matches,recorded,value};
 return value;
}
function equippedFrame(uid){
 if(!uid||uid===GUEST_PLAYER_ID)return null;
 const p=player(uid),selected=uid===state.user?.uid?
   state.profile?.frameChoice:p?.frameChoice;
 if(selected!==undefined&&selected!==null)return selected==='none'?null:selected;
 return streakTier(groupStreak(uid).current);
}
function playerLevel(uid){
 if(uid===state.user?.uid)return ownProgress().level;
 const memberLevel=Math.max(1,Math.floor(Number(player(uid)?.level)||1));
 // While an opponent is offline, reflect new results from this group immediately.
 // Their persisted account-wide level remains authoritative whenever higher.
 const groupMatches=state.matches.filter(m=>m.status==='active'&&
   (m.playerA===uid||m.playerB===uid)&&[m.playerA,m.playerB].includes(m.winner));
 const groupXp=groupMatches.reduce((xp,m)=>xp+(m.winner===uid?100:40),0);
 return Math.max(memberLevel,levelFromExperience(groupXp).level);
}
function levelNameBadge(uid){
 const level=playerLevel(uid),milestone=levelFrameFor(level);
 return `<span class="player-level-group" aria-label="等級 ${level}">
   <span class="player-level-chip">Lv. ${level}</span>
   ${milestone?`<img class="player-level-milestone" src="./assets/level-frame-${milestone}.svg?v=2.8" alt="${milestone} 等等級徽章" loading="lazy">`:''}
 </span>`;
}

const isOwner=()=>state.group?.createdBy===state.user?.uid;
const isPersonal=()=>state.groupId===personalGroupId(state.user?.uid||'');
const guardedImage=src=>typeof src==='string' && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(src) ? src : '';
// Player portraits are stored as compact JPEG data on the player's group-member
// document; keep the initial placeholder until an upload is available.
const guardedAvatar=src=>typeof src==='string'&&src.length<=40000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)?src:'';
const guardedCover=src=>typeof src==='string'&&src.length<=90000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)?src:'';
const validCropSource=src=>typeof src==='string'&&src.length<=160000&&/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)?src:'';
function imageSettings(kind,hasImage,inputName,label){
  const removeAction=({avatar:'remove-avatar','profile-cover':'remove-profile-cover',deck:'remove-deck-image','card-cover':'remove-card-cover'})[kind];
  return `<div class="image-settings image-settings-${kind}" data-image-settings="${kind}">
    <button type="button" class="image-settings-gear" data-action="toggle-image-settings" aria-label="${e(label)}設定" aria-expanded="false" title="${e(label)}設定">⚙</button>
    <div class="image-settings-menu" hidden>
      ${hasImage?`<button type="button" data-action="edit-${kind}-image">✎ 編輯圖片</button><button type="button" class="image-settings-danger" data-action="${removeAction}">移除圖片</button>`:
      `<label class="image-settings-upload">📷 上傳圖片<input type="file" name="${inputName}" accept="image/*" aria-label="上傳${e(label)}"></label>`}
    </div>
  </div>`;
}
function playerAvatar(uid,extra='',forcedTier=undefined) {
 const p=player(uid),label=uid===state.user?.uid?userLabel():p?.nickname||'玩家';
 const src=guardedAvatar(uid===state.user?.uid?(state.profile?.avatarData||p?.avatarData):p?.avatarData);
 const tier=forcedTier===undefined?equippedFrame(uid):forcedTier;
 const frame=['bronze','silver','gold','prismatic'].includes(tier)?tier:null;
 return `<span class="avatar-shell${extra?' '+extra:''}${frame?' is-framed':''}">
   <span class="avatar">${src?`<img src="${src}" alt="${e(label)} 的頭像" decoding="async" loading="lazy">`:e((label[0]||'?').toUpperCase())}</span>
   ${frame?`<img class="avatar-frame-decoration" src="./assets/streak-${frame}.svg?v=2.0" alt="" aria-hidden="true" loading="lazy" decoding="async">`:''}
 </span>`;
}

/** Reuse existing personal/legacy deck images without re-encoding them.
 * Match both deck ID and participant UID so similarly named decks stay distinct.
 * Empty or missing images use the same neutral placeholder on all devices. */
function deckArtwork(ownerUid,deckId,label,sizeClass='') {
  const owned=state.decks.find(d=>d.id===deckId&&d.ownerUid===ownerUid);
  const src=guardedImage(owned?.imageData);
  const classes=sizeClass?' '+sizeClass:'';
  return `<div class="deck-art-frame${classes}">${src
    ?`<img src="${src}" alt="${e(label||owned.name)} 牌組圖片" loading="lazy" decoding="async">`
    :'<span class="deck-art-missing" aria-label="尚未上傳牌組圖片">▧<small>尚無圖片</small></span>'}</div>`;
}
function battleDeckArtwork(match,side) {
  return deckArtwork(match[side==='A'?'playerA':'playerB'],match[side==='A'?'deckA':'deckB'],battleDeckName(match,side),'deck-art-battle');
}
const userLabel=()=>state.profile?.nickname||player(state.user?.uid)?.nickname||state.user?.displayName||state.user?.email?.split('@')[0]||'玩家';
const escapeAttr=e;
const n=(x)=>Number(x||0).toLocaleString('zh-TW');
const percent=x=>`${x}%`;
function toast(message,error=false){const t=$('#toast');t.textContent=message;t.className=`toast show${error?' error':''}`;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='toast',3500)}
function readableError(err){
  const msg=String(err?.message||err||'未知錯誤');
  if(msg.includes('permission-denied')||msg.includes('Missing or insufficient permissions'))return '資料存取被拒絕。請檢查 Firestore 規則、群組權限與使用者身分。';
  if(msg.includes('auth/invalid-credential'))return 'Email 或密碼不正確。';
  if(msg.includes('auth/email-already-in-use'))return 'Email 已被註冊，請直接登入。';
  if(msg.includes('auth/weak-password'))return '密碼強度不足，請使用至少 6 字元。';
  if(msg.includes('auth/unauthorized-domain'))return '尚未將 GitHub Pages 網域加入 Firebase Authentication 的 Authorized domains。';
  return msg.length>200?`${msg.slice(0,200)}…`:msg;
}
async function runBusy(fn){if(state.busy)return;state.busy=true;document.querySelectorAll('button[type="submit"]').forEach(x=>x.disabled=true);try{await fn()}catch(error){console.error(error);toast(readableError(error),true)}finally{state.busy=false;document.querySelectorAll('button[type="submit"]').forEach(x=>x.disabled=false)}}
function authPage(){
  app.innerHTML=`<div class="auth-screen"><section class="auth-side"><div class="logo" style="margin:0;padding:0"><span class="logo-icon">UA</span> UA <span class="arena">ARENA</span></div><h1>每一場對決<br>都有<span>紀錄。</span></h1><p>專為 UNION ARENA 玩家打造。統一管理牌組、對戰勝負、玩家勝率，讓每一場精彩對戰都有跡可循。</p><div style="margin-top:40px;color:#8eb7a7;font-size:11px;letter-spacing:.15em">TRACK YOUR GAME. OWN YOUR ARENA.</div></section><section class="auth-panel"><div class="auth-form"><div class="label-up">WELCOME TO THE ARENA</div><h2 style="margin-top:13px">${!configured?'先體驗網站':state.authMode==='login'?'登入帳號':'建立新帳號'}</h2><p>${!configured?'目前是展示模式。連接 Firebase 後就能開放朋友註冊並共用資料。':state.authMode==='login'?'使用帳號登入，繼續你的 UA 對戰之旅。':'建立帳號後即可建立自己的對戰群組。'}</p>${!configured ? `<div class="setup-banner">尚未填入 Firebase 設定。展示模式資料只存在目前瀏覽器，不會與朋友同步。請閱讀 README.md 完成正式部署。</div><button class="btn btn-primary btn-full" data-action="start-demo">進入可操作展示 <span>↗</span></button>`:
    `<form data-form="auth">${state.authMode==='register'?`<div class="field"><label>玩家暱稱</label><input name="nickname" autocomplete="nickname" required minlength="2" maxlength="30" placeholder="例如：Samuel" /></div>`:''}<div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email" placeholder="you@example.com" /></div><div class="field"><label>密碼</label><input name="password" type="password" minlength="6" required autocomplete="${state.authMode==='register'?'new-password':'current-password'}" placeholder="至少 6 個字元" /></div><button class="btn btn-primary btn-full" type="submit">${state.authMode==='login'?'登入':'註冊並登入'} →</button></form><button class="btn btn-ghost btn-full" style="margin-top:12px" data-action="google-login">使用 Google 帳號登入</button><div class="auth-alt">${state.authMode==='login'?'還沒有帳號？':'已經有帳號？'} <button data-action="toggle-auth">${state.authMode==='login'?'建立帳號':'返回登入'}</button></div>`}
  <div class="copyright">非 UNION ARENA / BANDAI 官方服務。</div></div></section></div>`;
}
function setupPage(){
  const names=state.groupIds.map(id=>`<option value="${e(id)}">${e(state.groupDetails[id]||id)}</option>`).join('');
  app.innerHTML=`<div class="auth-screen"><section class="auth-side"><div class="logo" style="margin:0;padding:0"><span class="logo-icon">UA</span> UA <span class="arena">ARENA</span></div><h1>一起記錄<br><span>每場勝負。</span></h1><p>建立專屬的朋友對戰團，或使用朋友傳來的邀請代碼加入，一起累積戰績。</p></section><section class="auth-panel"><div class="auth-form"><div class="label-up">YOUR PLAY GROUP</div><h2 style="margin-top:14px">建立或加入對戰團</h2><p>帳號：${e(state.user?.email||'展示使用者')}</p>${state.groupIds.length?`<div class="field"><label>切換現有群組</label><select id="group-select"><option value="">請選擇群組</option>${names}</select></div><button class="btn btn-ghost btn-full" data-action="select-existing-group">進入現有群組</button><div class="divider"></div>`:''}<form data-form="create-group"><div class="field"><label>你的暱稱</label><input name="nickname" required maxlength="24" value="${escapeAttr(state.user?.displayName||'')}" placeholder="其他人會看到這個名字" /></div><div class="field"><label>群組名稱</label><input name="name" required minlength="2" maxlength="40" placeholder="例如：週五 UA 對戰團" /></div><button class="btn btn-primary btn-full" type="submit">建立我的對戰團 →</button></form><div class="divider"></div><form data-form="join-group"><div class="field"><label>朋友分享的群組代碼</label><input name="code" required value="${e(state.inviteId)}" placeholder="貼上邀請代碼" /></div><div class="field"><label>你的玩家暱稱</label><input name="nickname" required maxlength="24" value="${escapeAttr(state.user?.displayName||'')}" placeholder="例如：Samuel" /></div><button class="btn btn-ghost btn-full" type="submit">加入朋友的對戰團</button></form><button class="btn btn-ghost btn-full" style="margin-top:16px" data-action="logout">登出</button></div></section></div>`;
}
const menu=[['overview','總覽'],['quick','Quick Match'],['matches','戰績紀錄'],['trends','戰績趨勢'],['decks','我的牌組'],['players','玩家排行'],['tournaments','錦標賽'],['groups','我的對戰團'],['profile','個人資料'],['rules','規則 AI']];
const mobileMenu=['overview','quick','tournaments','matches','decks'];
function shell(content){
  app.innerHTML=`<div class="shell"><aside class="sidebar"><div class="logo"><span class="logo-icon">UA</span><span>UA <span class="arena">ARENA</span></span></div><div class="nav-group">MAIN MENU</div>${menu.map(([id,title])=>`<button class="nav ${state.tab===id?'active':''}" data-tab="${id}"><span class="ico">${pathIcon(id)}</span>${title}</button>`).join('')}<div class="sidebar-bottom"><button class="nav" data-action="share-invite"><span class="ico">↗</span>邀請朋友</button><button class="nav" data-tab="groups"><span class="ico">⇄</span>切換群組</button><button class="nav" data-tab="profile"><span class="ico">◉</span>個人資料</button><button class="nav" data-action="logout"><span class="ico">⇥</span>登出</button><button class="profile profile-button" data-tab="profile" aria-label="查看個人資料">${playerAvatar(state.user?.uid)}<div class="who"><b>${e(userLabel())}</b><small>${e(state.user?.email||'本機展示模式')}</small></div></button></div></aside><main class="main"><div class="topbar"><div class="mobile-head">UA <span>ARENA</span></div><div class="top-label"><span class="label-up">YOUR BATTLESPACE</span></div><div class="top-actions"><button class="group-pill" data-tab="groups">⌘ ${e(state.group?.name||'對戰團')} ▾</button>${adapter?.mode==='demo'?'<span class="tag">DEMO</span>':''}<button class="circle-action" data-action="share-invite" title="分享群組連結">↗</button></div></div>${adapter?.mode==='demo'?'<div class="setup-banner" style="margin-top:16px">展示模式：資料只保存在此瀏覽器。如需多人登入共用，請依 README 連接 Firebase。</div>':''}<div class="page">${content}<div class="copyright">UA ARENA · Community battle tracker · 非 BANDAI 官方網站</div></div></main><nav class="mobile-nav">${mobileMenu.map(id=>`<button data-tab="${id}" class="${state.tab===id?'active':''}"><span class="icon">${pathIcon(id)}</span>${({overview:'總覽',quick:'速配',tournaments:'賽事',matches:'戰績',decks:'牌組'})[id]}</button>`).join('')}<button data-action="more-menu" class="${['profile','groups','players','rules','trends'].includes(state.tab)?'active':''}"><span class="icon">☰</span>更多</button></nav></div>${renderModal()}${rewardModal()}`;
}
function overviewPage(){
  const s=getStats(),me=s.players.find(x=>x.id===state.user?.uid)||{games:0,wins:0,rate:0,favorite:null};
  return `<div class="page-head"><div><div class="label-up">DASHBOARD / OVERVIEW</div><h1 style="margin-top:7px">歡迎回到競技場，${e(userLabel())}。</h1><p>你的每一次對決，都在這裡留下足跡。</p></div><button class="btn btn-primary" data-action="new-match">＋ 登錄對戰</button></div><section class="hero"><div class="hero-content"><div class="eyebrow">YOUR NEXT MATCH STARTS HERE</div><h2>下一場，誰會拿下勝利？</h2><p>不論是你自己參戰，還是幫朋友代填，都能快速登錄兩位玩家的對戰結果。</p><button class="btn btn-primary btn-sm" data-action="open-quick">⏱ Quick Match</button></div></section><div class="metrics"><div class="metric"><div class="metric-label">團隊累積對戰</div><div class="metric-num">${n(s.totalMatches)}</div><div class="metric-foot">ALL MATCHES</div></div><div class="metric"><div class="metric-label">我的勝率</div><div class="metric-num mint">${percent(me.rate)}</div><div class="metric-foot">PERSONAL WIN RATE</div></div><div class="metric"><div class="metric-label">我的勝場</div><div class="metric-num purple">${n(me.wins)}</div><div class="metric-foot">VICTORIES</div></div><div class="metric"><div class="metric-label">牌組收藏數</div><div class="metric-num gold">${n(state.decks.filter(x=>x.active!==false&&x.ownerUid===state.user?.uid).length)}</div><div class="metric-foot">ALL ACTIVE DECKS</div></div></div><div class="two-col"><section class="card"><div class="section-head"><h3>⚔ 最近對戰</h3><button class="text-link" data-tab="matches">查看全部 →</button></div>${recentList(s.activeMatches.slice().sort((a,b)=>matchTimeMs(b)-matchTimeMs(a)).slice(0,6))}</section><section class="card"><div class="section-head"><h3>♛ 勝場排行榜</h3><button class="text-link" data-tab="players">完整排行 →</button></div>${leaderRows(s.leaderboard.slice(0,5))}</section></div>`;
}
function dateNum(d){return d?.seconds?d.seconds*1000:(d?.toDate?.()?.getTime?.()||new Date(d||0).getTime()||0)}
function localDateTimeValue(ms=Date.now()){
 const d=new Date(ms),pad=n=>String(n).padStart(2,'0');
 return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function matchDateLabel(m){const ms=matchTimeMs(m);return ms?new Date(ms).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'}
function personalDeckStats(){return aggregateDeckWinRates(state.user?.uid||'',state.personalHistory,state.decks)}
function deckRateInGroup(uid,deckId){return getStats().players.find(p=>p.id===uid)?.deckStats.find(x=>x.id===deckId)||{games:0,wins:0,losses:0,rate:0}}

function durationBadge(m){
 const ms=matchDurationMs(m);
 return `<span class="duration-badge ${ms===null?'unknown':''}">◷ ${ms===null?'時長未記錄':mmss(ms)}</span>`;
}
function durationFields(d={}){
 return `<fieldset class="duration-fields field-full">
  <legend>對戰時長（選填）</legend>
  <label><input type="number" inputmode="numeric" min="0" max="1440" name="durationMinutes" value="${e(d.durationMinutes??'')}" placeholder="0">分</label>
  <label><input type="number" inputmode="numeric" min="0" max="59" name="durationSeconds" value="${e(d.durationSeconds??'')}" placeholder="00">秒</label>
 </fieldset>`;
}
const durationOptions=[['','全部時長'],['short','未滿 10 分鐘'],['medium','10 至未滿 20 分鐘'],['long','20 至未滿 30 分鐘'],['overtime','30 分鐘以上'],['known','已記錄時長'],['unknown','時長未記錄']];
function optionsFor(entries,current){
 return entries.map(([key,label])=>`<option value="${e(key)}" ${key===current?'selected':''}>${e(label)}</option>`).join('');
}
function recentList(matches){
 if(!matches.length)return `<div class="empty"><span class="empty-icon">⚔</span><h3>還沒有對戰紀錄</h3><p>先記錄第一場，讓戰績開始累積。</p><button class="btn btn-primary btn-sm" data-action="new-match">登錄第一場</button></div>`;
 return matches.map(m=>`<button type="button" class="match-row match-preview" data-action="match-detail" data-id="${e(m.id)}"><div class="match-icon">⚔</div><div class="match-pair"><strong>${e(playerName(m.playerA))} <span class="muted">vs</span> ${e(playerName(m.playerB))}</strong><small>${e(matchDateLabel(m))} ${durationBadge(m)}</small></div><span class="win-badge">🏆 ${e(playerName(m.winner))}</span></button>`).join('');
}
function leaderRows(players){if(!players.length)return `<div class="empty">尚無玩家</div>`;return players.map((p,i)=>`<button class="leaderboard-item" style="width:100%;border-left:0;border-right:0;border-top:0;background:transparent;color:inherit;text-align:left" data-action="player-detail" data-id="${e(p.id)}"><span class="rank">${String(i+1).padStart(2,'0')}</span>${playerAvatar(p.id,'avatar-small')}<span class="name">${e(p.nickname)} <small>· ${n(p.games)} 場</small></span><span class="pct">${p.wins} 勝</span></button>`).join('')}
// Battle trends share the history filters' time zone and record eligibility.
const trendMetrics=[['rate','勝率'],['games','出賽場次'],['wins','勝場'],['average','平均時長'],['total','全團總場次']];
const trendIntervals=[['hour','每小時'],['day','每日'],['week','每週'],['month','每月']];
const trendPalette=['#82efc3','#b99bff','#f6c46e','#70b3ff','#ff8b9d','#73dce4','#f2a368','#c4df78'];
const trendColor=i=>trendPalette[i]||`hsl(${Math.round((i*137.5)%360)} 78% 73%)`;
const trendRate=value=>value==null?'—':`${Number(value.toFixed(1))}%`;
const trendValue=(value,metric)=>metric==='rate'?trendRate(value):metric==='average'?mmss(Math.round(value/1000)*1000):n(value)+' 場';
const trendChange=v=>v==null?'—':`${v>0?'+':''}${v}`;
let activeChart=null;
function periodLabel(ms,interval,short=false){
 const date=taipeiDate(ms).replaceAll('-','/');
 const label=short?date.slice(5):date;
 if(interval==='month')return date.slice(0,7);
 if(interval==='hour')return `${label} ${new Date(ms+8*3600000).toISOString().slice(11,13)}:00`;
 return interval==='week'&&!short?label+' 起':label;
}
function trendDeckOptions(uid){
 const choices=new Map();
 if(!uid)return [];
 for(const d of state.decks){
   if(d.ownerUid===uid)choices.set(d.id,`${d.name} · ${colorOf(d.color).name}${d.active===false?'（已封存）':''}`);
 }
 for(const m of state.matches){
   if(m.status!=='active'||![m.playerA,m.playerB].includes(uid))continue;
   const key=trendDeckKey(m,uid);
   if(!key||choices.has(key))continue;
   choices.set(key,uid===GUEST_PLAYER_ID?guestDeckLabel(m,m.playerA===uid?'A':'B'):'牌組 · '+shortId(key));
 }
 return [...choices].sort((a,b)=>a[1].localeCompare(b[1],'zh-Hant'));
}
function chooseTrendPlayer(uid){
 const t=state.trend;
 t.playerId=uid;t.deckId='';
 if(uid&&t.metric==='total')t.metric='games';
 render();
 if(uid)loadPlayerDecksSoon(uid);
}
function trendToolbar(t){
 const select=(key,label,values,disabled=false)=>`<label>${label}
   <select data-trend="${key}" ${disabled?'disabled':''}>${optionsFor(values,t[key])}</select></label>`;
 return `<div class="trend-controls">
  ${select('playerId','玩家',[['','全部玩家'],...state.players.map(p=>[p.id,p.nickname])])}
  ${select('deckId','使用牌組',[['',t.playerId?'全部牌組':'先選玩家'],...trendDeckOptions(t.playerId)],!t.playerId)}
  ${select('metric','指標',trendMetrics)}
  ${select('interval','時間單位',trendIntervals)}
  <label>開始日期<input type="date" data-trend="from" value="${e(t.from)}"></label>
  <label>結束日期<input type="date" data-trend="to" value="${e(t.to)}"></label>
 </div>`;
}
const DAYS_PER_PAGE=7;
function dailyNames(rows){
 return rows.slice(0,3).map(r=>e(r.name)).join('、')+(rows.length>3?` 等 ${rows.length} 人`:'');
}
function dailyBreakdown(day,open){
 const {time,games,entries,champions}=day;
 const title=champions.length?dailyNames(champions):'無人符合奪冠條件';
 return `<details class="daily-detail" ${open?'open':''}>
  <summary>
   <time datetime="${taipeiDate(time)}">${periodLabel(time,'day')} <small>${n(games)} 場</small></time>
   <span>${champions.length>1?'<small>並列</small> ':''}${title}</span>
   <b>${trendRate(champions[0]?.rate)}</b>
  </summary>
  <ul>${entries.map(r=>`<li class="${r.champion?'champion':''}">
   <div>${e(r.name)}${r.champion?`<small>${champions.length>1?'並列冠軍':'冠軍'}</small>`:!r.qualified?'<small>未達門檻</small>':''}</div>
   <span>${n(r.wins)} 勝 ${n(r.losses)} 敗</span>
   <i aria-hidden="true" style="--rate:${r.rate}%"></i><b>${trendRate(r.rate)}</b>
  </li>`).join('')}</ul>
 </details>`;
}
function dailyResults(t,daily=dailyChampionships(state.matches,state.players,t)){
 const {days,rows,leaders,awardedDays,sharedDays}=daily;
 const pages=Math.ceil(days.length/DAYS_PER_PAGE);
 const page=t.dayPage=Math.max(0,Math.min(t.dayPage,pages-1));
 const first=page*DAYS_PER_PAGE;
 const tied=leaders.length>1;
 const selected=rows.find(r=>r.id===t.playerId);
 return `<div class="daily-highlight">
  <div class="daily-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M3 6l5 4 4-7 4 7 5-4-2 11H5zM6 21h12"/></svg></div>
  <div><span>${tied?'分期冠軍次數並列第一':'分期冠軍次數最多'}</span><strong>${leaders.length?dailyNames(leaders):'尚無符合條件的冠軍'}</strong></div>
  ${leaders.length?`<b>${tied?'各 ':''}<em>${n(leaders[0].titles)}</em> 次</b>`:''}
 </div>
 <p class="daily-summary">共 ${n(days.length)} 個對戰日，${n(awardedDays)} 天產生冠軍，其中 ${n(sharedDays)} 天並列。${selected?`${e(selected.name)} 出賽 ${n(selected.days)} 天，奪冠 ${n(selected.titles)} 次。`:''}</p>
 <div class="table-wrap"><table class="daily-ranks" aria-label="區間內每日冠軍次數排行">
  <thead><tr><th>玩家</th><th>奪冠次數</th><th>獨得</th><th>並列</th><th>達標 / 出賽日</th><th>奪冠率</th></tr></thead>
  <tbody>${rows.map(r=>`<tr class="${r===selected?'daily-selected':''}">
   <th scope="row">${e(r.name)}</th><td><b>${n(r.titles)}</b></td>
   <td>${n(r.solo)}</td><td>${n(r.shared)}</td><td>${n(r.qualified)} / ${n(r.days)}</td>
   <td>${trendRate(r.qualified?r.titles*100/r.qualified:null)}</td>
  </tr>`).join('')}</tbody>
 </table></div>
 <p class="hint">奪冠率 ＝ 奪冠次數 ÷ 達標日數。達到當日場次門檻且至少一勝才可奪冠，勝率相同時並列，各計一次。${rows.some(r=>r.id===GUEST_PLAYER_ID)?'訪客沿用戰團的「訪客玩家」合併計算。':''}</p>
 <div class="daily-pages"><h4>每日戰績</h4>${pages>1?`<div>
  <button type="button" data-action="trend-days" data-step="-1" aria-label="較新的對戰日" ${page===0?'disabled':''}>‹</button>
  <span aria-live="polite">${page+1} / ${pages}</span>
  <button type="button" data-action="trend-days" data-step="1" aria-label="較早的對戰日" ${page===pages-1?'disabled':''}>›</button>
 </div>`:''}</div>
 <p class="hint">點日期展開，查看各玩家當日勝率與勝敗場數。</p>
 ${days.slice(first,first+DAYS_PER_PAGE).map((day,i)=>dailyBreakdown(day,i===0)).join('')}`;
}
function dailyAnalysis(t,daily){
 return `<section class="daily-analysis">
  <div class="daily-head"><h3>每日分期勝率</h3>
   <label>每日門檻<select id="daily-min-games">${optionsFor([1,2,3,5].map(k=>[String(k),`至少 ${k} 場`]),String(t.minGames))}</select></label>
  </div>
  <p class="hint">依所選日期統計全團所有牌組，每天按台北時間重新計算勝率。${t.playerId?'玩家與牌組篩選只影響上方分析。':''}</p>
  <div id="daily-results">${dailyResults(t,daily)}</div>
 </section>`;
}
function trendAnalysis(data,t){
 if(!data.games&&!t.playerId)return '';
 const daily=dailyChampionships(state.matches,state.players,t);
 if(!daily.days.length)return '';
 return `<section class="trend-analysis card"><h3>區間分析</h3>
  ${data.games?trendOverview(data,t):''}
  ${dailyAnalysis(t,daily)}
 </section>`;
}
function trendOverview(data,t){
 const me=t.playerId?data.rows[0]:null;
 const stats=me?
   [['出賽場次',n(me.games)],['勝 / 敗',`${me.wins} / ${me.losses}`],['勝率',trendRate(me.rate)]]:
   [['對戰場次',n(data.games)],['出賽玩家',n(data.rows.length)],['有對戰的時段',n(data.periods.length)]];
 stats.push(['平均時長',data.timed?trendValue(data.average,'average'):'—']);
 const highest=data.periods.reduce((best,b)=>b.games>best.games?b:best);
 const leadersCount=data.periods.filter(p=>p.games===highest.games).length;
 const averageSample=data.timed?`時長取自 ${data.timed} 場`:'沒有時長紀錄';
 let summary;
 if(me){
   const delta=me.change;
   const recent=me.recent.slice(-5);
   summary=`近 ${recent.length} 場拿下 ${recent.reduce((sum,win)=>sum+win,0)} 勝`;
   if(delta!=null)summary+=delta===0?'，勝率與前 5 場相同':`，勝率比前 5 場${delta>0?'提高':'降低'} ${Math.abs(delta)} 個百分點`;
   else summary+='，累積 10 場後可比較前後 5 場勝率';
 }else{
   const leaders=data.rows.filter(r=>r.games===data.rows[0].games);
   const who=leaders.length===data.rows.length?'所有玩家':leaders.slice(0,2).map(r=>e(r.name)).join('、')+(leaders.length>2?` 等 ${leaders.length} 人`:'');
   summary=`${who}${leaders.length===1?'出賽最多':leaders.length===data.rows.length?'各出賽':'並列最多，各出賽'} ${leaders[0].games} 場`;
 }
 const peak=leadersCount===data.periods.length?'':leadersCount>1?
   `有 ${leadersCount} 個時段並列最多，各打了 ${highest.games} 場。`:
   `${periodLabel(highest.time,t.interval)} 的場次最多，共 ${highest.games} 場。`;
 return `<div class="trend-numbers">
  ${stats.map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}
  </div><p>${summary}。${peak}${averageSample}。</p>
  <div class="table-wrap"><table class="trend-table">
   <thead><tr><th>玩家</th><th>勝 / 敗</th><th>勝率</th><th>先攻勝率</th><th>後攻勝率</th><th>平均時長</th><th>近況變化</th></tr></thead>
   <tbody>${data.rows.map((r,i)=>`<tr>
    <th scope="row"><button type="button" data-action="trend-player" data-id="${e(r.id)}" style="--series:${trendColor(i)}">${e(r.name)}</button></th>
    <td>${r.wins} / ${r.losses}</td><td><b>${trendRate(r.rate)}</b></td>
    ${['first','second'].map(role=>`<td>${r[role]?trendRate(r[role+'Wins']*100/r[role])+` <small>· ${r[role]} 場</small>`:'—'}</td>`).join('')}
    <td>${r.timed?trendValue(r.average,'average')+` <small>· ${r.timed} 場</small>`:'—'}</td>
    <td class="${r.change>0?'won':r.change<0?'lost':''}">${trendChange(r.change)}</td>
   </tr>`).join('')}</tbody>
  </table></div><p class="hint">近況變化為最近 5 場與前 5 場的勝率差，單位為百分點。破折號代表資料不足。先後攻和時長各自只計入有記錄的場次。</p>`;
}
function chartReadout(chart,index){
 const {times,byTime,metric,interval}=chart;
 const time=times[index];
 const items=byTime.get(time);
 return `<strong>${periodLabel(time,interval)}</strong><div>${items.map(({name,color,point})=>`<span style="--series:${color}">
  ${e(name)} <b>${trendValue(point.value,metric)}</b>${metric==='rate'?`（${point.wins} 勝 ${point.losses} 敗）`:metric==='average'?`（${point.timed} 場）`:''}</span>`).join('')}</div>`;
}
function chartX({view},time){
 return view.from===view.to?50:100*(time-view.from)/(view.to-view.from);
}
function showZoomDots(view){
 return view.zoom>1&&view.last-view.first<45;
}
function chartViewBox(chart){
 const {times,view}=chart;
 const left=times.length===1?0:1000*(view.from-times[0])/(times.at(-1)-times[0]);
 return `${left} 0 ${1000/view.zoom} 240`;
}
function chartAxis(chart){
 const {times,view,interval}=chart;
 const {first,last,from,to}=view;
 const ticks=[];
 if(first>last){
   ticks.push(from);
   if(periodLabel(from,interval)!==periodLabel(to,interval))ticks.push(to);
 }
 else{
   const left=chartX(chart,times[first]),right=chartX(chart,times[last]);
   ticks.push(times[first]);
   const middle=nearestTrendIndex(times,(times[first]+times[last])/2);
   const mid=chartX(chart,times[middle]);
   if(mid-left>31&&right-mid>31)ticks.push(times[middle]);
   if(right-left>35)ticks.push(times[last]);
 }
 const short=taipeiDate(from).slice(0,4)===taipeiDate(to).slice(0,4);
 return ticks.map(time=>{
   const x=chartX(chart,time);
   return `<span class="trend-tick" style="left:${x}%;transform:translateX(-${x}%)">${periodLabel(time,interval,short)}</span>`;
 }).join('');
}
function chartZoomLabel(zoom){return Number(zoom.toFixed(1))+'×'}
function chartZoomTools({view,times}){
 if(times.length<2)return '';
 return `<div class="trend-zoom" role="group" aria-label="時間軸縮放">
   <span>時間軸</span>
   <button type="button" data-action="trend-zoom" data-zoom="out" aria-label="縮小時間軸" ${view.zoom===1?'disabled':''}>−</button>
   <output id="trend-zoom-level">${chartZoomLabel(view.zoom)}</output>
   <button type="button" data-action="trend-zoom" data-zoom="in" aria-label="放大時間軸" ${view.zoom===MAX_TREND_ZOOM?'disabled':''}>＋</button>
   <button type="button" data-action="trend-zoom" data-zoom="reset" ${view.zoom===1?'disabled':''} aria-label="重設時間軸縮放">重設</button>
 </div>`;
}
function updateChartView(plot,view,index){
 const chart=activeChart;
 const {times}=chart;
 if(view!==chart.view){
   chart.view=view;
   plot.dataset.zoomed=String(view.zoom>1);
   plot.dataset.detailed=String(showZoomDots(view));
   plot.querySelector('svg').setAttribute('viewBox',chartViewBox(chart));
   plot.querySelector('.trend-axis').innerHTML=chartAxis(chart);
   $('#trend-zoom-level').textContent=chartZoomLabel(view.zoom);
   $('[data-zoom="in"]').disabled=view.zoom===MAX_TREND_ZOOM;
   $('[data-zoom="out"]').disabled=$('[data-zoom="reset"]').disabled=view.zoom===1;
 }
 // A sparse time series can have a zoomed window between two actual records.
 chart.index=view.first>view.last?-1:Math.max(view.first,Math.min(view.last,index));
 const empty=chart.index===-1;
 plot.style.setProperty('--cursor',empty?'-100%':chartX(chart,times[chart.index])+'%');
 plot.querySelector('.trend-cursor').hidden=empty;
 const readout=$('#trend-readout');
 readout.innerHTML=empty?'這段時間沒有資料，拖曳或按左右鍵移至有紀錄的時段。':chartReadout(chart,chart.index);
 plot.setAttribute('aria-valuenow',empty?view.last:chart.index);
 plot.setAttribute('aria-valuetext',readout.textContent.trim());
}
function selectChartIndex(plot,index){
 const chart=activeChart;
 if(!chart||!plot)return;
 const {times,view}=chart;
 index=Math.max(0,Math.min(times.length-1,index));
 if(index===chart.index)return;
 // Bring the requested period into view without resetting the zoom.
 const next=index<view.first||index>view.last
   ?trendViewport(times,view,view.zoom,chartX(chart,times[index])/100,.5):view;
 updateChartView(plot,next,index);
}
function stepChart(plot,step){
 const {index,view}=activeChart;
 selectChartIndex(plot,index===-1?(step>0?view.first:view.last):index+step);
}
function zoomChart(plot,zoom,anchor){
 const chart=activeChart;
 if(!chart||!plot||chart.times.length<2)return;
 const {view,times,index}=chart;
 if(anchor==null)anchor=index===-1 ? .5 : chartX(chart,times[index])/100;
 const next=trendViewport(times,view,zoom,anchor);
 const focus=index===-1?nearestTrendIndex(times,(view.from+view.to)/2):index;
 updateChartView(plot,next,focus);
}
function adjustChartZoom(plot,action){
 const zoom=activeChart.view.zoom;
 zoomChart(plot,action==='reset'?1:action==='in'?zoom*2:zoom/2);
}
function trendChart(data,t,previous){
 const {metric,interval}=t;
 const byTime=new Map();
 let max=0;
 const lines=[];
 data.series.forEach((series,i)=>{
   const color=trendColor(i);
   if(!series.points.length)return;
   lines.push({...series,color});
   for(const point of series.points){
     if(!byTime.has(point.time))byTime.set(point.time,[]);
     byTime.get(point.time).push({point,color,name:series.name});
     max=Math.max(max,point.value);
   }
 });
 if(!lines.length)return '<div class="empty">這段期間沒有記錄對戰時長。請換個指標，或在戰績詳情補上時長。</div>';
 const times=[...byTime.keys()].sort((a,b)=>a-b);
 const first=times[0],last=times.at(-1);
 const x=ms=>last===first?50:(ms-first)*100/(last-first);
 const unit=metric==='average'?(max<120000?1000:60000):1;
 const step=metric==='rate'?25:Math.max(1,Math.ceil(max/(unit*4)))*unit;
 const y=value=>100-25*value/step;
 // Retain the active window on unrelated re-renders, e.g. live group updates.
 const key=JSON.stringify([state.groupId,t.playerId,t.deckId,t.from,t.to,interval,first,last]);
 const keep=previous?.key===key&&previous.index>=0&&byTime.has(previous.times[previous.index]);
 const view=keep?trendViewport(times,previous.view,previous.view.zoom):trendViewport(times);
 const index=keep?nearestTrendIndex(times,previous.times[previous.index]):times.length-1;
 const chart=activeChart={times,byTime,metric,interval,index,view,key,pointers:new Map()};
 const guides=Array.from({length:5},(_,i)=>{
   const value=i*step,label=metric==='rate'?value+'%':metric==='average'?mmss(value):n(value);
   return `<div class="trend-guide" style="bottom:${25*i}%"><span>${label}</span></div>`;
 }).join('');
 const paths=lines.map(({color,points})=>{
   const coords=points.map(p=>`${(x(p.time)*10).toFixed(5)},${(y(p.value)*2.4).toFixed(3)}`);
   const path='M'+coords.join('L');
   const area=lines.length===1&&points.length>1?`<path d="${path} L1000 240 L0 240 Z" fill="url(#trend-fill)"/>`:'';
   // Round line caps on zero-length segments keep dots at a fixed pixel size.
   const dense=points.length>45||data.games>300;
   const dots=coords.map(c=>'M'+c+'h0');
   const lastDot=dense?dots.pop():'';
   return `${area}<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${path}" vector-effect="non-scaling-stroke" stroke-width="2.6"/>
    ${dots.length?`<path class="${dense?'trend-zoom-dots':'trend-dots'}" d="${dots.join('')}" vector-effect="non-scaling-stroke" stroke-width="7"/>`:''}
    ${lastDot?`<path d="${lastDot}" vector-effect="non-scaling-stroke" stroke-width="7"/>`:''}
   </g>`;
 }).join('');
 const legend=lines.map(line=>line.id&& !t.playerId?`<button type="button" data-action="trend-player" data-id="${e(line.id)}" style="--series:${line.color}">${e(line.name)}</button>`:
   `<span style="--series:${line.color}">${e(line.name)}</span>`).join('');
 return `<div class="trend-legend">${legend}${t.playerId?'<button class="trend-all" data-action="trend-player" data-id="">顯示全部玩家</button>':''}</div>
  ${chartZoomTools(chart)}
  <div id="trend-plot" data-interval="${interval}" data-zoomed="${view.zoom>1}" data-detailed="${showZoomDots(view)}" role="slider" aria-label="選擇對戰時段" tabindex="0" aria-valuemin="0" aria-valuemax="${times.length-1}" aria-valuenow="${index}" aria-valuetext="${periodLabel(times[index],interval)}" aria-describedby="trend-readout trend-help" style="--cursor:${chartX(chart,times[index])}%">
   ${guides}
   <svg preserveAspectRatio="none" viewBox="${chartViewBox(chart)}" aria-hidden="true">
    <defs><linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${lines[0].color}" stop-opacity=".24"/><stop offset="1" stop-color="${lines[0].color}" stop-opacity="0"/></linearGradient></defs>
    ${paths}
   </svg>
   <div class="trend-cursor"></div><div class="trend-axis">${chartAxis(chart)}</div>
  </div>
  <div class="trend-scrub">
   <button type="button" data-action="trend-step" data-step="-1" aria-label="上一個時段">‹</button>
   <div id="trend-readout">${chartReadout(chart,index)}</div>
   <button type="button" data-action="trend-step" data-step="1" aria-label="下一個時段">›</button>
  </div>
  <p class="hint" id="trend-help">${times.length===1?'目前只有一個時段，改用更細的時間單位可查看更多變化。':'點圖或按左右鍵查看數值。點圖後可用滾輪或 ＋／− 縮放，也可用雙指縮放，放大後拖曳平移。'}${t.cumulative?'從所選區間起累計。':'各時段分開計算。'}只標示有資料的時段。${interval==='week'?'每週從週一開始。':''}</p>`;
}

function trendsPage(){
 const t=state.trend,previous=activeChart;
 activeChart=null;
 const data=battleTrends(state.matches,state.players,t);
 const error=t.from&&t.to&&t.from>t.to?'開始日期不能晚於結束日期。':'這個區間還沒有對戰紀錄，試試其他日期或牌組。';
 const ranges=[['7','近 7 天'],['30','近 30 天'],['90','近 90 天'],['','全部時間']];
 const metric=trendMetrics.find(([key])=>key===t.metric)[1];
 return `<div class="page-head trend-head"><div><div class="label-up">BATTLE TRENDS</div><h1>戰績趨勢</h1>
   <p>${e(state.group?.name)} · 依實際對戰時間統計，採台北時間。</p></div>
   <div class="trend-range">${ranges.map(([days,label])=>`<button data-action="trend-range" data-days="${days}" aria-pressed="${days?t.from===taipeiDate(Date.now()-(Number(days)-1)*86400000)&&t.to===taipeiDate(Date.now()):!t.from&&!t.to}">${label}</button>`).join('')}</div>
  </div>
  <section class="card trend-card">${trendToolbar(t)}
   <div class="trend-title"><h3>${t.cumulative?'累積':'分期'}${metric}</h3>
    <div class="trend-range"><button data-action="trend-mode" data-mode="cumulative" aria-pressed="${t.cumulative}">累積</button><button data-action="trend-mode" data-mode="period" aria-pressed="${!t.cumulative}">分期</button></div>
   </div>
   ${data.games?trendChart(data,t,previous):`<div class="empty">${error}</div>`}
  </section>${trendAnalysis(data,t)}`;
}

function matchesPage(){
 const all=filterMatches(state.matches,{playerId:state.playerFilter,from:state.matchFrom,to:state.matchTo,duration:state.durationFilter});
 const stats=filteredMatchStats(all,state.playerFilter);
 const summary=state.playerFilter
   ? `<span><b>${stats.games}</b> 場</span><span><b>${stats.wins}</b> 勝</span><span><b>${stats.losses}</b> 敗</span><span><b>${stats.rate}%</b> 勝率</span>`
   : `<span><b>${stats.games}</b> 場有效</span><span><b>${stats.uniquePlayers}</b> 位玩家</span><span><b>${stats.voided}</b> 場已撤銷</span>`;
 const rateTags=!state.playerFilter?computeStats(state.players,state.decks,all).players.filter(p=>p.games>0).sort((a,b)=>b.games-a.games).slice(0,10).map(p=>`<span class="person-rate">${e(p.nickname)} <b>${p.rate}%</b> 勝率</span>`).join(''):'';
 // Tournament outcomes remain separate from ordinary matches and deck win rates.
 const start=state.matchFrom?dayStartMs(state.matchFrom):-Infinity;
 const end=state.matchTo?dayStartMs(state.matchTo)+86400000-1:Infinity;
 const tournamentRows=state.durationFilter?'':state.tournaments.filter(t=>t.status==='completed'
   && (!state.playerFilter||t.participants?.some(p=>p.uid===state.playerFilter))
   && tournamentCompletedTime(t)>=start && tournamentCompletedTime(t)<=end)
   .sort((a,b)=>tournamentCompletedTime(b)-tournamentCompletedTime(a))
   .map(t=>tournamentResultCard(t,state.groupId)).join('');
 const tournamentMatchRows=all.filter(m=>!!m.tournamentId).map(m=>`<article class="history-item tournament-battle-item">
   <div class="history-main"><span class="history-date">🏆 ${e(m.tournamentTitle||'錦標賽')} · 第 ${(m.tournamentRound||0)+1} 輪第 ${(m.tournamentMatch||0)+1} 場 · ${e(matchDateLabel(m))} ${durationBadge(m)}</span>
   <strong>${e(playerName(m.playerA))} <span class="muted">vs</span> ${e(playerName(m.playerB))}</strong>
   <small>🏆 ${e(playerName(m.winner))} 勝</small></div>
   <button class="btn btn-outline btn-sm" data-action="match-detail" data-id="${e(m.id)}">對戰詳情</button></article>`).join('');
 const rows=all.filter(m=>!m.tournamentId).map(m=>`<article class="history-item ${m.status==='void'?'is-void':''}">
   <div class="history-main"><span class="history-date">${e(matchDateLabel(m))} ${durationBadge(m)}</span><strong>${e(playerName(m.playerA))} <span class="muted">vs</span> ${e(playerName(m.playerB))}</strong><small>${m.status==='void'?'已撤銷':`🏆 ${e(playerName(m.winner))} 勝`}</small></div>
   <button class="btn btn-outline btn-sm" type="button" data-action="match-detail" data-id="${e(m.id)}">查看詳情</button></article>`).join('');
 return `<div class="page-head"><div><div class="label-up">MATCH HISTORY / BATTLE LOG</div><h1>對戰紀錄</h1><p>依玩家、日期和對戰時長查詢。時長以分、秒顯示。</p></div><div class="history-actions"><button class="btn btn-outline" data-tab="trends">↗ 戰績趨勢</button><button class="btn btn-primary" data-action="new-match">＋ 新增戰績</button></div></div>
 <section class="card history-filter"><div class="history-filters">
   <label>玩家<select id="match-filter"><option value="">全部玩家</option>${state.players.map(p=>`<option value="${e(p.id)}" ${state.playerFilter===p.id?'selected':''}>${e(p.nickname)}</option>`).join('')}</select></label>
   <label>對戰時長<select id="match-duration">${optionsFor(durationOptions,state.durationFilter)}</select></label>
   <label>開始日期<input type="date" id="match-from" value="${e(state.matchFrom)}"></label>
   <label>結束日期<input type="date" id="match-to" value="${e(state.matchTo)}"></label>
   <button class="btn btn-ghost btn-sm" data-action="clear-match-filters">清除篩選</button>
 </div><div class="history-stats">${summary}${rateTags}</div></section>
 <section class="card history-results">${rows||'<div class="empty">此篩選條件沒有一般對戰紀錄。</div>'}</section>
 <section class="card tournament-history-results">
  <div class="section-head"><h3>🏆 錦標賽結果</h3><span class="tag">已完成賽事</span></div>
  <p class="muted sm">錦標賽的正式對戰會計入總覽與牌組勝率，這裡只是將錦標賽紀錄分開顯示。</p>
  <div class="tournament-results-list">${tournamentMatchRows||'<div class="empty">此篩選條件沒有錦標賽對戰紀錄。</div>'}</div>
  ${tournamentRows?`<div class="divider"></div><h3>已完賽排名</h3><div class="tournament-results-list">${tournamentRows}</div>`:''}
 </section>`;
}
function matchDeckLink(m,side){
 const label=battleDeckName(m,side),deckId=m['deck'+side];
 const id=deckId===GUEST_DECK_ID&&m.guestDeck?`${deckId}:${m.guestDeck.name}:${m.guestDeck.color}`:deckId;
 if(!deck(id)&&deckId!==GUEST_DECK_ID)return `<span class="detail-side-deck">${e(label)}</span>`;
 return `<button type="button" class="detail-side-deck match-deck-link" data-action="deck-detail" data-id="${e(id)}">${e(label)} ↗</button>`;
}
function matchDetailBody(){
 const m=state.matches.find(x=>x.id===state.draft.id);
 if(!m)return '<div class="empty">找不到這場紀錄。</div>';
 const q=m.quickMatchId?state.quickMatches.find(x=>x.id===m.quickMatchId):null;
 const host=m.tournamentId&&m.status==='active'&&m.recordedBy===state.user?.uid&&
   state.tournaments.some(t=>t.id===m.tournamentId&&t.createdBy===state.user?.uid);
 const allowed=!m.tournamentId&&m.status==='active'&&(m.recordedBy===state.user?.uid||m.playerA===state.user?.uid||m.playerB===state.user?.uid||isOwner());
 const turns=q?.turns||[];
 const firstKnown=[m.playerA,m.playerB].includes(m.firstPlayer);
 return `<div class="match-detail-header"><span class="tag">${m.status==='void'?'已撤銷':m.tournamentId?'🏆 錦標賽對戰':'有效對戰'}</span><strong>🏆 ${e(playerName(m.winner))} 勝</strong>
  ${allowed||host?`<div class="match-detail-settings">
    <button type="button" class="btn btn-ghost btn-sm" data-action="match-settings" aria-expanded="${!!state.draft.settingsOpen}">⚙ 設定</button>
    ${state.draft.settingsOpen?`<div class="match-setting-menu">
       ${(!!m.quickMatchId||m.recordedBy===state.user?.uid||isOwner())?`<button type="button" class="btn btn-outline btn-sm" data-action="match-edit" data-id="${e(m.id)}">✎ ${host?'編輯牌組與時長':'編輯戰績'}</button>`:''}
       ${allowed?`<button type="button" class="btn btn-danger btn-sm" data-action="void-match" data-id="${e(m.id)}">移除戰績（撤銷）</button>`:''}
     </div>`:''}
   </div>`:''}</div>
 <div class="detail-participants"><div class="detail-side">${battleDeckArtwork(m,'A')}<div class="detail-side-info"><div class="detail-side-user">${playerAvatar(m.playerA,'avatar-match')}<strong>${e(playerName(m.playerA))}</strong></div>${matchDeckLink(m,'A')}${firstKnown?`<span class="turn-position">${m.firstPlayer===m.playerA?'⚔ 先攻':'🛡 後攻'}</span>`:''}<span class="detail-side-result">${m.winner===m.playerA?'🏆 本場勝利':'本場敗北'}</span></div></div><b>VS</b><div class="detail-side">${battleDeckArtwork(m,'B')}<div class="detail-side-info"><div class="detail-side-user">${playerAvatar(m.playerB,'avatar-match')}<strong>${e(playerName(m.playerB))}</strong></div>${matchDeckLink(m,'B')}${firstKnown?`<span class="turn-position">${m.firstPlayer===m.playerB?'⚔ 先攻':'🛡 後攻'}</span>`:''}<span class="detail-side-result">${m.winner===m.playerB?'🏆 本場勝利':'本場敗北'}</span></div></div></div>
 ${m.tournamentId?`<button type="button" class="btn btn-outline btn-full" data-action="tournament-detail" data-group="${e(state.groupId)}" data-id="${e(m.tournamentId)}" style="margin-top:15px">🏆 ${e(m.tournamentTitle||'錦標賽')} · 查看賽事詳情</button>`:''}
  <div class="detail-facts"><div><span>對戰時長</span><b>${durationBadge(m)}</b></div><div><span>實際對戰時間</span><b>${e(matchDateLabel(m))}</b></div><div><span>登錄時間</span><b>${e(formatDate(m.createdAt))}</b></div><div><span>登錄人</span><b>${e(playerName(m.recordedBy))}</b></div><div><span>備註</span><b>${e(m.note||'無')}</b></div></div>
 ${m.timing?.enabled?`<div class="detail-timing"><h3>⏱ 30 分鐘計時紀錄</h3><div class="history-stats"><span><b>${mmss(m.timing.playerAMs)}</b> ${e(playerName(m.playerA))}</span><span><b>${mmss(m.timing.playerBMs)}</b> ${e(playerName(m.playerB))}</span><span><b>${mmss(m.timing.unattributedMs)}</b> 間隔</span></div>
 ${turns.length?`<div class="table-wrap"><table class="table"><thead><tr><th>回合</th><th>玩家</th><th>時間</th></tr></thead><tbody>${turns.map((t,i)=>`<tr><td>${i+1}</td><td>${e(playerName(t.playerId))}</td><td>${mmss(t.durationMs)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted sm">沒有保存逐回合明細。</p>'}</div>`:''}
 `;
}
function decksPage(){
  const filtered=sortDeckLibrary(state.decks.filter(d=>d.ownerUid===state.user?.uid&&d.active!==false&&(state.filter==='ALL'||d.color===state.filter)),personalDeckStats(),state.deckSort);
  return `<div class="page-head"><div><div class="label-up">ACCOUNT DECK LIBRARY / PERSONAL</div><h1 style="margin-top:7px">牌組收藏</h1><p>你建立的牌組跟著帳號，加入新戰團後直接共用，不必重新上傳。</p></div><button class="btn btn-primary" data-action="new-deck">＋ 新增牌組</button></div><div class="filter-row"><button class="tab-chip ${state.filter==='ALL'?'active':''}" data-color-filter="ALL">全部 · ${state.decks.filter(x=>x.active!==false&&x.ownerUid===state.user?.uid).length}</button>${COLORS.map(c=>`<button class="tab-chip ${state.filter===c.id?'active':''}" data-color-filter="${c.id}"><span class="dot" style="background:${c.hex};margin-right:5px"></span>${c.name}</button>`).join('')}</div><div class="deck-sort-toolbar"><label for="deck-sort">牌組排序</label><select id="deck-sort" aria-label="依據勝率、使用場次或名稱排序">
  <option value="rate" ${state.deckSort==='rate'?'selected':''}>勝率（高至低）</option>
  <option value="rate-asc" ${state.deckSort==='rate-asc'?'selected':''}>勝率（低至高）</option>
  <option value="games" ${state.deckSort==='games'?'selected':''}>出場次數（多至少）</option>
  <option value="games-asc" ${state.deckSort==='games-asc'?'selected':''}>出場次數（少至多）</option>
  <option value="name" ${state.deckSort==='name'?'selected':''}>名稱（正序）</option>
  <option value="name-desc" ${state.deckSort==='name-desc'?'selected':''}>名稱（反序）</option>
 </select></div><div class="deck-grid">${filtered.length?filtered.map(deckCard).join(''):`<div class="empty" style="grid-column:1/-1"><span class="empty-icon">▤</span><h3>還沒有牌組</h3><p>新增圖片、名稱與顏色，建立你的第一副牌組。</p><button class="btn btn-primary btn-sm" data-action="new-deck">新增牌組</button></div>`}</div>`;
}
function deckCard(d){
 const cover=guardedImage(d.imageData);
 const mine=d.ownerUid===state.user?.uid&&!d.legacy;
 const dr=mine?personalDeckStats().find(x=>x.id===d.id)||{games:0,wins:0,rate:0}:deckRateInGroup(d.ownerUid,d.id);
 const role=deckDetailStats(d.ownerUid,d.id,mine?ownMatchHistory():state.matches,state.players,state.decks).sides;
 return `<article class="deck-card">
  <button type="button" class="deck-cover deck-cover-detail" data-action="deck-detail" data-id="${e(d.id)}" aria-label="查看 ${e(d.name)} 牌組詳細戰績">
    ${cover?`<img src="${cover}" alt="${e(d.name)} 封面">`:'<span class="deck-placeholder">UA</span>'}
    <span class="deck-color"><span class="dot" style="background:${colorOf(d.color).hex}"></span> ${e(colorOf(d.color).name)}</span>
  </button>
  <div class="deck-info"><h3>${e(d.name)}</h3><p>持有者：${e(playerName(d.ownerUid))}</p>
    <div class="deck-winrate"><strong>${dr.rate}% 勝率</strong><span>${dr.games} 場 · ${dr.wins} 勝</span></div><div class="deck-role-mini">⚔ 先攻 ${role.first.wins} 勝 · 🛡 後攻 ${role.second.wins} 勝</div>
    <button class="btn btn-ghost btn-full btn-sm" data-action="deck-detail" data-id="${e(d.id)}">查看詳細資料</button>
  </div></article>`;
}
function playersPage(){
  const s=getStats();const ranked=[...s.players].sort((a,b)=>b.rate-a.rate||b.wins-a.wins);
  return `<div class="page-head"><div><div class="label-up">PLAYERS / LEADERBOARD</div><h1 style="margin-top:7px">玩家戰績榜</h1><p>勝率、常用牌組與對戰成績，所有成員都能查看。</p></div><button class="btn btn-ghost" data-action="share-invite">↗ 邀請朋友加入</button></div><div class="player-grid">${ranked.map(p=>`<button class="player-card" data-action="player-detail" data-id="${e(p.id)}" style="text-align:left;color:inherit"><div class="player-line">${playerAvatar(p.id)}<div><strong>${e(p.nickname)}</strong><p class="muted sm">${p.id===state.user?.uid?'你自己':p.role==='owner'?'群組建立者':'對戰成員'}</p></div></div><div class="big-rate">${p.rate}% <span class="muted sm">WIN RATE</span></div><div class="bar-track"><div class="bar-fill" style="width:${p.rate}%"></div></div><div class="row-stats" style="margin-top:15px"><span><b>${p.games}</b> 場</span><span><b>${p.wins}</b> 勝</span><span><b>${p.losses}</b> 敗</span><span>${e(p.favorite?.name||'尚無牌組')}</span></div></button>`).join('')||'<div class="empty">尚無玩家</div>'}</div>`;
}
function rulesPage(){
  return `<div class="page-head"><div><div class="label-up">RULE ENGINE / AI ASSISTANT</div><h1 style="margin-top:7px">UA 規則助手</h1><p>只討論 UNION ARENA。請明確提供卡號、版本與完整效果文字，判斷會更準確。</p></div></div><div class="two-col"><section class="card"><div class="section-head"><h3>✦ 問 Gemini 一個規則問題</h3><span class="tag">${adapter?.aiEnabled?'AI 已啟用':'需要啟用 AI'}</span></div><div class="alert">AI 答覆不是官方裁定。系統已設定 UA 專屬提示，但目前未建立官方 FAQ 檢索資料庫；有爭議時仍應以適用版本的官方規則為準。</div><form data-form="ask-rule" style="margin-top:20px"><div class="field"><label>適用卡牌版本</label><select name="edition">${['繁體中文版','日文版','英文版','簡體中文版','混合版本'].map(v=>`<option ${state.rulesEdition===v?'selected':''}>${v}</option>`).join('')}</select></div><div class="field" style="margin-top:16px"><label>你的問題</label><textarea name="question" required minlength="6" maxlength="900" placeholder="例如：對手回合能否使用起動主要？如果涉及特定卡片，請提供卡號與效果文字。">${e(state.rulesQuestion)}</textarea></div><button class="btn btn-primary" type="submit" style="margin-top:14px" ${adapter?.aiEnabled?'':'disabled'}>✦ 送出問題</button></form>${state.rulesReply?`<div class="ai-results">${e(state.rulesReply)}</div>`:''}${!adapter?.aiEnabled?'<div class="hint" style="margin-top:12px">請依 README 啟用 Firebase AI Logic 並設定 App Check，按鈕才會生效；不可直接把 Gemini API Key 寫在公開的 GitHub Pages 原始碼中。</div>':''}</section><aside class="card"><h3>官方規則參考</h3><p class="muted sm" style="margin-top:10px">混合版本不代表所有語系的規則自動一致。遇到牌組與卡牌效果問題，請先指定版本。</p><div class="divider"></div><div class="source-links" style="flex-direction:column"><a target="_blank" rel="noopener noreferrer" href="https://www.unionarena-tcg.com/tc/rules/">↗ UA 繁體中文官方規則</a><a target="_blank" rel="noopener noreferrer" href="https://www.unionarena-tcg.com/na/faq/">↗ UA 英文版官方 FAQ</a><a target="_blank" rel="noopener noreferrer" href="https://www.unionarena-tcg.com/jp/">↗ UA 日文官方網站</a></div></aside></div>`;
}
function pickerOptions(players,selected,exclude='',allowGuest=false){return players.filter(p=>p.id!==exclude && (allowGuest||p.id!==GUEST_PLAYER_ID)).map(p=>`<option value="${e(p.id)}" ${selected===p.id?'selected':''}>${e(p.nickname)}</option>`).join('')}
function guestDefault(){return {name:'',color:'OTHER'}};
function deckInputFor(playerId,side,chosen,guestDeck,quick=false){
 if(playerId===GUEST_PLAYER_ID)return `<div class="field"><label>訪客玩家使用牌組</label><input name="guestDeckName" maxlength="42" required value="${e(guestDeck?.name||'')}" placeholder="例如：紫色魯夫（本場限定）"/><div class="hint">此牌組僅記錄在這場比賽，不會建立到「我的牌組」。</div><select name="guestDeckColor" style="margin-top:8px">${COLORS.map(c=>`<option value="${c.id}" ${(guestDeck?.color||'OTHER')===c.id?'selected':''}>${e(c.name)}</option>`).join('')}</select></div>`;
 const list=state.decks.filter(d=>d.ownerUid===playerId&&d.active!==false);
 const original=!quick&&inMatchForm()?state.draft.original:null;
 const samePlayers=original&&original.playerA===state.draft.playerA&&original.playerB===state.draft.playerB;
 const prior=samePlayers?original['deck'+side]:'';
 if(prior&&!list.some(d=>d.id===prior)){
   const old=deck(prior);
   list.unshift({id:prior,name:old?old.name+'（原牌組，已封存）':'原牌組 · '+shortId(prior),color:old?.color,original:true});
 }
 const active=list.find(d=>d.id===chosen);
 const query=!quick&&inMatchForm()?state.draft['query'+side]:undefined;
 const label=query??(active?`${active.name} · ${colorOf(active.color).name}`:'');
 return `<div class="field"><label for="deck-combo-${side}">${e(playerName(playerId))} 使用牌組</label>
   <div class="deck-combo" data-deck-combo="${side}">
     <input type="hidden" name="deck${side}" value="${e(active?.id||'')}">
     <div class="deck-combo-control">
       <input class="deck-combo-input" id="deck-combo-${side}" name="deckQuery${side}" value="${e(label)}"
        type="search" placeholder="輸入關鍵字，或展開選擇牌組" autocomplete="off" role="combobox"
        aria-autocomplete="list" aria-expanded="false" aria-controls="deck-combo-options-${side}" data-deck-side="${side}">
       <button type="button" class="deck-combo-toggle" data-action="deck-combo-toggle" aria-label="展開牌組列表" data-side="${side}">⌄</button>
     </div>
     <div class="deck-combo-options" id="deck-combo-options-${side}" role="listbox" hidden>
       ${list.map(d=>`<button type="button" class="deck-combo-option ${chosen===d.id?'selected':''}" role="option" aria-selected="${chosen===d.id?'true':'false'}"
          data-deck-choice="${e(d.id)}" data-side="${side}" data-search="${e(`${d.name} ${colorOf(d.color).name}`.toLocaleLowerCase())}">${e(d.name)} <small>${e(colorOf(d.color).name)}</small></button>`).join('')}
       <div class="deck-combo-empty" hidden>找不到符合的牌組</div>
     </div>
   </div>
   ${!list.length?'<div class="hint">該玩家目前沒有牌組，請先新增牌組。</div>':'<div class="hint">點擊欄位搜尋牌組名稱或顏色，也可以按右側箭頭展開全部。</div>'}
 </div>`;
}
function deckOptions(uid,chosen){return state.decks.filter(d=>d.ownerUid===uid&&d.active!==false).map(d=>`<option value="${e(d.id)}" ${chosen===d.id?'selected':''}>${e(d.name)} · ${e(colorOf(d.color).name)}</option>`).join('')}
function filterDeckCombo(combo,query=''){
 if(!combo)return;
 const needle=query.trim().toLocaleLowerCase();
 const options=[...combo.querySelectorAll('[data-deck-choice]')];
 let found=0;
 for(const item of options){const visible=!needle||item.dataset.search?.includes(needle);item.hidden=!visible;if(visible)found++;}
 const empty=combo.querySelector('.deck-combo-empty');if(empty)empty.hidden=found>0;
 const list=combo.querySelector('.deck-combo-options');if(list)list.hidden=false;
 combo.querySelector('.deck-combo-input')?.setAttribute('aria-expanded','true');
}
function closeDeckCombos(except=null){
 document.querySelectorAll('.deck-combo').forEach(combo=>{
   if(combo===except)return;
   const list=combo.querySelector('.deck-combo-options');if(list)list.hidden=true;
   combo.querySelector('.deck-combo-input')?.setAttribute('aria-expanded','false');
 });
}
function firstPlayerSelect(a,b,value=''){
 return `<div class="field field-full first-turn-field"><label for="first-player-select">誰先攻？</label>
   <select id="first-player-select" name="firstPlayer" aria-label="誰先攻？">
     <option value="${e(a)}" ${value===a?'selected':''}>${e(playerName(a))} 先攻</option>
     <option value="${e(b)}" ${value===b?'selected':''}>${e(playerName(b))} 先攻</option>
     <option value="" ${![a,b].includes(value)?'selected':''}>不紀錄先後攻</option>
   </select>
   <div class="hint">不紀錄先後攻時，總勝負正常計算，但不列入先後攻勝率。</div>
 </div>`;
}
const ownMatchHistory=()=>Object.values(state.personalHistory||{}).flat();
function firstTurnDetails(){
 const sides=sideRecordStats(state.user?.uid,ownMatchHistory());
 const renderSide=(title,s)=>`<section class="side-record-card"><h3>${title}</h3>
  <div class="stats-detail"><div class="stats-cell"><b>${s.games}</b><span>場次</span></div>
   <div class="stats-cell"><b>${s.wins}</b><span>勝</span></div><div class="stats-cell"><b>${s.losses}</b><span>敗</span></div>
   <div class="stats-cell"><b>${s.rate}%</b><span>勝率</span></div></div></section>`;
 return `<div class="side-record-details">${renderSide('⚔ 先攻',sides.first)}${renderSide('🛡 後攻',sides.second)}
 <p class="hint">已有先後攻紀錄：${sides.known} 場。另有 ${sides.unknown} 場歷史對戰未記錄先後攻，不影響總勝場、總勝率，但不參與先後攻勝率。</p>
 </div>`;
}
function deckReport(id,labels=new Map()){
 let d=deck(id);
 if(!d&&id?.startsWith(GUEST_DECK_ID+':')){
   const guest=getStats().players.find(p=>p.id===GUEST_PLAYER_ID)?.deckStats.find(x=>x.id===id);
   if(guest)d={...guest,ownerUid:GUEST_PLAYER_ID};
 }
 if(!d)return null;
 const mine=d.ownerUid===state.user?.uid;
 const guest=d.ownerUid===GUEST_PLAYER_ID;
 const history=mine?ownMatchHistory():guest?state.matches.filter(m=>
   id===`${GUEST_DECK_ID}:${m.guestDeck?.name}:${m.guestDeck?.color}`):state.matches;
 const info=deckDetailStats(d.ownerUid,guest?GUEST_DECK_ID:d.id,history,state.players,state.decks);
 const resolve=row=>{
   if(!row)return null;
   const extra=labels.get(row.key);
   return {...row,playerName:extra?.playerName||row.playerName,
     deckName:extra?.deckName||row.deckName,color:extra?.color||row.color};
 };
 return {d,mine,info:{...info,matchups:info.matchups.map(resolve),
   mostDefeated:resolve(info.mostDefeated),mostLostTo:resolve(info.mostLostTo)}};
}
async function resolveOpponentNames(draft){
 const report=deckReport(draft.id);
 if(!report||!adapter.getOpponentLabels)return;
 const missing=report.info.matchups.filter(row=>row.playerId!==GUEST_PLAYER_ID&&
   row.deckId&&(!player(row.playerId)||!deck(row.deckId))&&!draft.labels.has(row.key));
 const gid=state.groupId;
 for(let i=0;i<missing.length;i+=5){
   if(gid!==state.groupId||state.draft.labels!==draft.labels)return;
   await Promise.all(missing.slice(i,i+5).map(async row=>{
     try{
       const lookup=await adapter.getOpponentLabels(row.groupId||gid,row.playerId,row.deckId,
         !player(row.playerId),!deck(row.deckId));
       draft.labels.set(row.key,lookup);
     }catch{draft.labels.set(row.key,{});}
   }));
 }
 if(missing.length&&state.draft.labels===draft.labels)scheduleRender();
}
function deckDetailBody(){
 const report=deckReport(state.draft.id,state.draft.labels);
 if(!report)return '<div class="empty">找不到這副牌組。</div>';
 const {d,mine,info}=report;
 const renderRole=(name,side)=>`<div class="deck-detail-role"><strong>${name}</strong><span>${side.wins} 勝 / ${side.losses} 敗</span><b>${side.rate}%</b><small>${side.games} 場</small></div>`;
 const renderOpponent=(title,item,type)=>`<section class="deck-opponent-card"><h4>${title}</h4>
   ${item?`<strong>${e(item.playerName)}</strong><span>${e(item.deckName)}</span><small>${type==='win'?'擊敗':'落敗'} ${item[type==='win'?'wins':'losses']} 場</small>`:'<p class="muted sm">尚無相關對戰紀錄</p>'}</section>`;
 return `<div class="deck-detail">
  <div class="deck-detail-top">
   ${deckArtwork(d.ownerUid,d.id,d.name,'deck-detail-cover')}
   ${mine&&!d.legacy?`<div class="deck-detail-settings"><button class="btn btn-ghost btn-sm" data-action="deck-settings" aria-label="牌組設定">⚙ 設定</button>
     ${state.draft.settingsOpen?`<div class="deck-setting-menu"><button class="btn btn-outline btn-sm" data-action="deck-edit-from-detail" data-id="${e(d.id)}">編輯牌組</button><button class="btn btn-danger btn-sm" data-action="archive-deck" data-id="${e(d.id)}">封存牌組</button></div>`:''}</div>`:''}
  </div>
  <h3>${e(d.name)}</h3><p class="muted sm">${e(colorOf(d.color).name)} · ${e(playerName(d.ownerUid))}</p>
  <div class="stats-detail deck-detail-stats">
   <div class="stats-cell"><b>${info.games}</b><span>出場次數</span></div>
   <div class="stats-cell"><b>${info.wins}</b><span>勝場</span></div>
   <div class="stats-cell"><b>${info.losses}</b><span>敗場</span></div>
   <div class="stats-cell"><b>${info.rate}%</b><span>總勝率</span></div>
  </div>
  <p class="muted sm">建立時間：${d.createdAt?e(new Date(dateNum(d.createdAt)).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})):'—'}</p>
  <h3>先後攻戰績</h3>
  <div class="deck-detail-roles">${renderRole('⚔ 先攻',info.sides.first)}${renderRole('🛡 後攻',info.sides.second)}</div>
  <p class="hint">未記錄先後攻：${info.sides.unknown} 場；僅列入總戰績，不納入先後攻勝率。</p>
  <div class="matchup-heading"><h3>對戰相性</h3>
   <button type="button" class="btn btn-outline btn-sm" data-action="deck-matchups">對手牌組戰績（${info.matchups.length}） →</button>
  </div>
  <div class="deck-matchup-grid">${renderOpponent('克制最多',info.mostDefeated,'win')}${renderOpponent('被克制最多',info.mostLostTo,'loss')}</div>
  <p class="hint">依同一玩家＋對手牌組的對戰組合累計勝場／敗場；僅顯示有實際對戰紀錄的對手。</p>
  <p class="hint">這裡的勝負戰績是唯讀資料，編輯牌組只能修改封面、名稱與顏色。</p>
 </div>`;
}
function deckMatchupsBody(){
 const draft=state.draft,report=deckReport(draft.id,draft.labels);
 if(!report)return '<div class="empty">找不到這副牌組。</div>';
 const {d,mine,info}=report;
 const rows=info.matchups;
 if(draft.sort==='rate')rows.sort((a,b)=>b.wins/b.games-a.wins/a.games||b.games-a.games);
 if(draft.sort==='losses')rows.sort((a,b)=>b.losses-a.losses||b.games-a.games);
 if(draft.sort==='wins')rows.sort((a,b)=>b.wins-a.wins||b.games-a.games);
 return `<div class="matchups">
  <div class="matchup-intro"><span class="dot" style="background:${colorOf(d.color).hex}"></span>
   <h3>${e(d.name)}</h3><b>${info.games?info.rate+'%':'—'}</b></div>
  <p class="muted sm">${mine?'我的所有戰團':'目前戰團'} · ${info.games} 場 · ${info.wins} 勝 ${info.losses} 敗</p>
  ${rows.length?`<div class="matchup-filters">
   <input id="matchup-search" type="search" aria-label="搜尋對手或牌組" placeholder="搜尋對手或牌組" value="${e(draft.search)}">
   <select id="matchup-sort" aria-label="對手牌組排序">${optionsFor([['games','場次最多'],['rate','勝率最高'],['wins','勝場最多'],['losses','敗場最多']],draft.sort)}</select>
  </div><table class="matchup-table">
   <thead><tr><th>對手牌組</th><th>場次</th><th>勝</th><th>敗</th><th>勝率</th></tr></thead>
   <tbody>${rows.map(r=>`<tr><th scope="row"><strong>${e(r.deckName)}</strong>
    <small>${e(r.playerName)}${r.color?' · '+e(colorOf(r.color).name):''}${r.deckName==='未載入牌組'?' · '+e(shortId(r.deckId)):''}</small></th>
    <td>${r.games}</td><td class="won">${r.wins}</td><td class="lost">${r.losses}</td>
    <td><b>${r.rate}%</b><div class="matchup-bar"><span style="width:${r.rate}%"></span></div></td></tr>`).join('')}</tbody>
  </table><p class="hint matchup-no-result" hidden>查無符合的對手或牌組。</p>
  <p class="hint">勝敗以「${e(d.name)}」為準。同名牌組依持有者與牌組分開統計，訪客牌組依名稱和顏色區分。</p>`:
   '<div class="empty">這副牌組還沒有對戰紀錄。</div>'}
 </div>`;
}
function filterMatchups(){
 const keyword=state.draft.search.trim().toLocaleLowerCase();
 let found=false;
 for(const row of app.querySelectorAll('.matchup-table tbody tr')){
   row.hidden=!row.cells[0].textContent.toLocaleLowerCase().includes(keyword);
   if(!row.hidden)found=true;
 }
 const empty=$('.matchup-no-result');if(empty)empty.hidden=found;
}
function playerDecksBody(){
 const p=getStats().players.find(p=>p.id===state.draft.id);
 if(!p)return '<div class="empty">找不到玩家。</div>';
 return `<div class="player-deck-list">${topDecksByWinRate(p.deckStats,p.deckStats.length).map(d=>`
   <button type="button" data-action="deck-detail" data-id="${e(d.id)}">
    <span class="dot" style="background:${colorOf(d.color).hex}"></span>
    <span>${e(d.name)}<small>${d.games} 場 · ${d.wins} 勝 ${d.losses} 敗</small></span>
    <b>${d.rate}% →</b></button>`).join('')}</div>`;
}
function matchModalBody(){
  const d=state.draft;
  const pa=player(d.playerA),pb=player(d.playerB);
  return `<div class="mode-note">⚔ 每場只需要一個人填寫。${isPersonal()?'個人戰團可選「訪客玩家」，不需邀請對方註冊。訪客牌組僅保存於本場結果中。':'玩家 A 預設為你，也能代填群組內兩人的對戰。'}</div><form data-form="${d.isEdit?'edit-match':'new-match'}"><div class="form-grid"><div class="field"><label>玩家 A</label><select name="playerA" id="player-a">${pickerOptions(state.players,d.playerA,'',isPersonal())}</select></div><div class="field"><label>玩家 B</label><select name="playerB" id="player-b">${pickerOptions(state.players,d.playerB,d.playerA,isPersonal())}</select></div>${deckInputFor(d.playerA,'A',d.deckA,d.guestDeck)}${deckInputFor(d.playerB,'B',d.deckB,d.guestDeck)}${firstPlayerSelect(d.playerA,d.playerB,d.firstPlayer===undefined?d.playerA:d.firstPlayer)}<div class="field field-full"><label>本場勝者</label><div class="winner-options"><button class="winner-option ${d.winner===d.playerA?'selected':''}" type="button" data-action="pick-winner" data-winner="A">🏆 ${e(pa?.nickname||'玩家 A')}</button><button class="winner-option ${d.winner===d.playerB?'selected':''}" type="button" data-action="pick-winner" data-winner="B">🏆 ${e(pb?.nickname||'玩家 B')}</button></div></div><div class="field field-full"><label>實際對戰日期與時間</label><input type="datetime-local" name="playedAt" value="${e(state.draft.playedAt||localDateTimeValue())}" required><div class="hint">預設為現在；以實際對戰時間排序計算連勝；補登舊紀錄會插入對應日期，不會因登錄時間改變順序。</div></div>${durationFields(d)}<div class="field field-full"><label>備註（選填）</label><textarea name="note" maxlength="200" placeholder="例如：野場、三局兩勝…">${e(d.note||'')}</textarea></div></div><div class="modal-footer"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary" ${state.players.length<2?'disabled':''}>${d.isEdit?'儲存修改':'儲存戰績'} →</button></div></form>`;
}
function fixedMatchEditBody(tournament=false){
 const d=state.draft;
 const note=tournament?'修正牌組與時長不會變更勝者或賽程。':'可修正雙方牌組、勝者和備註。計時、回合與先後攻會保留。';
 return `<p class="mode-note">${note}</p><form data-form="${tournament?'edit-tournament-match':'edit-timed-match'}">
  <div class="form-grid">
   ${deckInputFor(d.playerA,'A',d.deckA,d.guestDeck)}
   ${deckInputFor(d.playerB,'B',d.deckB,d.guestDeck)}
   ${tournament?durationFields(d):`<div class="field field-full"><label>本場勝者</label><div class="winner-options">
    <button type="button" class="winner-option ${d.winner===d.playerA?'selected':''}" data-action="pick-winner" data-winner="A">🏆 ${e(playerName(d.playerA))}</button>
    <button type="button" class="winner-option ${d.winner===d.playerB?'selected':''}" data-action="pick-winner" data-winner="B">🏆 ${e(playerName(d.playerB))}</button>
   </div></div><div class="field field-full"><label>備註</label><textarea name="note" maxlength="200">${e(d.note||'')}</textarea></div>`}
  </div>
  <div class="modal-footer"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">儲存修改</button></div>
 </form>`;
}
function deckModalBody(){
 const d=state.draft,hasImage=!!guardedImage(d.imageData);
 return `<form data-form="save-deck"><div class="field"><label>牌組圖片</label>
   <div class="deck-image-editor">
     <div class="deck-image-preview" id="deck-upload">${hasImage?`<img src="${guardedImage(d.imageData)}" alt="牌組圖片預覽">`:'<span class="deck-image-empty">尚未上傳圖片 · 點右上角設定</span>'}</div>
     ${imageSettings('deck',hasImage,'cover','牌組圖片')}
   </div>
   <p class="hint">可固定裁切比例為 16:9；已有圖片請按右上角編輯，移除後才能重新上傳。</p></div>
   <div class="field mt"><label>牌組名稱</label><input name="name" required minlength="1" maxlength="42" value="${e(d.name||'')}" placeholder="例如：紫色魯夫"></div>
   <div class="field mt"><label>牌組持有者</label><input name="ownerUid" type="hidden" value="${e(state.user.uid)}"><div class="mode-note">${e(userLabel())} · 個人牌組庫（所有已加入戰團共用）</div></div>
   <div class="field mt"><label>牌組顏色</label><div class="color-choices">${COLORS.map(c=>`<button type="button" class="color-choice ${d.color===c.id?'selected':''}" data-action="pick-deck-color" data-color="${c.id}"><span class="dot" style="background:${c.hex}"></span>${c.name}</button>`).join('')}</div></div>
   <div class="modal-footer"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button><button class="btn btn-primary" type="submit">${d.id?'儲存修改':'建立牌組'} →</button></div></form>`;
}

function playerModalBody(){
  const stats=getStats().players.find(p=>p.id===state.draft.id);
  if(!stats)return '<div class="empty">找不到玩家</div>';
  const card=state.playerCard;
  const groupVisible=card===undefined?false:(card?card.showGroupStats!==false:true);
  const self=stats.id===state.user?.uid;
  const total=card?.showOverallStats?card.totalStats:null;
  const topDecks=groupVisible?topDecksByWinRate(stats.deckStats,5):[];
  const favoriteMatches=card?.favoriteDeck?.name
    ?state.decks.filter(d=>d.ownerUid===stats.id&&d.name===card.favoriteDeck.name&&d.color===card.favoriteDeck.color)
    :[];
  const favoriteId=favoriteMatches.length===1?favoriteMatches[0].id:'';
  return `<div class="player-card-banner">${guardedCover(card?.coverData)?`<img src="${guardedCover(card.coverData)}" alt="" aria-hidden="true">`:''}<div class="player-line">${playerAvatar(stats.id,'avatar-player')}
    <div><div class="player-card-name-row"><h2>${e(stats.nickname)}</h2>${levelNameBadge(stats.id)}</div><p class="muted sm">${self?'你自己的玩家名片':'其他玩家的名片'} · ${e(state.group?.name||'')}</p></div></div></div>
    ${card?.showBio&&card.bio?`<section class="card" style="margin-top:14px"><h3>關於我</h3><p class="muted">${e(card.bio)}</p></section>`:''}
    ${card?.showFavoriteDeck&&card.favoriteDeck?.name&&!topDecks.length?`<section class="card" style="margin-top:14px"><h3>♡ 最愛牌組</h3><div class="deck-favorite-feature">${deckArtwork(stats.id,favoriteId,card.favoriteDeck.name,'deck-art-favorite')}<div class="deck-favorite-info"><strong>${e(card.favoriteDeck.name)}</strong><span>${e(colorOf(card.favoriteDeck.color).name)}</span><small>使用此牌組：${Number(card.favoriteDeckStats?.games||0)} 場 · ${Number(card.favoriteDeckStats?.wins||0)} 勝 · ${Number(card.favoriteDeckStats?.rate||0)}% 勝率（公開快照）</small></div></div></section>`:''}
    ${groupVisible?`<h3 style="margin-top:18px">目前戰團戰績</h3><div class="stats-detail">
      <div class="stats-cell"><b>${stats.games}</b><span>場次</span></div>
      <div class="stats-cell"><b>${stats.wins}</b><span>勝場</span></div>
      <div class="stats-cell"><b>${stats.rate}%</b><span>勝率</span></div></div>`:''}
    ${topDecks.length?`<section class="card" style="margin-top:14px"><div class="section-head"><h3>牌組勝率 TOP 5</h3><span class="tag">此戰團 · 最多五副</span></div><div class="deck-top-five">${topDecks.map((d,i)=>`<div class="deck-top-five-item"><span class="deck-top-five-rank">${i+1}</span><button type="button" class="deck-top-five-open" data-action="deck-detail" data-id="${e(d.id)}" aria-label="查看 ${e(d.name)} 詳細牌組戰績">${deckArtwork(stats.id,d.id,d.name,'deck-art-top-five')}</button><div class="deck-top-five-info"><strong>${e(d.name)}${card?.showFavoriteDeck&&favoriteId===d.id?' <span class="deck-fav-tag">♡ 最愛</span>':''}</strong><span>${e(colorOf(d.color).name)} · ${d.games} 場 / ${d.wins} 勝 / ${d.losses} 敗</span></div><b class="deck-top-five-rate">${d.rate}%</b></div>`).join('')}</div><p class="hint">依勝率排序，相同勝率優先顯示場次較多的牌組。</p>${stats.deckStats.length>5?`<button type="button" class="btn btn-outline btn-full" data-action="player-decks" data-id="${e(stats.id)}">全部出賽牌組（${stats.deckStats.length}） →</button>`:''}</section>`:''}
    ${total?`<h3 style="margin-top:18px">個人公開總戰績</h3><div class="stats-detail">
      <div class="stats-cell"><b>${Number(total.games)||0}</b><span>總場次</span></div>
      <div class="stats-cell"><b>${Number(total.wins)||0}</b><span>勝場</span></div>
      <div class="stats-cell"><b>${Number(total.rate)||0}%</b><span>勝率</span></div></div><p class="muted sm">這是玩家上次更新公開名片時的戰績快照。</p>`:''}
    ${!groupVisible&&!total?'<div class="hint" style="margin-top:16px">這位玩家沒有開放名片戰績。</div>':''}
    ${self?'<button class="btn btn-outline btn-full" data-tab="profile" style="margin-top:18px">編輯我的公開名片</button>':''}`;
}

function tournamentMatchModalBody(){
 const t=state.tournaments.find(t=>t.id===state.tournamentId);
 if(!t)return '<div class="empty">找不到這場錦標賽。</div>';
 if(t.createdBy!==state.user?.uid)return '<div class="empty">只有房主可以設定賽事對戰。</div>';
 const r=state.draft.round,i=state.draft.match;
 const m=deserializeTournamentRounds(t.rounds)[r]?.[i];
 if(!m?.a||!m?.b||m.winner)return '<div class="empty">這場賽程尚未開放或已完成。</div>';
 const da=state.decks.filter(d=>d.ownerUid===m.a&&d.active!==false);
 const db=state.decks.filter(d=>d.ownerUid===m.b&&d.active!==false);
 // Guests do not need accounts/decks. Bracket-only results never affect
 // registered player or deck statistics.
 if(isTournamentGuest(m.a)||isTournamentGuest(m.b)||!da.length||!db.length){
   return `<div class="tournament-match-dialog"><p class="hint">${e(t.title)} · 第 ${r+1} 輪第 ${i+1} 場 · ${e(tournamentFormatName(t))}</p>
     <div class="tournament-fixed-players"><strong>${e(tournamentNickname(t,m.a))}</strong><b>VS</b><strong>${e(tournamentNickname(t,m.b))}</strong></div>
     <div class="mode-note">此場只記錄錦標賽勝者與晉級／瑞士制積分，不會新增正式對戰戰績或修改個人勝率。</div>
     <form data-form="tournament-result-simple"><input type="hidden" name="round" value="${r}"><input type="hidden" name="match" value="${i}">
       <div class="field mt"><label>本場勝者</label><select name="winner" required>
         <option value="${e(m.a)}">${e(tournamentNickname(t,m.a))} 勝</option>
         <option value="${e(m.b)}">${e(tournamentNickname(t,m.b))} 勝</option>
       </select></div>
       <div class="modal-footer"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>
         <button type="submit" class="btn btn-primary">確認勝負 →</button></div></form></div>`;
 }
 const selector=(owner,decks,side)=>{
   const first=decks[0];
   return `<div class="tournament-deck-choice">
     ${deckArtwork(owner,first?.id,first?.name||'尚無牌組','deck-art-tournament')}
     <div class="field"><label>${e(tournamentNickname(t,owner))} 的牌組</label>
       <select name="deck${side}" required ${decks.length?'':'disabled'}>${decks.map(d=>`<option value="${e(d.id)}">${e(d.name)} · ${e(colorOf(d.color).name)}</option>`).join('')||'<option value="">尚無可用牌組</option>'}</select>
     </div></div>`;
 };
 return `<div class="tournament-match-dialog">
   <p class="hint">${e(t.title)} · 第 ${r+1} 輪第 ${i+1} 場。對戰雙方由抽籤固定，不可更改。</p>
   <div class="tournament-fixed-players"><strong>${e(tournamentNickname(t,m.a))}</strong><b>VS</b><strong>${e(tournamentNickname(t,m.b))}</strong></div>
   <form data-form="tournament-result">
    <input type="hidden" name="round" value="${r}"><input type="hidden" name="match" value="${i}">
    <div class="tournament-deck-choices">${selector(m.a,da,'A')}${selector(m.b,db,'B')}</div>
    ${firstPlayerSelect(m.a,m.b,m.a)}
    <div class="field mt"><label>本場勝者</label><select name="winner" required>
      <option value="${e(m.a)}">${e(tournamentNickname(t,m.a))} 勝</option>
      <option value="${e(m.b)}">${e(tournamentNickname(t,m.b))} 勝</option>
    </select></div>
    <div class="field mt"><label>實際對戰日期與時間</label><input type="datetime-local" name="playedAt" value="${localDateTimeValue()}" required><div class="hint">預設目前時間，也可以補登過去的對戰。</div></div>
    ${durationFields()}
    <div class="field mt"><label>備註（選填）</label><textarea name="note" maxlength="200" placeholder="戰術、轉捩點、加賽等"></textarea></div>
    ${!da.length||!db.length?'<p class="hint">雙方必須先建立至少一副啟用中的牌組，才能登錄此場。</p>':''}
    <div class="modal-footer"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary" ${da.length&&db.length?'':'disabled'}>儲存本場並晉級 →</button></div>
   </form>
 </div>`;
}
function renderModal(){if(!state.modal)return '';let title,body;switch(state.modal){case 'match':title='新增對戰紀錄';body=matchModalBody();break;case 'match-edit':title='編輯對戰紀錄';body=matchModalBody();break;case 'match-edit-timed':title='編輯計時對戰結果';body=fixedMatchEditBody();break;case 'match-edit-tournament':title='編輯賽事牌組與時長';body=fixedMatchEditBody(true);break;case 'match-detail':title='對戰詳情';body=matchDetailBody();break;case 'deck-matchups':title='對手牌組戰績';body=deckMatchupsBody();break;case 'player-decks':title='全部出賽牌組';body=playerDecksBody();break;case 'deck-detail':title='牌組詳情';body=deckDetailBody();break;case 'turn-stats':title='先後攻戰績';body=firstTurnDetails();break;case 'frame-settings':title='設定外框';body=frameInventory();break;case 'level-guide':title='玩家等級說明';body=levelGuide();break;case 'streak-guide':title='連勝外框說明';body=streakGuide();break;case 'card-settings':title='設定個人名片';body=playerCardSettings();break;case 'account-info':title='帳號資訊';body=accountInfoBody();break;case 'tournament-detail':title='錦標賽詳情';body=tournamentDetailBody();break;case 'tournament-match':title='設定錦標賽對戰';body=tournamentMatchModalBody();break;case 'deck':title=state.draft.id?'編輯牌組':'新增牌組';body=deckModalBody();break;case 'player':title='玩家詳細戰績';body=playerModalBody();break;case 'tournament-create':title='建立錦標賽';body=`<form data-form="create-tournament"><div class="field"><label>錦標賽名稱</label><input name="title" minlength="2" maxlength="60" required placeholder="例如：UA 週末冠軍盃"></div><div class="field mt"><label>選擇賽制</label><select name="format" required><option value="single">單淘汰（輸一場即淘汰）</option><option value="swiss">瑞士制（依積分每輪重新配對）</option></select><p class="hint">名單建立完成後才會產生賽程。瑞士制輪次依人數自動決定，最多五輪。</p></div><div class="field mt"><label>賽事說明（選填）</label><textarea name="description" maxlength="240" rows="3" placeholder="例如：友誼賽、集合時間、對戰規則"></textarea></div><div class="field mt"><label>錦標賽舉辦日期與時間</label><input type="datetime-local" name="eventAt" required value="${localDateTimeValue()}"><div class="hint">預設目前時間，可填寫實際舉辦的過去日期；每場淘汰賽還會各自記錄對戰時間。</div></div><div class="alert" style="margin-top:14px">可從戰團挑選正式玩家或輸入訪客名稱。只有房主可確定名單、產生賽程與登錄勝者。公開觀賽連結可免登入查看賽程，不會公開私人對戰團與牌組資料。</div><div class="modal-footer"><button type="button" class="btn btn-ghost" data-action="close-modal">取消</button><button type="submit" class="btn btn-primary">建立錦標賽</button></div></form>`;break;case 'more':title='功能選單';body=`<div class="more-links">${[['trends','↗ 戰績趨勢'],['profile','◉ 個人資料'],['groups','⇄ 我的對戰團'],['players','♟ 玩家排行'],['rules','✦ 規則 AI']].map(([id,label])=>`<button class="nav" data-tab="${id}">${label}</button>`).join('')}</div>`;break;case 'invite':title='邀請朋友';body=`<p class="muted sm">將連結傳給朋友，對方註冊登入後就能加入你的對戰群組。具有連結的人可申請加入，請只傳給信任的朋友。</p><div class="divider"></div><label>對戰團名稱</label><div class="group-pill" style="display:inline-block;margin-bottom:17px">${e(state.group?.name)}</div><label>邀請連結</label><div class="invite-id"><span class="mono">${e(inviteUrl())}</span><button class="btn btn-primary btn-sm" data-action="copy-invite">複製</button></div><div class="hint">好友完成登入後即可進入群組；同一個帳號可參加多個群組。</div>`;break;default:body='';title='';}
  return `<div class="modal-backdrop" data-action="backdrop"><div class="modal" data-modal="${e(state.modal)}" role="dialog" tabindex="-1" aria-modal="true" aria-label="${e(title)}"><div class="modal-header">${state.modalStack.length?'<button type="button" class="modal-back" data-action="modal-back">← 上一頁</button>':''}<h2>${e(title)}</h2><button type="button" class="close" data-action="close-dialogs" aria-label="關閉視窗">✕</button></div>${body}</div></div>`;
}

function groupHubPage(){
  return `<div class="page-head"><div><div class="label-up">PLAY GROUPS / SWITCH</div><h1>我的對戰團</h1><p>同一帳號可參加多個戰團；戰績依戰團分開，牌組則由帳號共用。</p></div><button class="btn btn-primary" data-action="switch-group">＋ 新增或加入對戰團</button></div><div class="group-card-grid">${state.groupIds.map(id=>`<section class="card group-card"><span class="tag">${id===personalGroupId(state.user?.uid||'')?'🏠 個人戰團':id===state.groupId?'目前所在對戰團':'已加入'}</span><h3>${e(state.groupDetails[id]|| (id===state.groupId?state.group?.name:id))}</h3><p class="muted sm">${id===personalGroupId(state.user?.uid||'')?'不需要對手註冊，即可記錄訪客對戰':id===state.groupId?`${state.players.length} 名玩家 · ${state.matches.filter(m=>m.status==='active').length} 場對戰`:'切換後可查看該團戰績與牌組'}</p><button class="btn ${id===state.groupId?'btn-ghost':'btn-outline'}" data-action="select-group-card" data-id="${e(id)}">${id===state.groupId?'返回目前群組':'切換到這個對戰團'} →</button></section>`).join('')}</div><div class="card" style="margin-top:18px"><h3>想邀請朋友加入目前的對戰團？</h3><p class="muted sm" style="margin:9px 0 15px">邀請連結只供加入對戰團；錦標賽的公開觀賽連結是另一個網址。</p><button class="btn btn-ghost" data-action="share-invite">↗ 複製／查看邀請連結</button></div>`;
}

function personalExtras(){
  const totals=ownStats(),c=state.myCard||{};
  const mine=state.decks.filter(d=>d.ownerUid===state.user?.uid&&d.active!==false);
  const groups=totals.byGroup.map(g=>`<tr><td><strong>${e(state.groupDetails[g.groupId]||g.groupId)}</strong></td><td>${g.games}</td><td>${g.wins}</td><td>${g.losses}</td><td>${g.rate}%</td><td><button class="btn btn-ghost btn-sm" data-action="my-group-matches" data-id="${e(g.groupId)}">查看</button></td></tr>`).join('');
  const checked=key=>c[key]!==false?'checked':'';
  const fav=(c.favoriteDeck?.name||'');
  return `<section class="card" style="margin-top:20px">
    <div class="section-head"><h3>⚔ 我的個人總戰績</h3><span class="tag">跨 ${state.groupIds.length} 個戰團</span></div>
    ${!state.historyReady?'<div class="hint">正在載入各戰團戰績，請稍後…</div>':''}
    <div class="stats-detail">
      <div class="stats-cell"><b>${totals.games}</b><span>總場次</span></div>
      <div class="stats-cell"><b>${totals.wins}</b><span>總勝場</span></div>
      <div class="stats-cell"><b>${totals.losses}</b><span>總敗場</span></div>
      <div class="stats-cell"><b>${totals.rate}%</b><span>總勝率</span></div>
    </div>
    <div class="role-summary-compact">
      <div><strong>⚔ 先攻</strong><span>${sideRecordStats(state.user?.uid,ownMatchHistory()).first.wins} 勝 · ${sideRecordStats(state.user?.uid,ownMatchHistory()).first.rate}%</span></div>
      <div><strong>🛡 後攻</strong><span>${sideRecordStats(state.user?.uid,ownMatchHistory()).second.wins} 勝 · ${sideRecordStats(state.user?.uid,ownMatchHistory()).second.rate}%</span></div>
      <button type="button" class="btn btn-outline btn-sm" data-action="turn-stats">查看先後攻詳細 →</button>
    </div>
    <div class="divider"></div><h3>各戰團戰績</h3>
    <div class="table-wrap" style="margin-top:12px"><table class="table"><thead><tr>
      <th>戰團</th><th>場次</th><th>勝</th><th>敗</th><th>勝率</th><th>明細</th>
    </tr></thead><tbody>${groups}</tbody></table></div>
    <p class="muted sm">僅統計你有參賽的有效場次；替別人代填不計入個人戰績。撤銷的對戰不列入。</p>
  </section>
  <section class="card" style="margin-top:20px">
    <div class="section-head"><h3>▤ 我的牌組勝率</h3><span class="tag">跨戰團累計</span></div>
    <div class="deck-rate-list">${personalDeckStats().map(d=>`<div class="deck-rate-row"><span>${e(d.name)}</span><strong>${d.rate}%</strong><small>${d.games} 場 · ${d.wins} 勝 · ${d.losses} 敗</small></div>`).join('')||'<div class="empty">尚無個人牌組的對戰紀錄。</div>'}</div>
  </section>
`;
}


function playerCardSettings(){
 const c=state.myCard||{},mine=state.decks.filter(d=>d.ownerUid===state.user?.uid&&d.active!==false);
 const checked=key=>c[key]!==false?'checked':'',fav=c.favoriteDeck?.name||'';
 return `<div class="card-settings-modal">
  <section class="card card-settings-content">
    <div class="section-head"><h3>◉ 公開玩家名片設定</h3><span class="tag">自行決定分享內容</span></div>
    <p class="muted sm">其他登入玩家點你的名片會看到你勾選的項目；Email、群組清單與完整私人對戰明細不會公開。</p>
    <form data-form="save-card" style="margin-top:15px"><div class="field card-cover-editor"><label>個人名片背景圖片</label><p class="hint">只顯示在名片上方、頭像與名字後方，會自動暗化，不會覆蓋戰績。</p><div class="card-banner-image-editor"><div class="card-cover-preview" id="card-cover-preview">${guardedCover(state.draft.cardCoverData??c.coverData)?`<img src="${guardedCover(state.draft.cardCoverData??c.coverData)}" alt="名片背景預覽">`:'<span class="profile-cover-placeholder">尚未設定名片背景</span>'}</div>${imageSettings('card-cover',!!guardedCover(state.draft.cardCoverData??c.coverData),'cardCover','名片背景圖片')}</div></div><div class="divider"></div>
      <label class="field"><input type="checkbox" name="showBio" ${checked('showBio')}> 公開我的個人簡介</label>
      <label class="field" style="margin-top:11px"><input type="checkbox" name="showGroupStats" ${checked('showGroupStats')}> 名片顯示目前戰團戰績</label>
      <label class="field" style="margin-top:11px"><input type="checkbox" name="showOverallStats" ${checked('showOverallStats')}> 公開跨戰團的個人總戰績</label>
      <label class="field" style="margin-top:11px"><input type="checkbox" name="showFavoriteDeck" ${checked('showFavoriteDeck')}> 公開最愛牌組</label>
      <div class="field" style="margin-top:11px"><label>選擇最愛牌組</label><select name="favoriteDeckId">
        <option value="">不指定</option>
        ${mine.map(d=>`<option value="${e(d.id)}" ${d.name===fav||(!fav&&d.id===mine[0]?.id)?'selected':''}>${e(d.name)} · ${e(colorOf(d.color).name)}</option>`).join('')}
      </select></div>
      <p class="hint">總戰績會在儲存公開名片時建立快照；之後他人新增你的戰績，快照不會自動變動。戰團排行榜仍依實際紀錄計算。</p>
      <button class="btn btn-primary" type="submit" style="margin-top:18px">儲存公開名片</button>
    </form>
  </section>
 </div>`;
}
function accountInfoBody(){
 const me=getStats().players.find(p=>p.id===state.user?.uid);
 return `<section class="card account-info-modal">
 <div class="profile-info-row"><span>Email</span><strong>${e(state.user?.email||'未設定')}</strong></div>
 <div class="profile-info-row"><span>信箱驗證</span><strong>${state.user?.emailVerified?'已驗證':'尚未驗證'}</strong></div>
 <div class="profile-info-row"><span>加入對戰團</span><strong>${state.groupIds.length} 個</strong></div>
 <div class="profile-info-row"><span>目前團內戰績</span><strong>${me?`${me.wins} 勝 / ${me.losses} 敗`:'尚無紀錄'}</strong></div>
 <div class="divider"></div><h3>我加入的對戰團</h3>
 ${state.groupIds.map(id=>`<button class="nav" data-action="select-group-card" data-id="${e(id)}">⇄ ${e(state.groupDetails[id]||id)} ${id===state.groupId?'· 目前':''}</button>`).join('')}
 <div class="hint">Email 與密碼由 Firebase Authentication 管理，無法在此直接修改。</div>
 </section>`;
}
function personalTournamentEntries(){
 return Object.entries(state.personalTournaments||{}).flatMap(([groupId,ts])=>(ts||[]).map(t=>({...t,groupId})));
}
function tournamentNickname(t,uid){return t.participants?.find(p=>p.uid===uid)?.nickname||'未知玩家'}
const tournamentFormatName=t=>t?.format==='swiss'?'瑞士制':'單淘汰';
function swissPanel(t,isPublic=false){
  if(t?.format!=='swiss')return '';
  const normalized=isPublic?{...t,participants:(t.participants||[]).map(p=>({uid:p.name,nickname:p.name}))}:t;
  const rows=swissStandings(normalized);
  return `<section class="swiss-standing-section"><div class="section-head"><h3>📊 瑞士制積分排名</h3><span class="tag">${deserializeTournamentRounds(t.rounds).length} / ${swissRoundLimit(rows.length)} 輪</span></div><div class="table-wrap"><table class="table swiss-standing-table"><thead><tr><th>排名</th><th>玩家</th><th>積分</th><th>勝</th><th>敗</th><th>輪空</th><th>對手分</th></tr></thead><tbody>${rows.map(p=>`<tr><td>${p.rank}</td><td>${e(p.nickname)}${p.guest?' · 訪客':''}</td><td><strong>${p.points}</strong></td><td>${p.wins}</td><td>${p.losses}</td><td>${p.byes}</td><td>${p.buchholz}</td></tr>`).join('')}</tbody></table></div><p class="hint">勝利與輪空各 1 分，失敗 0 分；同分先比對手分（Buchholz），再比勝場數，仍相同依原始名單順序排序。每輪全部完成後自動安排下一輪。</p></section>`;
}
function tournamentCompletedTime(t){return dateNum(t.eventAt)||dateNum(t.createdAt)||dateNum(t.updatedAt)}
function tournamentResultCard(t,groupId){
 const podium=tournamentPodium(t);
 const third=podium.thirdPlace.map(id=>tournamentNickname(t,id)).join('、')||'未產生';
 return `<article class="tournament-result-item">
  <div class="tournament-result-main"><small>${e(formatDate(t.eventAt||t.createdAt))} · ${t.participants?.length||0} 人參賽 · ${e(tournamentFormatName(t))}</small>
   <strong>🏆 ${e(t.title)}</strong>
   <span>🥇 ${e(tournamentNickname(t,podium.champion))}　🥈 ${e(tournamentNickname(t,podium.runnerUp))}　🥉 ${e(third)}</span></div>
  <button class="btn btn-outline btn-sm" type="button" data-action="tournament-detail" data-id="${e(t.id)}" data-group="${e(groupId)}">賽事詳情</button>
 </article>`;
}
function tournamentMedalPanel(){
 const entries=personalTournamentEntries()
   .filter(t=>t.status==='completed'&&t.participants?.some(p=>p.uid===state.user?.uid))
   .sort((a,b)=>tournamentCompletedTime(b)-tournamentCompletedTime(a));
 const medal=tournamentMedals(state.user?.uid,entries);
 return `<section class="card tournament-medal-panel">
   <div class="section-head"><h3>🏆 我的錦標賽戰績</h3><span class="tag">跨戰團</span></div>
   <div class="tournament-medal-stats">
     <div><span>🥇</span><b>${medal.champion}</b><small>冠軍</small></div>
     <div><span>🥈</span><b>${medal.runnerUp}</b><small>亞軍</small></div>
     <div><span>🥉</span><b>${medal.thirdPlace}</b><small>季軍</small></div>
     <div><span>🏟</span><b>${medal.events}</b><small>完賽次數</small></div>
   </div>
   ${!state.tournamentHistoryReady?'<p class="hint">正在載入已加入戰團的賽事紀錄…</p>':''}
   <div class="tournament-results-list">${entries.map(t=>tournamentResultCard(t,t.groupId)).join('')||'<p class="muted sm">尚無已完賽的錦標賽。</p>'}</div>
   <p class="hint">若單敗淘汰賽沒有季軍戰，準決賽落敗者會並列季軍。</p>
 </section>`;
}
function tournamentDetailBody(){
 const gid=state.draft.groupId,id=state.draft.id;
 const list=gid===state.groupId?state.tournaments:state.personalTournaments[gid]||[];
 const t=list.find(x=>x.id===id);
 if(!t)return '<div class="empty">找不到賽事，請確認目前的戰團或重新載入。</div>';
 const podium=tournamentPodium(t),snapshot=publicTournamentSnapshot(t);
 return `<div class="tournament-detail">
  <div class="label-up">TOURNAMENT RESULTS</div>
  <h3>${e(t.title)}</h3>
  <p class="muted sm">${e(state.groupDetails[gid]||gid)} · ${e(formatDate(t.eventAt||t.createdAt))} · ${t.participants?.length||0} 人參加 · ${e(tournamentFormatName(t))} · ${e(tournamentStatus(t.status))}</p>
  <p class="muted sm">${e(t.description||tournamentFormatName(t)+'錦標賽')}</p>
  <div class="tournament-podium-list">
    <div><b>🥇 冠軍</b><span>${podium.champion?e(tournamentNickname(t,podium.champion)):'尚未產生'}</span></div>
    <div><b>🥈 亞軍</b><span>${podium.runnerUp?e(tournamentNickname(t,podium.runnerUp)):'尚未產生'}</span></div>
    <div><b>🥉 季軍</b><span>${podium.thirdPlace.length?e(podium.thirdPlace.map(id=>tournamentNickname(t,id)).join('、')):'尚未產生'}</span></div>
  </div>
  <h4>參賽名單 · ${t.participants?.length||0} 人</h4>
  <div class="tournament-detail-entrants">${(t.participants||[]).map(p=>`<span class="tag">${e(p.nickname)}</span>`).join('')}</div>
  <h4>完整賽程與結果</h4>
  ${swissPanel(snapshot,true)}${tournamentBracket(snapshot.rounds,true,false,t)}
 </div>`;
}

function frameInventory(){
 const best=ownedBestStreak(),unlocked=unlockedStreakFrames(best);
 const selected=state.profile?.frameChoice||'none';
 return `<section class="profile-frame-settings">
 <div class="section-head"><h3>設定外框</h3><span class="tag">永久收藏 · ${unlocked.length} / 4</span></div>
 <p class="hint">只要曾達到指定連勝，就永久獲得對應外框。選定後會顯示於頭像及玩家名片，換戰團也會保留。</p>
 <div class="frame-inventory-grid">
   <button type="button" class="frame-inventory-item ${selected==='none'?'selected':''}" data-action="choose-streak-frame" data-frame="none">
     <span class="avatar-frame-none">${playerAvatar(state.user?.uid,'avatar-tier-preview',null)}</span>
     <strong>不使用外框</strong><small>${selected==='none'?'✓ 使用中':'自由切換'}</small>
   </button>
   ${STREAK_FRAME_TIERS.map(t=>{
      const owned=unlocked.includes(t.id);
      return `<button type="button" class="frame-inventory-item ${selected===t.id?'selected':''} ${owned?'':'locked'}"
       data-action="choose-streak-frame" data-frame="${t.id}" ${owned?'':'disabled'} aria-label="${e(t.label)}${owned?'已解鎖':'未解鎖'}">
       ${playerAvatar(state.user?.uid,'avatar-tier-preview',t.id)}
       <strong>${e(t.label)}</strong><small>${owned?(selected===t.id?'✓ 使用中':'已解鎖 · 可選擇'):`連勝 ${t.threshold} 場解鎖`}</small>
      </button>`;
   }).join('')}
 </div><div class="frame-inventory-guide">${streakGuide()}</div></section>`;
}
function levelProgressPanel(){
 const progress=ownProgress();
 return `<section class="profile-level-panel profile-level-compact">
   <div class="section-head"><h3>玩家等級</h3><div class="profile-level-actions"><span class="tag">Lv. ${progress.level}</span><button type="button" class="level-help-icon" data-action="level-guide" aria-label="查看等級與經驗值說明" title="等級說明">ⓘ</button></div></div>
   <div class="level-progress-heading"><strong>${n(progress.totalXp)} XP</strong><small>${n(progress.intoLevel)} / ${n(progress.nextLevelXp)} XP</small></div>
   <div class="level-progress-track"><span style="width:${progress.progress}%"></span></div>
 </section>`;
}
function levelGuide(){
 const progress=ownProgress();
 return `<section class="level-guide-content">
   <div class="level-guide-overview"><strong>目前 Lv. ${progress.level}</strong><span>${n(progress.totalXp)} XP · 距離下一級還差 ${n(progress.remainingXp)} XP</span></div>
   <p class="hint">每場勝利獲得 100 XP、失敗獲得 40 XP；從 Lv.1 升 Lv.2 需要 100 XP，之後每升一級，下級所需經驗值增加 20 XP。達到門檻會自動升級。</p>
   <h3>等級徽章獎勵</h3>
   <div class="level-milestone-gallery">${LEVEL_FRAME_THRESHOLDS.map(level=>`<div class="level-milestone-preview ${progress.level>=level?'unlocked':'locked'}">
     <img src="./assets/level-frame-${level}.svg?v=2.8" alt="${level} 等等級徽章" loading="lazy">
     <small>${progress.level>=level?'已解鎖':`Lv. ${level} 解鎖`}</small>
   </div>`).join('')}</div>
   <p class="hint">達到百等里程碑後，玩家名片上會在名字旁顯示對應的最高已解鎖等級徽章。這個徽章和連勝頭像外框是兩套獨立獎勵。</p>
 </section>`;
}
function streakGuide(){
 const streak=groupStreak(state.user?.uid),best=ownedBestStreak();
 const unlocks=unlockedStreakFrames(best),selected=state.profile?.frameChoice||'none';
 return `<section class="card streak-guide">
  <div class="section-head"><h3>✦ 永久連勝頭像外框</h3><span class="tag">跨戰團解鎖</span></div>
  <div class="streak-status"><strong>目前戰團連勝 ${streak.current} 場</strong><span>生涯最高連勝 ${best} 場 · 已永久收藏 ${unlocks.length} 款</span></div>
  <div class="streak-tier-grid">${STREAK_FRAME_TIERS.map(t=>`<div class="streak-tier-card${unlocks.includes(t.id)?' achieved':''}">
    ${playerAvatar(state.user?.uid,'avatar-tier-preview',t.id)}
    <strong>${t.threshold} 場連勝</strong><small>${e(t.label)} · ${unlocks.includes(t.id)?'已擁有':'尚未解鎖'}${selected===t.id?' · 使用中':''}</small>
  </div>`).join('')}</div>
  <p class="hint">外框一旦解鎖即永久保留，不因後續輸掉而消失。請到「我的個人資料 → 頭像下方的設定外框」選擇。連勝依各戰團的實際對戰時間計算。</p>
 </section>`;
}
function profilePage(){
  const me=getStats().players.find(p=>p.id===state.user?.uid);
  return `<div class="page-head"><div><div class="label-up">ACCOUNT / PERSONAL PROFILE</div><h1>我的個人資料</h1><p>編輯你的全站暱稱，並查看帳號所屬的對戰團。</p></div></div><div class="profile-grid profile-grid-single"><section class="card profile-account-card"><div class="profile-cover">${guardedCover(state.profile?.profileCoverData)?`<img src="${guardedCover(state.profile.profileCoverData)}" alt="個人資料背景">`:'<span class="profile-cover-placeholder">尚未設定背景圖片</span>'}${imageSettings('profile-cover',!!guardedCover(state.profile?.profileCoverData),'profileCover','個人資料背景')}</div><div class="profile-heading">${playerAvatar(state.user?.uid,'avatar-large')}<div><h2>${e(userLabel())} <span class="profile-level-label">Lv. ${ownProgress().level}</span></h2><p class="muted sm">個人資料 · 點選「查看帳號資訊」可檢視 Email</p></div>${imageSettings('avatar',!!guardedAvatar(state.profile?.avatarData),'avatar','個人頭像')}</div><button class="btn btn-outline btn-sm profile-frame-open" type="button" data-action="open-frame-settings">✦ 設定外框</button><div class="avatar-editor"><p class="hint">頭像可再次調整裁切範圍；如需上傳新照片，請先從頭像設定移除舊圖。</p></div>${levelProgressPanel()}<div class="divider"></div><form data-form="save-profile"><div class="field"><label>公開玩家暱稱</label><input name="nickname" minlength="2" maxlength="24" required value="${e(userLabel())}" placeholder="你的顯示名稱"></div><div class="field mt"><label>個人簡介（只有你自己能在此頁查看）</label><textarea name="bio" maxlength="160" rows="4" placeholder="例如：喜歡紫色牌組">${e(state.profile?.bio||'')}</textarea></div><div class="profile-quick-actions"><button type="button" class="btn btn-outline" data-action="open-card-settings">◉ 設定個人名片</button><button type="button" class="btn btn-outline" data-action="open-account-info">▤ 查看帳號資訊</button></div><div class="hint">儲存後會同步更新你已加入對戰團的玩家暱稱；歷史勝負不會因此刪除。</div><button class="btn btn-primary" type="submit" style="margin-top:18px">儲存個人資料</button></form></section></div>` + tournamentMedalPanel() + personalExtras();
}
const tournamentStatus=s=>({registration:'開放報名',running:'進行中',completed:'已完賽',cancelled:'已取消'})[s]||'未知狀態';
function spectatorUrl(publicId){const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('watch',publicId);return u.href;}
function tournamentBracket(rounds,isPublic=false,host=false,tournament=null){
  rounds=deserializeTournamentRounds(rounds);
  if(!rounds.length)return '<div class="empty">尚未抽籤產生賽程</div>';
  const label=uid=>isPublic?uid:(uid?tournament?.participants?.find(p=>p.uid===uid)?.nickname||state.players.find(p=>p.id===uid)?.nickname||'參賽者':'待決定');
  return `<div class="bracket-scroller"><div class="bracket-board">${rounds.map((round,ri)=>`<section class="bracket-round"><h3>ROUND ${ri+1}${tournament?.format!=='swiss'&&ri===rounds.length-1?' · 決賽':''}</h3>${round.map((m,mi)=>{
    const a=isPublic?m.a:label(m.a),b=isPublic?m.b:label(m.b),winner=m.winner?(isPublic?m.winner:label(m.winner)):'';
    return `<div class="bracket-match"><small class="muted">MATCH ${mi+1}${m.bye?' · 輪空':''}</small><div class="bracket-person ${m.winner&&m.winner===m.a?'winner':''}">${e(a||'待定')}${m.winner===m.a&&m.a?' 🏆':''}</div><div class="bracket-person ${m.winner&&m.winner===m.b?'winner':''}">${e(b||(m.bye?'輪空':'待定'))}${m.winner===m.b&&m.b?' 🏆':''}</div>${!isPublic&&host&&m.a&&m.b&&!m.winner?`<div class="bracket-actions"><button class="btn btn-outline btn-sm" data-action="tournament-match" data-round="${ri}" data-match="${mi}">⚔ 登錄本場勝負</button></div>`:winner?`<div class="muted sm">勝者：${e(winner)} ${!isPublic&&m.matchId?`<button class="btn btn-ghost btn-sm" data-action="match-detail" data-id="${e(m.matchId)}">查看對戰詳情</button>`:''} </div>`:''}</div>`;
  }).join('')}</section>`).join('')}</div></div>`;
}
function tournamentPage(){
  const selected=state.tournaments.find(t=>t.id===state.tournamentId);
  if(!selected){
    const tournaments=[...state.tournaments].sort((a,b)=>dateNum(b.createdAt)-dateNum(a.createdAt));
    return `<div class="page-head"><div><div class="label-up">TOURNAMENTS / BRACKET</div><h1>錦標賽</h1><p>可選單淘汰或瑞士制，先完成參賽名單，再產生對戰順序。</p></div><button class="btn btn-primary" data-action="new-tournament">＋ 建立錦標賽</button></div><div class="tournament-grid">${tournaments.length?tournaments.map(t=>`<button class="card tournament-card" data-action="select-tournament" data-id="${e(t.id)}"><div class="tournament-card-head"><span class="tag">${tournamentStatus(t.status)}</span><span class="muted sm">${e(tournamentFormatName(t))} · ${(t.participants||[]).length}/32 人</span></div><h3>${e(t.title)}</h3><p>${e(t.description||'單敗淘汰賽')}</p><div class="tournament-card-foot"><span>${t.createdBy===state.user?.uid?'👑 我是房主':'♟ 我是團員'}</span><span>查看賽程 →</span></div></button>`).join(''):`<div class="card empty"><h3>尚無錦標賽</h3><p>開始建立第一場 UA Arena 錦標賽。</p><button class="btn btn-primary" data-action="new-tournament">建立錦標賽</button></div>`}</div>`;
  }
  const host=selected.createdBy===state.user?.uid;
  const open=selected.status==='registration';
  const available=state.players.filter(p=>p.id!==GUEST_PLAYER_ID&&!selected.participants.some(x=>x.uid===p.id));
  return `<div class="page-head"><div><button class="text-link" data-action="tournament-back">← 返回錦標賽列表</button><div class="label-up" style="margin-top:15px">TOURNAMENT ROOM / ${host?'HOST':'PARTICIPANT'}</div><h1>${e(selected.title)}</h1><p>${e(selected.description||tournamentFormatName(selected)+'錦標賽')} · ${e(tournamentFormatName(selected))} · ${tournamentStatus(selected.status)} · ${e(formatDate(selected.eventAt||selected.createdAt))} 舉辦</p></div><div class="tournament-head-actions"><button class="btn btn-ghost" data-action="copy-spectator" data-id="${e(selected.publicId)}">↗ 複製公開觀賽連結</button>${host?`<button class="btn btn-danger" type="button" data-action="delete-tournament" data-id="${e(selected.id)}">刪除整場錦標賽</button>`:''}</div></div><div class="tournament-overview"><div class="metric"><div class="metric-label">賽事狀態</div><div class="metric-num mint" style="font-size:21px">${tournamentStatus(selected.status)}</div></div><div class="metric"><div class="metric-label">參賽人數</div><div class="metric-num">${selected.participants.length}</div></div><div class="metric"><div class="metric-label">賽事房主</div><div class="metric-num" style="font-size:19px">${e(selected.hostName||playerName(selected.createdBy))}</div></div><div class="metric"><div class="metric-label">冠軍</div><div class="metric-num gold" style="font-size:19px">${selected.champion?e(tournamentNickname(selected,selected.champion)):'尚未產生'}</div></div></div><div class="two-col"><section class="card"><div class="section-head"><h3>♟ 參賽者名單</h3><span class="tag">${selected.participants.length}/32</span></div>${(selected.participants||[]).map((part,i)=>`<div class="tournament-entrant"><span>${i+1}. ${e(part.nickname)} ${part.guest?'· 訪客':''} ${part.uid===selected.createdBy?'👑':''}</span>${host&&open?`<button class="btn btn-ghost btn-sm" data-action="remove-entrant" data-id="${e(part.uid)}">移除</button>`:''}</div>`).join('')||'<div class="empty">房主尚未加入參賽者</div>'}${host&&open?`<form data-form="tournament-add" class="tournament-add"><div class="field"><label>從目前戰團選擇玩家</label><select name="uid" required><option value="">選擇玩家</option>${available.map(p=>`<option value="${e(p.id)}">${e(p.nickname)}</option>`).join('')}</select></div><button class="btn btn-outline" type="submit" ${available.length?'':'disabled'}>加入名單</button></form><form data-form="tournament-add-guest" class="tournament-add"><div class="field"><label>手動輸入訪客名稱（免註冊）</label><input name="nickname" maxlength="24" required placeholder="例如：現場訪客 Alice"></div><button class="btn btn-outline" type="submit" ${selected.participants.length<32?'':'disabled'}>加入訪客名單</button></form><div class="divider"></div><p class="hint">請先確認所有參賽者；產生賽程後無法更動名單。</p><button class="btn btn-primary btn-full" data-action="tournament-start" ${selected.participants.length>=2?'':'disabled'}>確認名單 · 產生對戰順序</button>`:''}${host&&open&&state.tournamentRequests.length?`<div class="divider"></div><h3 style="margin-bottom:12px">等待房主核准 · ${state.tournamentRequests.length} 人</h3>${state.tournamentRequests.map(req=>`<div class="tournament-entrant"><span>${e(req.nickname)}</span><button class="btn btn-outline btn-sm" data-action="approve-entrant" data-id="${e(req.uid)}">核准報名</button></div>`).join('')}`:''}${!host&&open&&!selected.participants.some(p=>p.uid===state.user?.uid)?`<div class="divider"></div><button class="btn ${state.myTournamentRequest?'btn-ghost':'btn-primary'} btn-full" data-action="request-entrant" ${state.myTournamentRequest?'disabled':''}>${state.myTournamentRequest?'已送出報名申請 · 等待房主核准':'我要報名參加錦標賽'}</button>`:''}${!host&&selected.participants.some(p=>p.uid===state.user?.uid)?'<div class="alert" style="margin-top:16px">你已列入參賽名單。</div>':''}</section><section class="card"><h3>公開觀賽</h3><p class="muted sm" style="margin:10px 0">無需登入即可觀看賽程與戰況。公開資料僅包含賽事標題、參賽者暱稱及勝負結果。</p><div class="invite-id"><span class="mono">${e(spectatorUrl(selected.publicId))}</span><button class="btn btn-primary btn-sm" data-action="copy-spectator" data-id="${e(selected.publicId)}">複製</button></div><div class="divider"></div><h3>權限說明</h3><p class="muted sm" style="margin-top:12px">房主可加入戰團玩家或手動輸入訪客；訪客不需要帳號。僅記錄賽事勝負的場次不計入個人正式戰績；公開觀賽連結仍為唯讀。</p></section></div><section class="card" style="margin-top:20px"><div class="section-head"><h3>🏆 ${e(tournamentFormatName(selected))}賽程</h3><span class="tag">${e(tournamentFormatName(selected))}</span></div>${swissPanel(selected)}${tournamentBracket(selected.rounds,false,host,selected)}</section>`;
}
function publicWatchPage(){
  const t=state.publicTournament;
  app.innerHTML=`<div class="watch-page"><div class="watch-header"><div class="logo" style="margin:0"><span class="logo-icon">UA</span> UA <span class="arena">ARENA</span></div><button class="btn btn-ghost btn-sm" data-action="watch-home">返回 UA Arena</button></div><div class="watch-content"><div class="label-up">LIVE TOURNAMENT / PUBLIC VIEW</div>${t?`<h1>${e(t.title)}</h1><p class="muted">${e(t.description||'公開賽程')} · ${e(tournamentFormatName(t))} · ${tournamentStatus(t.status)}</p><div class="tournament-overview" style="margin-top:25px"><div class="metric"><div class="metric-label">賽事狀態</div><div class="metric-num mint" style="font-size:21px">${tournamentStatus(t.status)}</div></div><div class="metric"><div class="metric-label">參賽人數</div><div class="metric-num">${t.participants?.length||0}</div></div><div class="metric"><div class="metric-label">賽事房主</div><div class="metric-num" style="font-size:18px">${e(t.hostName||'')}</div></div><div class="metric"><div class="metric-label">冠軍</div><div class="metric-num gold" style="font-size:20px">${e(t.champion||'尚未產生')}</div></div></div><section class="card"><h3>參賽者</h3><div class="public-entrant-list">${(t.participants||[]).map(p=>`<span class="tag">${e(p.name)}</span>`).join('')||'<span class="muted">尚未公布名單</span>'}</div></section><section class="card" style="margin-top:18px"><div class="section-head"><h3>賽程與即時戰況</h3><span class="tag">${e(tournamentFormatName(t))} · 自動同步</span></div>${swissPanel(t,true)}${tournamentBracket(t.rounds,true,false,t)}</section><p class="muted sm" style="margin-top:22px">此連結為公開唯讀頁面，不提供修改賽程或存取私人戰績的權限。</p>`:`<div class="card" style="margin-top:30px"><h2>${state.publicWatchError?'無法載入賽事':'正在載入公開賽程…'}</h2><p class="muted">${e(state.publicWatchError||'請確認觀賽連結。')}</p></div>`}</div></div>`;
}
function ensureQuickDraft(force=false){
  const d=state.quickDraft;
  const validA=state.players.some(p=>p.id===d.playerA);
  const validB=state.players.some(p=>p.id===d.playerB);
  if(force||!validA||!validB||d.playerA===d.playerB){
    const a=state.players.find(p=>p.id===state.user?.uid)?.id||state.players[0]?.id||'';
    const b=isPersonal()?GUEST_PLAYER_ID:state.players.find(p=>p.id!==a)?.id||'';
    state.quickDraft={playerA:a,playerB:b,deckA:pickDeck(a),deckB:pickDeck(b),guestDeck:guestDefault(),timerEnabled:true};
  }else{
    // onSnapshot can deliver members before their personal decks. Reconcile the
    // selected IDs on every render, without overwriting a valid user selection.
    d.deckA=d.playerA===GUEST_PLAYER_ID?GUEST_DECK_ID:pickDeck(d.playerA,d.deckA);
    d.deckB=d.playerB===GUEST_PLAYER_ID?GUEST_DECK_ID:pickDeck(d.playerB,d.deckB);
  }
}
function quickSetupPage(){
  ensureQuickDraft();const d=state.quickDraft;
  return `<section class="card quick-form"><div class="section-head"><h3>快速建立一場對戰</h3><span class="tag">由任何一位群組成員操作</span></div>
    <form data-form="quick-setup"><div class="form-grid"><div class="field"><label>玩家 A</label><select name="playerA">${pickerOptions(state.players,d.playerA,'',isPersonal())}</select></div>
    <div class="field"><label>玩家 B</label><select name="playerB">${pickerOptions(state.players,d.playerB,d.playerA,isPersonal())}</select></div>
    ${deckInputFor(d.playerA,'A',d.deckA,d.guestDeck,true)}
    ${deckInputFor(d.playerB,'B',d.deckB,d.guestDeck,true)}
    </div><label class="quick-switch"><input type="checkbox" name="timerDisabled" ${!d.timerEnabled?'checked':''}/><span><strong>不使用計時，直接登錄勝負</strong><small>預設使用 30 分鐘計時。如要補登或只記錄結果，請勾選此選項，並可填寫過去的對戰日期。</small></span></label>
    ${(!d.deckA&&d.playerA!==GUEST_PLAYER_ID)||(!d.deckB&&d.playerB!==GUEST_PLAYER_ID)?'<div class="hint">正在同步雙方的個人牌組；若長時間沒有牌組，請確認該玩家已建立並啟用自己的牌組。</div>':''}
    <div class="modal-footer" style="padding-bottom:0"><button type="submit" class="btn btn-primary" ${(!d.deckA&&d.playerA!==GUEST_PLAYER_ID)||(!d.deckB&&d.playerB!==GUEST_PLAYER_ID)?'disabled':''}>${d.timerEnabled?'建立計時對戰 →':'直接輸入勝負 →'}</button></div></form></section>`;
}
function quickResultForm(s){
  const timed=Boolean(s),d=s||state.quickPending;
  if(!d)return '';
  return `${timed?'<div class="modal-backdrop quick-result-backdrop"><div class="modal quick-result-dialog" role="dialog" aria-modal="true" aria-label="登錄計時對戰結果">':''}<section class="card quick-form"><div class="section-head"><h3>🏆 登錄勝負結果</h3><button class="btn btn-ghost btn-sm" data-action="${timed?'quick-result-close':'quick-setup-back'}">← 返回</button></div>
    <p class="muted sm">${e(playerName(d.playerA))}（${e(battleDeckName(d,'A'))}） VS ${e(playerName(d.playerB))}（${e(battleDeckName(d,'B'))}）</p>
    ${timed?`<p class="hint">提交時會自動結束目前回合，儲存每回合及兩位玩家累計用時。時間用完不會自動判定勝者。</p>`:''}
    <form data-form="quick-result"><div class="field mt"><label>本場勝利者</label><select name="winner" required><option value="${e(d.playerA)}">🏆 ${e(playerName(d.playerA))}</option><option value="${e(d.playerB)}">🏆 ${e(playerName(d.playerB))}</option></select></div>
    ${!timed?firstPlayerSelect(d.playerA,d.playerB,d.playerA):''}
    ${!timed?`<div class="field mt"><label>實際對戰日期與時間</label><input type="datetime-local" name="playedAt" required value="${localDateTimeValue()}"><div class="hint">可回填過去時間；登錄時間另外保存。</div></div>${durationFields()}`:`<div class="hint">對戰時間使用計時開始時間。</div>`}<div class="field mt"><label>備註（選填）</label><textarea name="note" maxlength="200" placeholder="例如：時間到、加賽等"></textarea></div>
    <button class="btn btn-primary" type="submit" style="margin-top:15px">確認儲存結果 →</button></form></section>${timed?'</div></div>':''}`;
}
function quickSessionPage(s){
 // Keep the original clock/session intact. Corrections live on the official result.
 const result=s.status==='finished'&&state.matches.find(m=>m.id===s.resultMatchId&&m.quickMatchId===s.id);
 if(result)s={...s,deckA:result.deckA,deckB:result.deckB,guestDeck:result.guestDeck};
 const c=quickClock(s),playing=['ready','running'].includes(s.status),timedDone=s.status==='finished',paused=!!s.pausedAtMs;
 const total=mmss(c.remainingMs);
 const turnRows=(s.turns||[]).slice().reverse().map((t,i)=>`<tr><td>${s.turns.length-i}</td><td>${e(playerName(t.playerId))}</td><td class="mono">${mmss(t.durationMs)}</td></tr>`).join('');
 const duelStage=s.status==='ready'&&s.duelRolled===false
   ?`<div class="duel-stage"><h3>⚔ 開始決鬥</h3><p>不用猜拳！系統隨機抽出誰來決定先後攻。</p><button class="btn btn-primary btn-full duel-main-button" data-action="duel-draw">⚔ 開始決鬥</button></div>`
   :s.status==='ready'&&s.duelRolled===true&&!s.firstPlayer
   ?`<div class="duel-stage"><h3>🎲 由 ${e(playerName(s.decider))} 決定先後攻</h3><p>抽中的玩家選自己先攻或後攻，尚未開始計時。</p><div class="duel-choose-row">
     <button class="btn btn-primary" data-action="duel-choose" data-first="${e(s.decider)}">⚔ 我要先攻</button>
     <button class="btn btn-outline" data-action="duel-choose" data-first="${e(s.decider===s.playerA?s.playerB:s.playerA)}">🛡 我要後攻</button>
    </div></div>`
   :s.firstPlayer?`<div class="duel-stage duel-stage-ready"><strong>⚔ ${e(playerName(s.firstPlayer))} 先攻 · 🛡 ${e(playerName(s.firstPlayer===s.playerA?s.playerB:s.playerA))} 後攻</strong>
     ${!s.startedAtMs?'<p>先後攻已確認，請由先攻者按「回合開始」啟動計時。</p>':''}</div>`:'';
 const clockLabel=paused?'⏸ 已暫停 · 點「繼續計時」恢復':c.expired?'時間已到，請登錄結果':s.duelRolled===false?'請先按「開始決鬥」':s.duelRolled===true&&!s.firstPlayer?'等待決定先後攻':!s.startedAtMs?'先攻者按回合開始才啟動計時':s.activePlayer?`目前回合：${e(playerName(s.activePlayer))}`:'等待回合開始';
 return `<section class="card quick-session"><div class="section-head"><h3>⏱ ${e(playerName(s.playerA))} VS ${e(playerName(s.playerB))}</h3><span class="tag">${timedDone?'已完成':s.status==='cancelled'?'已取消':s.status==='ready'?'等待開始':paused?'已暫停':'進行中'}</span></div>
 ${duelStage}
 <div class="quick-clock ${paused?'is-paused':''} ${c.expired?'expired':''}"><span>30:00 總倒數</span><strong class="qm-time-left">${total}</strong><small class="qm-time-state">${clockLabel}</small></div>
 ${playing&&s.status==='running'&&s.startedAtMs?`<div class="quick-pause-controls"><button class="btn ${paused?'btn-primary':'btn-outline'} btn-full" data-action="${paused?'quick-resume':'quick-pause'}">${paused?'▶ 繼續計時':'⏸ 暫停計時'}</button></div>`:''}
 <div class="quick-players">${[s.playerA,s.playerB].map((id,i)=>`<div class="quick-player ${s.activePlayer===id?'is-active':''}">
  <div class="quick-player-visual">${battleDeckArtwork(s,i===0?'A':'B')}<div class="quick-player-identity"><strong>${e(playerName(id))}</strong><span>${e(battleDeckName(s,i===0?'A':'B'))}</span>
  ${s.firstPlayer?`<small class="turn-position">${id===s.firstPlayer?'⚔ 先攻':'🛡 後攻'}</small>`:''}</div></div>
  <div class="quick-player-time ${i===0?'qm-player-a':'qm-player-b'}">${mmss(i===0?c.playerAMs:c.playerBMs)}</div>
  ${playing?(paused?`<button class="btn btn-ghost btn-full" disabled>⏸ 計時暫停中</button>`:s.activePlayer===id?`<button class="btn btn-primary btn-full" data-action="quick-turn-end">■ 回合結束 · 自動交棒</button>`:s.activePlayer?`<button class="btn btn-ghost btn-full" disabled>對手計時中</button>`:s.duelRolled===false||(s.duelRolled===true&&!s.firstPlayer)?'':!s.startedAtMs&&s.firstPlayer&&s.firstPlayer!==id?`<button class="btn btn-ghost btn-full" disabled>等待先攻者啟動</button>`:`<button class="btn btn-primary btn-full" data-action="quick-turn-start" data-player="${e(id)}" ${c.expired?'disabled':''}>▶ 回合開始</button>`):''}
 </div>`).join('')}</div>
 
 <div class="hint">按「回合結束」會立即啟動對方回合；只有按下暫停，才會停止整場倒數與玩家時間。關閉頁面不會自動暫停。</div>
 <div class="quick-summary">${s.startedAtMs?`<span>對戰時長 <b class="qm-elapsed">${mmss(c.elapsedMs)}</b></span>`:''}<span>已完成回合：<b>${c.turns}</b></span><span>未歸屬空檔：<b class="qm-gap">${mmss(c.unattributedMs)}</b></span></div>
 ${playing?`${!paused&&(s.duelRolled===undefined||!!s.startedAtMs)?`<button class="btn btn-primary btn-full" data-action="quick-result-open" style="margin-top:18px">🏆 結束對戰並登錄結果</button>`:''}<button class="btn btn-ghost btn-full" style="margin-top:8px" data-action="quick-cancel">取消本場（不計勝負）</button>`:''}
 ${(s.turns||[]).length?`<div class="divider"></div><h3 class="quick-history-title">回合用時紀錄</h3><div class="table-wrap"><table class="table"><thead><tr><th>回合</th><th>玩家</th><th>花費時間</th></tr></thead><tbody>${turnRows}</tbody></table></div>`:''}
 </section>${state.quickResultOpen&&playing?quickResultForm(s):''}`;
}
function quickHistoryMatches(){
 const search=state.quickHistorySearch.trim().toLocaleLowerCase();
 const from=state.quickHistoryFrom?new Date(state.quickHistoryFrom).getTime():-Infinity;
 const to=state.quickHistoryTo?new Date(state.quickHistoryTo).getTime()+59999:Infinity;
 return state.quickMatches.filter(q=>!q.hiddenAt&&['finished','cancelled'].includes(q.status)).filter(q=>{
   const when=Number(q.startedAtMs||q.createdAtMs||0);
   const text=[playerName(q.playerA),playerName(q.playerB),
     new Date(when||Date.now()).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})].join(' ').toLocaleLowerCase();
   return when>=from&&when<=to&&(!search||text.includes(search));
 }).sort((a,b)=>(b.startedAtMs||b.createdAtMs||0)-(a.startedAtMs||a.createdAtMs||0));
}
function quickHistoryRows(items){
 const shown=items.slice(0,state.quickHistoryLimit);
 return `<div class="quick-list">${shown.map(q=>`<div class="quick-list-entry">
   <button type="button" class="quick-list-row ${state.quickSessionId===q.id&&!state.quickCreate?'selected':''}" data-action="quick-select" data-id="${e(q.id)}">
    <span class="quick-list-meta"><strong>${e(playerName(q.playerA))} vs ${e(playerName(q.playerB))}</strong>
     <small>${e(new Date(q.startedAtMs||q.createdAtMs||Date.now()).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}))} ${q.startedAtMs?durationBadge({durationMs:quickClock(q).elapsedMs}):''}</small></span>
    <span class="tag">${q.status==='finished'?'已完成':q.status==='ready'?'待開始':q.status==='running'?(q.pausedAtMs?'已暫停':quickClock(q).expired?'已超時':'進行中'):'已取消'}</span>
   </button>
   ${canRemoveQuick(q)?`<div class="quick-history-settings">
     <button type="button" class="quick-history-gear" data-action="quick-history-settings" aria-label="場次設定" aria-expanded="false" title="場次設定">⚙</button>
     <div class="quick-history-menu" hidden><button type="button" data-action="quick-remove" data-id="${e(q.id)}">移除這筆速配場次</button></div>
   </div>`:''}
 </div>`).join('')||'<div class="empty">查無符合的歷史場次。</div>'}</div>
 ${items.length>state.quickHistoryLimit?`<button type="button" class="btn btn-ghost btn-full quick-history-more" data-action="quick-history-more">顯示更多（已顯示 ${shown.length} / ${items.length} 場）</button>`:''}`;
}
function refreshQuickHistoryResults(){
 const results=document.getElementById('quick-history-results');
 if(!results)return;
 const items=quickHistoryMatches();
 results.innerHTML=quickHistoryRows(items);
 const counter=document.getElementById('quick-history-count');
 if(counter)counter.textContent=`${items.length} / ${state.quickMatches.filter(q=>!q.hiddenAt&&['finished','cancelled'].includes(q.status)).length} 場`;
}
function quickActiveRows(active){
 if(!active.length)return '<div class="empty">目前沒有等待開始或進行中的對戰。新建立的計時場次會出現在這裡。</div>';
 return `<div class="quick-list quick-active-list">${active.map(q=>{
   const status=q.status==='ready'?'待開始':q.pausedAtMs?'已暫停':quickClock(q).expired?'已超時':'進行中';
   return `<div class="quick-list-entry">
     <button type="button" class="quick-list-row ${state.quickSessionId===q.id&&!state.quickCreate?'selected':''}"
       data-action="quick-select" data-id="${e(q.id)}" aria-label="查看 ${e(playerName(q.playerA))} 與 ${e(playerName(q.playerB))} 的計時場次">
       <span class="quick-list-meta"><strong>${e(playerName(q.playerA))} vs ${e(playerName(q.playerB))}</strong>
        <small>${e(new Date(q.startedAtMs||q.createdAtMs||Date.now()).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit'}))} · 點擊查看計時</small></span>
       <span class="tag">${status}</span>
     </button>
   </div>`;
 }).join('')}</div>`;
}
function quickPage(){
 const visible=state.quickMatches.filter(x=>!x.hiddenAt);
 const active=visible.filter(x=>x.status==='ready'||x.status==='running').sort((a,b)=>(b.createdAtMs||0)-(a.createdAtMs||0));
 // A Quick Match timer can only be opened by selecting its own session ID.
 const selected=!state.quickCreate&&state.quickSessionId?visible.find(x=>x.id===state.quickSessionId):null;
 const items=quickHistoryMatches();
 return `<div class="page-head"><div><div class="label-up">QUICK MATCH / 30-MINUTE CLOCK</div><h1>Quick Match</h1><p>30 分鐘計時與直接記錄兩種模式，對戰結果會保存在目前戰團。</p></div><button class="btn btn-primary" data-action="quick-new">＋ 新對戰</button></div>
 ${state.players.length<2?`<section class="card"><div class="empty">請先建立個人牌組或邀請其他玩家加入對戰團。</div></section>`:state.quickPending?quickResultForm(null):state.quickCreate?quickSetupPage():selected?quickSessionPage(selected):`<section class="card"><div class="empty">正在同步已選取的計時對戰…</div><button class="btn btn-outline btn-full" data-action="quick-new">＋ 返回新對戰</button></section>`}
 <section class="card quick-session-list quick-active-section"><div class="section-head"><h3>⏱ 已開啟的計時對戰</h3><span class="tag">${active.length} 場</span></div>
 <p class="muted sm quick-history-hint">此戰團正在進行或等待開始的場次都在下方。只有點選某場才會開啟對應計時器，不會自動顯示其他人的畫面。</p>
 ${quickActiveRows(active)}
 </section>
 <section class="card quick-session-list"><div class="section-head"><h3>歷史對戰及計時場次</h3><span class="tag" id="quick-history-count">${items.length} / ${visible.filter(q=>['finished','cancelled'].includes(q.status)).length} 場</span></div>
 <p class="muted sm quick-history-hint">已結束或取消的場次保留在這裡，預設只顯示最新五場；進行中的計時器請從上方列表選擇。移除場次不會刪除已登錄的正式戰績。</p>
 <div class="quick-history-filters">
   <label>搜尋玩家或時間<input type="search" id="quick-history-search" value="${e(state.quickHistorySearch)}" placeholder="輸入玩家名稱、日期或時間" autocomplete="off" aria-label="搜尋歷史計時場次"></label>
   <label>開始時間<input type="datetime-local" id="quick-history-from" value="${e(state.quickHistoryFrom)}"></label>
   <label>結束時間<input type="datetime-local" id="quick-history-to" value="${e(state.quickHistoryTo)}"></label>
   <button type="button" class="btn btn-ghost btn-sm" data-action="quick-history-clear">清除篩選</button>
 </div>
 <div id="quick-history-results">${quickHistoryRows(items)}</div>
 </section>`;
}
function refreshQuickClock(){
 if(state.tab!=='quick'||state.quickCreate)return;
 const s=state.quickMatches.find(x=>x.id===state.quickSessionId);if(!s)return;
 const c=quickClock(s);const container=$('.quick-session');if(!container)return;
 const text=(sel,value)=>{const el=container.querySelector(sel);if(el)el.textContent=value};
 text('.qm-elapsed',mmss(c.elapsedMs));text('.qm-time-left',mmss(c.remainingMs));text('.qm-player-a',mmss(c.playerAMs));text('.qm-player-b',mmss(c.playerBMs));text('.qm-gap',mmss(c.unattributedMs));
 text('.qm-time-state',s.pausedAtMs?'⏸ 已暫停 · 點「繼續計時」恢復':c.expired?'時間已到，請登錄結果':s.duelRolled===false?'請先按「開始決鬥」':s.duelRolled===true&&!s.firstPlayer?'等待選擇先後攻':!s.startedAtMs?'先攻者按回合開始才啟動計時':s.activePlayer?`目前回合：${playerName(s.activePlayer)}`:'等待回合開始');
 container.querySelector('.quick-clock')?.classList.toggle('expired',c.expired);
 if(c.expired)container.querySelectorAll('[data-action="quick-turn-start"]').forEach(b=>b.disabled=true);
}
// The display shows whole seconds. Avoid 4 UI wakeups per second on every tab.
setInterval(refreshQuickClock,1000);
function inviteUrl(){let url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('join',state.groupId);return url.href}
function render(){
 if(!state.modal)state.modalStack.length=0;
 if(state.tab!=='trends')activeChart=null;
 if(!state.user){authPage();return}
 if(!state.groupId){setupPage();return}
 const old=$('[data-modal]');
 const scroll=old?.dataset.modal===state.modal?old.scrollTop:0;
 const pages={overview:overviewPage,quick:quickPage,matches:matchesPage,trends:trendsPage,decks:decksPage,players:playersPage,rules:rulesPage,tournaments:tournamentPage,profile:profilePage,groups:groupHubPage};
 shell((pages[state.tab]||overviewPage)());
 if(state.modal==='deck-matchups')filterMatchups();
 const modal=$('[data-modal]');
 if(modal)modal.scrollTop=scroll;
}
function closeDialogs(){
 state.modalStack.length=0;
 state.modal=null;state.draft={};
}
function openModal(kind,draft={}){
 if(state.modal){
   state.modalStack.push({modal:state.modal,draft:state.draft,playerCard:state.playerCard,
     scroll:$('[data-modal]')?.scrollTop||0});
 }else state.modalStack.length=0;
 state.modal=kind;state.draft=draft;render();
 $('[data-modal]')?.focus({preventScroll:true});
}
function backModal(saved=false){
 const previous=state.modalStack.pop();
 if(!previous){closeDialogs();render();return;}
 state.modal=previous.modal;state.draft=previous.draft;state.playerCard=previous.playerCard;
 if(saved)state.draft.settingsOpen=false;
 render();
 const modal=$('[data-modal]');
 if(modal){modal.scrollTop=previous.scroll;modal.focus({preventScroll:true});}
}
function pickDeck(uid,selectedId=''){return resolvePlayerDeckSelection(uid,selectedId,state.decks)}
function newMatch(){
 if(state.players.length<2){toast('請先加入群組或使用個人戰團的訪客模式。',true);return}
 const pa=state.players.find(p=>p.id===state.user.uid)?.id||state.players[0].id;
 const pb=isPersonal()?GUEST_PLAYER_ID:state.players.find(p=>p.id!==pa)?.id||'';
 openModal('match',{playerA:pa,playerB:pb,deckA:pickDeck(pa),deckB:pickDeck(pb),
   guestDeck:guestDefault(),firstPlayer:pa,winner:pa,note:'',playedAt:localDateTimeValue()});
 loadPlayerDecksSoon(pa);loadPlayerDecksSoon(pb);
}
async function newDeck(d={}){
  if(d.ownerUid&&d.ownerUid!==state.user?.uid){toast('只能編輯自己的牌組。',true);return;}
  let source='';
  if(d.id&&guardedImage(d.imageData)){
    try{source=await adapter.getDeckSource(state.user.uid,d.id);}catch(error){console.warn('讀取牌組原始圖片失敗，改用現有顯示圖片',error);}
    // Old decks had no full-frame source. Use their last saved crop instead.
    if(!validCropSource(source))source=await prepareImageSource(d.imageData,145000);
  }
  openModal('deck',{id:d.id||'',ownerUid:state.user.uid,name:d.name||'',color:d.color||'PURPLE',imageData:d.imageData||'',imageSourceData:source});
}
async function loadGroup(gid){
  if(historyStartTimer){clearTimeout(historyStartTimer);historyStartTimer=null;}
  tournamentRequestUnsub();tournamentRequestUnsub=()=>{};unsub();unsub=()=>{};state.groupId='';state.group=await adapter.getGroup(gid);
  state.groupDetails[gid]=state.group.name;groupInfoRequested.add(gid);
  closeDialogs();state.trend=defaultTrend();state.durationFilter='';state.playerFilter='';state.matchFrom='';state.matchTo='';
  state.groupId=gid;state.tab='overview';state.quickDraft={};state.players=[];state.decks=[];state.matches=[];state.quickMatches=[];state.tournaments=[];state.tournamentRequests=[];state.myTournamentRequest=false;state.tournamentId='';state.quickSessionId='';state.quickCreate=true;state.quickResultOpen=false;state.quickPending=null;
  safeStoreSet(`ua-arena-last-${state.user.uid}`,gid);
  unsub=adapter.subscribe(gid,snapshot=>{
   if(snapshot.coreReady&&!state.historyStarted&&!historyStartTimer){
     historyStartTimer=setTimeout(()=>{
       historyStartTimer=null;
       if(state.user&&state.groupId===gid&&!state.historyStarted){
         state.historyStarted=true;restartPersonalHistory();
       }
     },180);
   }
   state.players=isPersonal()?[...snapshot.members.filter(p=>p.id!==GUEST_PLAYER_ID),guestPlayer()]:snapshot.members;
   state.decks=snapshot.decks;state.matches=snapshot.matches;
   state.quickMatches=snapshot.quickMatches||[];state.tournaments=snapshot.tournaments||[];
   // Don't erase active form input when unrelated documents change.
   const quickArrived=state.tab==='quick'&&!state.quickCreate&&state.quickSessionId
    &&state.quickMatches.some(q=>q.id===state.quickSessionId);
   if((!state.busy||quickArrived)&&!state.modal&&!state.quickResultOpen)scheduleRender();
 },error=>toast(readableError(error),true));
  render();
}
function restartPersonalTournaments(){
 personalTournamentUnsub();personalTournamentUnsub=()=>{};
 state.personalTournaments={};state.tournamentHistoryReady=false;
 if(!state.user)return;
 if(!state.groupIds.length){state.tournamentHistoryReady=true;return;}
 personalTournamentUnsub=adapter.subscribePersonalTournaments(state.groupIds,state.user.uid,records=>{
   state.personalTournaments=records;
   state.tournamentHistoryReady=state.groupIds.every(id=>Object.prototype.hasOwnProperty.call(records,id));
   if(['profile','matches'].includes(state.tab)||state.modal==='tournament-detail')scheduleRender();
 },err=>{console.warn('錦標賽戰績同步失敗',err);toast(readableError(err),true)});
}
function maybeQueueProgressRewards(progress){
 if(!state.user||!state.historyReady)return;
 const key=`ua-arena-reward-seen-${state.user.uid}`;
 let seen;
 try{seen=JSON.parse(safeStoreGet(key)||'{}')||{};}catch{seen={};}
 const lastLevel=Math.max(1,Number(seen.level)||1),lastBest=Math.max(0,Number(seen.bestStreak)||0);
 if(progress.bestStreak>lastBest){
   const earned=STREAK_FRAME_TIERS.filter(t=>t.threshold>lastBest&&t.threshold<=progress.bestStreak);
   if(earned.length){
     const queued=state.rewardQueue.find(x=>x.kind==='frame');
     if(queued){queued.tier=earned.at(-1);queued.bestStreak=progress.bestStreak;}
     else state.rewardQueue.push({kind:'frame',tier:earned.at(-1),bestStreak:progress.bestStreak});
   }
 }
 if(progress.level>lastLevel){
   const queued=state.rewardQueue.find(x=>x.kind==='level');
   if(queued)queued.level=Math.max(queued.level,progress.level);
   else state.rewardQueue.push({kind:'level',level:progress.level,previous:lastLevel});
 }
}
function rewardModal(){
 const reward=state.rewardQueue[0];
 if(!reward||state.modal||(state.tab==='quick'&&state.quickResultOpen))return '';
 const frame=reward.kind==='frame';
 const tier=reward.tier;
 return `<div class="modal-backdrop reward-backdrop"><div class="modal reward-dialog" role="dialog" aria-modal="true" aria-label="${frame?'外框獎勵已解鎖':'玩家升級'}">
   <div class="reward-sparkles" aria-hidden="true">✦　✧　✦</div>
   <h2>${frame?'🎉 獲得新連勝外框！':'🎊 玩家等級提升！'}</h2>
   ${frame?`<div class="reward-visual">${playerAvatar(state.user?.uid,'avatar-tier-preview',tier.id)}</div>
     <h3>${e(tier.label)}</h3><p>已達成 ${tier.threshold} 場連勝，外框永久加入你的庫存。即使之後輸掉也不會消失。</p>
     <p class="hint">到「我的個人資料 → 頭像下方的設定外框」即可自由更換。</p>`:
     `<div class="reward-level-value">Lv. ${reward.level}</div>
      <p>由 Lv. ${reward.previous} 升至 Lv. ${reward.level}！勝利可獲得 100 XP，敗場也有 40 XP。</p>
      ${levelFrameFor(reward.level)?`<img class="reward-level-milestone" src="./assets/level-frame-${levelFrameFor(reward.level)}.svg?v=2.8" alt="${levelFrameFor(reward.level)} 等徽章">`:''}
      <p class="hint">等級與已達成的百等徽章會顯示在玩家名片的名字旁。</p>`}
   <button type="button" class="btn btn-primary btn-full" data-action="${frame?'reward-visit-frames':'reward-dismiss'}">${frame?'前往設定外框':'太好了！'}</button>
   ${frame?'<button type="button" class="btn btn-ghost btn-full" data-action="reward-dismiss">稍後再設定</button>':''}
 </div></div>`;
}
function dismissReward(goToFrames=false){
 const reward=state.rewardQueue.shift();if(!reward||!state.user)return;
 const key=`ua-arena-reward-seen-${state.user.uid}`;
 let seen={};try{seen=JSON.parse(safeStoreGet(key)||'{}')||{};}catch{}
 if(reward.kind==='level')seen.level=Math.max(Number(seen.level)||1,reward.level);
 if(reward.kind==='frame')seen.bestStreak=Math.max(Number(seen.bestStreak)||0,reward.bestStreak);
 safeStoreSet(key,JSON.stringify(seen));
 if(goToFrames){state.tab='profile';state.modal=null;}
 render();
}
async function maybeSyncProgression(){
 if(!state.user||!state.historyReady||state.progressSyncing)return;
 const fromHistory=ownProgress();
 const bestStreak=ownedBestStreak();
 const frameChoice=state.profile.frameChoice===undefined?
   (streakTier(bestStreak)||'none'):state.profile.frameChoice;
 const safeFrame=validFrameChoice(frameChoice,bestStreak)?frameChoice:'none';
 const progress={...fromHistory,bestStreak,frameChoice:safeFrame};
 const changed=Number(state.profile.level)!==progress.level
   ||Number(state.profile.totalXp)!==progress.totalXp
   ||Number(state.profile.bestStreak)!==progress.bestStreak
   ||state.profile.frameChoice!==progress.frameChoice;
 if(!changed){const count=state.rewardQueue.length;maybeQueueProgressRewards(progress);if(state.rewardQueue.length>count)render();return;}
 state.progressSyncing=true;
 try{
   const result=await adapter.saveProgression(state.user.uid,state.groupIds,progress);
   const saved=result.progress||progress;
   state.profile={...state.profile,level:saved.level,totalXp:saved.totalXp,
     bestStreak:saved.bestStreak,frameChoice:saved.frameChoice};
   state.players=state.players.map(p=>p.id===state.user.uid?
     {...p,level:saved.level,frameChoice:saved.frameChoice}:p);
   maybeQueueProgressRewards(saved);
   if(result.failures?.length)console.warn('部分戰團等級外框同步失敗',result.failures);
   render();
 }catch(error){console.warn('無法更新進度，可能尚未發布新版 Firestore 規則',error);}
 finally{state.progressSyncing=false;}
}
function restartPersonalHistory(){
  historyUnsub();historyUnsub=()=>{};
  state.personalHistory={};state.historyReady=false;
  if(!state.user)return;
  if(!state.groupIds.length){state.historyReady=true;return;}
  historyUnsub=adapter.subscribePersonalHistory(state.groupIds,state.user.uid,records=>{
    state.personalHistory=records;
    state.historyReady=state.groupIds.every(id=>Object.prototype.hasOwnProperty.call(records,id));
    if(state.historyReady)void maybeSyncProgression();
    if((['profile','decks'].includes(state.tab)&&!state.modal)||['deck-detail','deck-matchups','turn-stats'].includes(state.modal))scheduleRender();
    if(state.historyReady&&['deck-detail','deck-matchups'].includes(state.modal))void resolveOpponentNames(state.draft);
  },err=>{console.warn('個人戰績同步失敗',err);toast(readableError(err),true)});
}
const groupInfoRequested=new Set();
async function loadOtherGroupNames(){
 if(!state.user)return;
 const uid=state.user.uid;
 const missing=state.groupIds.filter(gid=>!groupInfoRequested.has(gid)&&
   (gid!==state.groupId||!state.group?.name));
 for(const gid of missing)groupInfoRequested.add(gid);
 if(!missing.length)return;
 const results=await Promise.allSettled(missing.map(gid=>adapter.getGroup(gid)));
 if(state.user?.uid!==uid)return;
 results.forEach((r,i)=>{
   if(r.status==='fulfilled')state.groupDetails[missing[i]]=r.value.name;
   else groupInfoRequested.delete(missing[i]);
 });
 if(state.tab==='groups'||state.tab==='profile')scheduleRender();
}
let myCardTask=null,myCardTaskUid='';
async function ensureMyCardLoaded(){
 if(!state.user||state.myCard!==undefined)return;
 const uid=state.user.uid;
 if(myCardTask&&myCardTaskUid===uid)return myCardTask;
 myCardTaskUid=uid;
 const task=(async()=>{
   try{
     const card=await adapter.getPlayerCard(uid);
     if(state.user?.uid===uid){state.myCard=card;if(state.tab==='profile')scheduleRender();}
   }catch(err){console.warn('名片讀取尚未啟用',err);if(state.user?.uid===uid)state.myCard=null;}
 })();
 myCardTask=task;
 try{await task}finally{if(myCardTask===task)myCardTask=null}
}
function ensurePersonalTournaments(){
 if(!state.user||state.tournamentHistoryRequested)return;
 state.tournamentHistoryRequested=true;
 restartPersonalTournaments();
}
async function afterAuth(user){
 state.user=user;state.groupId='';closeDialogs();
 if(!user){
   unsub();historyUnsub();historyUnsub=()=>{};
   personalTournamentUnsub();personalTournamentUnsub=()=>{};
   tournamentRequestUnsub();tournamentRequestUnsub=()=>{};
   state.personalHistory={};state.historyReady=false;state.historyStarted=false;
   if(historyStartTimer){clearTimeout(historyStartTimer);historyStartTimer=null;}
   state.rewardQueue=[];state.progressSyncing=false;
   state.personalTournaments={};state.tournamentHistoryReady=false;state.tournamentHistoryRequested=false;
   state.groupIds=[];state.groupDetails={};state.myCard=null;groupInfoRequested.clear();
   render();return;
 }
 try{
   state.groupIds=await adapter.getMyGroups(user.uid);
   state.profile=await adapter.getProfile(user.uid);
   state.myCard=undefined;
   state.groupDetails=Object.fromEntries(state.groupIds.map(gid=>[gid,gid]));
   state.personalTournaments={};state.tournamentHistoryReady=false;state.tournamentHistoryRequested=false;
   state.historyStarted=false;
   if(state.inviteId){render();return}
   const preferred=safeStoreGet(`ua-arena-last-${user.uid}`);
   const selected=state.groupIds.includes(preferred)?preferred:state.groupIds[0];
   if(selected)await loadGroup(selected);
   else {state.historyReady=true;render();}
 }catch(error){console.error(error);toast(readableError(error),true);render();}
}
// A saved crop and its editable full-frame source are separate values.
// Editing never opens the file picker or changes the saved source.
async function applyAvatarCrop(source){
  const data=await chooseAvatarCrop(source);
  if(!data)return;
  await runBusy(async()=>{
    const result=await adapter.saveAvatar(state.user.uid,data,state.groupIds,source);
    state.profile={...state.profile,avatarData:data,avatarSourceData:source};
    state.players=state.players.map(p=>p.id===state.user.uid?{...p,avatarData:data}:p);
    render();
    toast(result.failures?.length?'頭像已更新，但部分戰團同步失敗。':'頭像裁切已更新。');
  });
}
async function applyProfileCoverCrop(source){
  const data=await chooseWideCrop(source,'profile');
  if(!data)return;
  await runBusy(async()=>{
    await adapter.saveProfileCover(state.user.uid,data,source);
    state.profile={...state.profile,profileCoverData:data,profileCoverSourceData:source};
    render();toast('個人資料背景已更新。');
  });
}
async function applyDeckCrop(source){
  const data=await chooseWideCrop(source,'deck');
  if(!data)return;
  state.draft.imageData=data;
  state.draft.imageSourceData=source;
  render();toast('已更新裁切範圍，儲存牌組後生效。');
}
function syncCardCoverEditor(){
  const has=!!guardedCover(state.draft.cardCoverData);
  const preview=document.getElementById('card-cover-preview');
  if(preview)preview.innerHTML=has?`<img src="${guardedCover(state.draft.cardCoverData)}" alt="名片背景預覽">`:'<span class="profile-cover-placeholder">尚未設定名片背景</span>';
  const control=document.querySelector('[data-image-settings="card-cover"]');
  if(control)control.outerHTML=imageSettings('card-cover',has,'cardCover','名片背景圖片');
}
async function applyCardCoverCrop(source){
  const data=await chooseWideCrop(source,'card');
  if(!data)return;
  state.draft.cardCoverData=data;
  state.draft.cardCoverSourceData=source;
  syncCardCoverEditor();
  toast('已更新名片背景裁切範圍，記得儲存公開名片。');
}
async function handleAction(action,el){
  switch(action){
  case 'start-demo':state.preview=true;await afterAuth({uid:'demo-user',displayName:'Samuel',email:'demo@ua-arena.local'});break;
  case 'toggle-auth':state.authMode=state.authMode==='login'?'register':'login';render();break;
  case 'google-login':await runBusy(async()=>await adapter.signInGoogle());break;
  case 'logout':if(adapter.mode==='demo'){state.user=null;state.preview=false;render()}else await runBusy(async()=>adapter.signOut());break;
  case 'switch-group':tournamentRequestUnsub();tournamentRequestUnsub=()=>{};unsub();state.groupId='';state.inviteId='';render();break;
  case 'select-group-card':state.modal=null;if(el.dataset.id===state.groupId){state.tab='overview';render();}else await runBusy(async()=>loadGroup(el.dataset.id));break;
  case 'my-group-matches':await runBusy(async()=>{
    if(el.dataset.id!==state.groupId)await loadGroup(el.dataset.id);
    state.tab='matches';state.playerFilter=state.user.uid;render();
  });break;
  case 'trend-range':{
    const days=Number(el.dataset.days),now=Date.now();
    state.trend.from=days?taipeiDate(now-(days-1)*86400000):'';
    state.trend.to=days?taipeiDate(now):'';state.trend.dayPage=0;render();break;
  }
  case 'trend-days':{
    state.trend.dayPage+=Number(el.dataset.step);
    $('#daily-results').innerHTML=dailyResults(state.trend);
    const next=$(`.daily-pages button[data-step="${el.dataset.step}"]:enabled`)||$('.daily-pages button:enabled');
    next?.focus({preventScroll:true});break;
  }
  case 'trend-mode':state.trend.cumulative=el.dataset.mode==='cumulative';render();break;
  case 'trend-player':chooseTrendPlayer(el.dataset.id);break;
  case 'trend-step':if(activeChart)stepChart($('#trend-plot'),Number(el.dataset.step));break;
  case 'trend-zoom':if(activeChart)adjustChartZoom($('#trend-plot'),el.dataset.zoom);break;
  case 'more-menu':openModal('more');break;
  case 'reward-dismiss':dismissReward();break;
  case 'reward-visit-frames':dismissReward(true);break;
  case 'choose-streak-frame':{
    const frame=el.dataset.frame,best=ownedBestStreak();
    if(!validFrameChoice(frame,best))throw new Error('尚未達到這款外框的連勝條件。');
    const progress=ownProgress(),old=state.profile.frameChoice;
    await runBusy(async()=>{
      try{
        const result=await adapter.saveProgression(state.user.uid,state.groupIds,{
          level:progress.level,totalXp:progress.totalXp,bestStreak:best,frameChoice:frame,changingFrame:true
        });
        const saved=result.progress||{level:progress.level,totalXp:progress.totalXp,bestStreak:best,frameChoice:frame};
        state.profile={...state.profile,...saved};
        state.players=state.players.map(p=>p.id===state.user.uid?{...p,frameChoice:saved.frameChoice,level:saved.level}:p);
        render();toast(result.failures?.length?'已更換外框，但部分戰團尚未同步。':'已成功更換頭像連勝外框。');
      }catch(err){state.profile.frameChoice=old;throw err;}
    });break;
  }
  case 'open-frame-settings':openModal('frame-settings');break;
  case 'level-guide':openModal('level-guide');break;
  case 'streak-guide':openModal('streak-guide');break;
  case 'open-card-settings':
    await ensureMyCardLoaded();
    openModal('card-settings',{cardCoverData:state.myCard?.coverData||'',cardCoverSourceData:validCropSource(state.profile?.cardCoverSourceData)||state.myCard?.coverData||''});break;
  case 'open-account-info':openModal('account-info');break;
  case 'tournament-detail':openModal('tournament-detail',{id:el.dataset.id,groupId:el.dataset.group||state.groupId});break;
  case 'new-tournament':openModal('tournament-create');break;
  case 'select-tournament':{
    tournamentRequestUnsub();tournamentRequestUnsub=()=>{};
    state.tournamentId=el.dataset.id;state.tournamentRequests=[];state.myTournamentRequest=false;
    const selected=state.tournaments.find(t=>t.id===state.tournamentId);
    if(selected?.createdBy===state.user.uid){
      tournamentRequestUnsub=adapter.subscribeTournamentRequests(state.groupId,state.tournamentId,reqs=>{state.tournamentRequests=reqs;render();},err=>toast(readableError(err),true));
    }else if(selected)state.myTournamentRequest=await adapter.hasTournamentRequest(state.groupId,state.tournamentId,state.user.uid);
    render();break;
  }
  case 'delete-tournament':{
    const t=state.tournaments.find(x=>x.id===el.dataset.id);
    if(!t||t.createdBy!==state.user?.uid)throw new Error('只有賽事房主可以刪除錦標賽。');
    if(!confirm('確定永久刪除「'+t.title+'」？本場所有賽制結果、正式對戰戰績、報名申請與公開觀賽頁面都會一起刪除，且無法復原。'))break;
    await runBusy(async()=>{
      await adapter.deleteTournament(state.groupId,t.id,state.user.uid);
      tournamentRequestUnsub();tournamentRequestUnsub=()=>{};
      state.tournamentId='';state.modal=null;render();
      toast('錦標賽與全部關聯戰績已永久刪除。');
    });break;
  }
  case 'tournament-back':tournamentRequestUnsub();tournamentRequestUnsub=()=>{};state.tournamentId='';render();break;
  case 'copy-spectator':await navigator.clipboard.writeText(spectatorUrl(el.dataset.id));toast('公開觀賽連結已複製');break;
  case 'request-entrant':await runBusy(async()=>{await adapter.requestTournamentJoin(state.groupId,state.tournamentId,state.user.uid,playerName(state.user.uid));state.myTournamentRequest=true;render();toast('報名申請已送出，請等待房主核准。')});break;
  case 'approve-entrant':await runBusy(async()=>{await adapter.approveTournamentRequest(state.groupId,state.tournamentId,el.dataset.id,state.user.uid);toast('已核准報名。')});break;
  case 'tournament-start':if(confirm('確定使用目前賽制與名單產生對戰順序？開始後無法新增或移除參賽者。'))await runBusy(async()=>{await adapter.changeTournament(state.groupId,state.tournamentId,state.user.uid,'start');toast('已產生對戰順序，賽事正式開始！')});break;
  case 'remove-entrant':if(confirm('移除這位參賽者？'))await runBusy(async()=>{await adapter.changeTournament(state.groupId,state.tournamentId,state.user.uid,'remove',el.dataset.id);toast('已移除參賽者')});break;
  case 'tournament-match':{
    const round=Number(el.dataset.round),match=Number(el.dataset.match);
    openModal('tournament-match',{round,match});
    const t=state.tournaments.find(x=>x.id===state.tournamentId);
    const pair=deserializeTournamentRounds(t?.rounds)[round]?.[match];
    loadPlayerDecksSoon(pair?.a);loadPlayerDecksSoon(pair?.b);break;
  }
  case 'watch-home':location.assign(location.pathname);break;
  case 'select-existing-group':{const gid=$('#group-select')?.value;if(gid)await runBusy(async()=>await loadGroup(gid));else toast('請先選擇群組。',true);break}
  case 'toggle-image-settings':{
     const tools=el.closest('.image-settings'),menu=tools?.querySelector('.image-settings-menu');
     if(menu){menu.hidden=!menu.hidden;el.setAttribute('aria-expanded',String(!menu.hidden));}
     break;
   }
   case 'edit-avatar-image':{
     const source=validCropSource(state.profile?.avatarSourceData)||validCropSource(state.profile?.avatarData);
     if(!source)throw new Error('請先上傳頭像。');
     await applyAvatarCrop(source);break;
   }
   case 'edit-profile-cover-image':{
     const source=validCropSource(state.profile?.profileCoverSourceData)||validCropSource(state.profile?.profileCoverData);
     if(!source)throw new Error('請先上傳背景圖片。');
     await applyProfileCoverCrop(source);break;
   }
   case 'edit-deck-image':{
     const source=validCropSource(state.draft.imageSourceData)||validCropSource(state.draft.imageData);
     if(!source)throw new Error('請先上傳牌組圖片。');
     await applyDeckCrop(source);break;
   }
   case 'remove-deck-image':
     state.draft.imageData='';state.draft.imageSourceData='';
     render();toast('已從編輯畫面移除圖片，可重新上傳；儲存牌組後生效。');break;
   case 'edit-card-cover-image':{
     const source=validCropSource(state.draft.cardCoverSourceData)||validCropSource(state.draft.cardCoverData);
     if(!source)throw new Error('請先上傳名片背景。');
     await applyCardCoverCrop(source);break;
   }
   case 'remove-card-cover':
     state.draft.cardCoverData='';state.draft.cardCoverSourceData='';
     syncCardCoverEditor();toast('名片背景已移除，儲存公開名片後生效。');break;
   case 'remove-profile-cover':if(guardedCover(state.profile?.profileCoverData)&&confirm('確定移除個人資料背景？移除後才能上傳其他圖片。')){
     await runBusy(async()=>{
       await adapter.saveProfileCover(state.user.uid,'','');
       state.profile={...state.profile,profileCoverData:'',profileCoverSourceData:''};
       render();toast('個人資料背景已移除。');
     });
   }break;
   case 'remove-avatar':if(guardedAvatar(state.profile?.avatarData)&&confirm('確定移除頭像？移除後才能上傳其他照片。')){
     await runBusy(async()=>{
       const result=await adapter.saveAvatar(state.user.uid,'',state.groupIds,'');
       state.profile={...state.profile,avatarData:'',avatarSourceData:''};
       state.players=state.players.map(p=>p.id===state.user.uid?{...p,avatarData:''}:p);
       render();toast(result.failures?.length?'頭像已清除，但部分戰團同步失敗。':'頭像已移除。');
     });
   }break;
   case 'new-match':newMatch();break;
   case 'match-detail':{
     const m=state.matches.find(x=>x.id===el.dataset.id);
     openModal('match-detail',{id:el.dataset.id,settingsOpen:false});
     if(m){loadPlayerDecksSoon(m.playerA);loadPlayerDecksSoon(m.playerB);}
     break;
   }
   case 'match-settings':state.draft.settingsOpen=!state.draft.settingsOpen;render();break;
   case 'match-edit':{
     const m=state.matches.find(x=>x.id===el.dataset.id);
     if(!m||m.status!=='active')throw new Error('此戰績無法直接編輯。');
     if(m.tournamentId&&(m.recordedBy!==state.user.uid||!state.tournaments.some(t=>t.id===m.tournamentId&&t.createdBy===state.user.uid)))
       throw new Error('只有賽事房主可編輯此戰績。');
     if(!m.quickMatchId&&m.recordedBy!==state.user?.uid&&!isOwner())throw new Error('只有登錄者或對戰團房主可編輯一般戰績。');
     const type=m.quickMatchId?'match-edit-timed':m.tournamentId?'match-edit-tournament':'match-edit';
     const ms=matchDurationMs(m);
     openModal(type,{id:m.id,isEdit:true,original:m,playerA:m.playerA,playerB:m.playerB,
       deckA:m.deckA,deckB:m.deckB,guestDeck:m.guestDeck?{...m.guestDeck}:guestDefault(),
       durationMinutes:ms===null?'':Math.floor(ms/60000),durationSeconds:ms===null?'':Math.floor(ms/1000)%60,
       firstPlayer:m.firstPlayer||'',winner:m.winner,note:m.note||'',playedAt:localDateTimeValue(matchTimeMs(m))});
     loadPlayerDecksSoon(m.playerA);loadPlayerDecksSoon(m.playerB);
     break;
   }case 'clear-match-filters':state.playerFilter='';state.matchFrom='';state.matchTo='';state.durationFilter='';render();break;
  case 'open-quick':state.tab='quick';state.modal=null;state.quickCreate=true;state.quickSessionId='';state.quickPending=null;state.quickResultOpen=false;ensureQuickDraft();render();loadPlayerDecksSoon(state.quickDraft.playerA);loadPlayerDecksSoon(state.quickDraft.playerB);break;
  case 'quick-new':state.quickCreate=true;state.quickSessionId='';state.quickPending=null;state.quickResultOpen=false;ensureQuickDraft(true);render();loadPlayerDecksSoon(state.quickDraft.playerA);loadPlayerDecksSoon(state.quickDraft.playerB);break;
  case 'deck-combo-toggle':{
    const combo=el.closest('.deck-combo'),list=combo?.querySelector('.deck-combo-options');
    const input=combo?.querySelector('.deck-combo-input');
    if(list&&!list.hidden){closeDeckCombos();break;}
    closeDeckCombos(combo);filterDeckCombo(combo,'');input?.focus();break;
   }
   case 'quick-history-settings':{
    const container=el.closest('.quick-history-settings'),menu=container?.querySelector('.quick-history-menu');
    if(menu){const opening=menu.hidden;document.querySelectorAll('.quick-history-menu').forEach(x=>x.hidden=true);menu.hidden=!opening;el.setAttribute('aria-expanded',String(opening));}
    break;
   }
   case 'quick-history-more':state.quickHistoryLimit+=5;refreshQuickHistoryResults();break;
   case 'quick-history-clear':state.quickHistorySearch='';state.quickHistoryFrom='';state.quickHistoryTo='';state.quickHistoryLimit=5;render();break;
   case 'quick-select':state.tab='quick';state.quickSessionId=el.dataset.id;state.quickCreate=false;state.quickPending=null;state.quickResultOpen=false;render();break;
   case 'quick-remove':{
    const session=state.quickMatches.find(x=>x.id===el.dataset.id);
    if(!session||!canRemoveQuick(session))throw new Error('只有玩家、建立者或房主可以移除場次。');
    if(!confirm('確定從快速對戰清單刪除此場？未結束的計時會先取消；已保存的正式戰績仍會保留，可在戰績詳情撤銷。'))break;
    await runBusy(async()=>{
      if(['ready','running'].includes(session.status))await adapter.changeQuickMatch(state.groupId,session.id,state.user.uid,'cancel');
      await adapter.hideQuickMatch(state.groupId,session.id,state.user.uid);
      if(state.quickSessionId===session.id){state.quickSessionId='';state.quickCreate=true;state.quickPending=null;}
      render();toast('已從速配清單移除。');
    });break;
   }
  case 'quick-result-open':state.quickResultOpen=true;render();document.querySelector('.quick-result-dialog select[name="winner"]')?.focus();break;
  case 'quick-cancel':if(confirm('放棄這場計時對戰？不會產生勝負紀錄，計時資料將保留為已取消。'))await runBusy(async()=>{await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'cancel');toast('已取消計時對戰。')});break;
  case 'quick-setup-back':state.quickPending=null;state.quickResultOpen=false;state.quickCreate=true;render();break;
  case 'quick-result-close':state.quickResultOpen=false;render();break;
  case 'duel-draw':{
    const session=state.quickMatches.find(q=>q.id===state.quickSessionId);
    if(!session)throw new Error('找不到計時對戰。');
    const bytes=new Uint32Array(1);crypto.getRandomValues(bytes);
    const chooser=bytes[0]%2?session.playerA:session.playerB;
    await runBusy(async()=>{
      await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'draw',chooser);
      toast('🎲 由 '+playerName(chooser)+' 決定先後攻！');
    });break;
  }
  case 'duel-choose':await runBusy(async()=>{
    await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'choose',el.dataset.first);
    toast('已記錄先後攻，請先攻者啟動計時。');
  });break;
  case 'quick-turn-start':await runBusy(async()=>{await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'start',el.dataset.player);toast('回合已開始計時。')});break;
  case 'quick-turn-end':await runBusy(async()=>{await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'end');toast('已自動切換到另一位玩家的回合。')});break;
  case 'quick-pause':await runBusy(async()=>{await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'pause');state.quickResultOpen=false;toast('計時已暫停，不會累計倒數及回合時間。')});break;
  case 'quick-resume':await runBusy(async()=>{await adapter.changeQuickMatch(state.groupId,state.quickSessionId,state.user.uid,'resume');toast('已恢復計時。')});break;
  case 'player-decks':openModal('player-decks',{id:el.dataset.id});break;
  case 'deck-detail':
    openModal('deck-detail',{id:el.dataset.id,settingsOpen:false,labels:new Map()});
    void resolveOpponentNames(state.draft);break;
  case 'deck-matchups':
    openModal('deck-matchups',{id:state.draft.id,labels:state.draft.labels,sort:'games',search:''});break;
  case 'deck-settings':state.draft.settingsOpen=!state.draft.settingsOpen;render();break;
  case 'deck-edit-from-detail':{const d=deck(el.dataset.id);if(d&&d.ownerUid===state.user.uid)await newDeck(d);break;}
  case 'turn-stats':openModal('turn-stats');break;
  case 'new-deck':await newDeck();break;
  case 'edit-deck':{const d=deck(el.dataset.id);if(d)await newDeck(d);break;}
  case 'archive-deck':if(confirm('封存這副牌組？歷史對戰會保留，但不能用於新對戰。'))await runBusy(async()=>{await adapter.archiveDeck(state.groupId,el.dataset.id);state.modal=null;render();toast('牌組已封存。')});break;
  case 'void-match':if(confirm('確定撤銷這筆紀錄？它會保留稽核痕跡，但不計入統計。'))await runBusy(async()=>{await adapter.voidMatch(state.groupId,el.dataset.id);state.modal=null;render();toast('已撤銷對戰紀錄。')});break;
  case 'player-detail':{
    state.playerCard=undefined;openModal('player',{id:el.dataset.id});
    try{
      if(el.dataset.id===state.user?.uid)await ensureMyCardLoaded();
      const fetchCard=el.dataset.id===state.user?.uid?Promise.resolve(state.myCard):adapter.getPlayerCard(el.dataset.id);
      const results=await Promise.allSettled([fetchCard,requestPlayerDecks(el.dataset.id)]);
      if(state.modal!=='player'||state.draft.id!==el.dataset.id)break;
      if(results[0].status==='fulfilled')state.playerCard=results[0].value;
      else throw results[0].reason;
      render();
    }catch(err){console.error(err);toast(readableError(err),true)}
    break;
  }
  case 'share-invite':if(isPersonal()){toast('個人戰團不需邀請對方。請直接選擇「訪客玩家」登錄戰績。');break;}openModal('invite');break;
  case 'copy-invite':await navigator.clipboard.writeText(inviteUrl());toast('邀請連結已複製！');break;
  case 'close-dialogs':closeDialogs();render();break;
  case 'modal-back':case 'close-modal':case 'backdrop':backModal();break;
  case 'pick-deck-color':state.draft.color=el.dataset.color;render();break;
  case 'pick-winner':state.draft.winner=el.dataset.winner==='A'?state.draft.playerA:state.draft.playerB;render();break;
  }
}
app.addEventListener('click',event=>{
  const choice=event.target.closest('[data-deck-choice]');
  if(choice){
    const combo=choice.closest('.deck-combo'),side=choice.dataset.side,id=choice.dataset.deckChoice;
    const draft=inMatchForm()?state.draft:state.quickDraft;
    const original=inMatchForm()&&draft.original?.['deck'+side]===id&&draft.original['player'+side]===draft['player'+side];
    const selected=state.decks.find(d=>d.id===id&&d.ownerUid===draft['player'+side]&&(d.active!==false||original))
      ||(original?{name:'原牌組 · '+shortId(id)}:null);
    const hidden=combo?.querySelector('input[type="hidden"]'),search=combo?.querySelector('.deck-combo-input');
    if(selected&&hidden&&search){
      hidden.value=id;search.value=`${selected.name} · ${colorOf(selected.color).name}`;
      delete draft['query'+side];
      for(const option of combo.querySelectorAll('[data-deck-choice]')){
        const current=option.dataset.deckChoice===id;
        option.classList.toggle('selected',current);option.setAttribute('aria-selected',String(current));
      }
      draft['deck'+side]=id;closeDeckCombos();
      if(state.tab==='quick'&&state.quickCreate&&!state.modal)render();
    }
    return;
  }
  if(!event.target.closest('.deck-combo'))closeDeckCombos();
  const tab=event.target.closest('[data-tab]');if(tab){state.tab=tab.dataset.tab;closeDialogs();if(state.tab==='quick'){state.quickCreate=true;state.quickSessionId='';state.quickPending=null;state.quickResultOpen=false;ensureQuickDraft();}
   if(state.tab==='profile'){
     if(!state.historyStarted){
       if(historyStartTimer){clearTimeout(historyStartTimer);historyStartTimer=null;}
       state.historyStarted=true;restartPersonalHistory();
     }
     ensurePersonalTournaments();void ensureMyCardLoaded();void loadOtherGroupNames();
   }
   if(state.tab==='groups')void loadOtherGroupNames();
   if(state.tab==='decks'&&typeof adapter.migrateLegacyDecksOnDemand==='function')
     void adapter.migrateLegacyDecksOnDemand(state.user.uid,state.groupIds);
   if(state.tab==='quick'&&state.quickCreate){loadPlayerDecksSoon(state.quickDraft.playerA);loadPlayerDecksSoon(state.quickDraft.playerB);}
   render();window.scrollTo({top:0,behavior:'instant'});return}
  const colorFilter=event.target.closest('[data-color-filter]');if(colorFilter){state.filter=colorFilter.dataset.colorFilter;render();return}
  const act=event.target.closest('[data-action]');if(!act)return;
  if(act.dataset.action==='backdrop'&&event.target!==act)return;
  if(event.target.closest('.modal')&&act.dataset.action==='backdrop')return;
  handleAction(act.dataset.action,act).catch(err=>toast(readableError(err),true));
});
function trendPosition(plot,clientX){
 const {left,width}=plot.getBoundingClientRect();
 return Math.max(0,Math.min(1,(clientX-left)/width));
}
function inspectTrend(plot,position){
 const {times,view}=activeChart;
 if(view.first>view.last)return;
 const nearest=nearestTrendIndex(times,view.from+position*(view.to-view.from));
 selectChartIndex(plot,Math.max(view.first,Math.min(view.last,nearest)));
}
function trendGesture(plot){
 const {pointers,view}=activeChart;
 const [a,b]=pointers.values();
 if(!a)return null;
 const distance=b?Math.max(1,Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)):0;
 const center=b?(a.clientX+b.clientX)/2:a.clientX;
 return {view,distance,position:trendPosition(plot,center)};
}
app.addEventListener('pointerdown',event=>{
 const plot=event.target.closest('#trend-plot'),chart=activeChart;
 if(!plot||!chart||event.button!==0||chart.pointers.size>=2)return;
 plot.setPointerCapture(event.pointerId);
 chart.pointers.set(event.pointerId,event);
 chart.gesture=trendGesture(plot);
 if(chart.pointers.size===1)inspectTrend(plot,chart.gesture.position);
});
app.addEventListener('pointermove',event=>{
 const plot=event.target.closest('#trend-plot'),chart=activeChart;
 if(!plot||!chart)return;
 if(!chart.pointers.has(event.pointerId)){
   if(!chart.pointers.size&&event.pointerType==='mouse')inspectTrend(plot,trendPosition(plot,event.clientX));
   return;
 }
 chart.pointers.set(event.pointerId,event);
 const start=chart.gesture,now=trendGesture(plot);
 if(chart.times.length<2||(!start.distance&&start.view.zoom===1)){
   inspectTrend(plot,now.position);return;
 }
 const factor=start.distance?now.distance/start.distance:1;
 const view=trendViewport(chart.times,start.view,start.view.zoom*factor,start.position,now.position);
 const index=nearestTrendIndex(chart.times,view.from+(view.to-view.from)*now.position);
 updateChartView(plot,view,index);
});
function endChartGesture(event){
 const chart=activeChart;
 if(!chart?.pointers.delete(event.pointerId))return;
 chart.gesture=trendGesture($('#trend-plot'));
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])app.addEventListener(name,endChartGesture);
app.addEventListener('wheel',event=>{
 const plot=event.target.closest('#trend-plot');
 // Ordinary page scroll stays available until the plot has focus.
 if(!plot||!activeChart||activeChart.times.length<2||!event.deltaY||
    (document.activeElement!==plot&&!event.ctrlKey))return;
 const {zoom}=activeChart.view;
 if(!event.ctrlKey&&((zoom===1&&event.deltaY>0)||(zoom===MAX_TREND_ZOOM&&event.deltaY<0)))return;
 event.preventDefault();
 const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?300:1);
 const scale=2**(-Math.max(-120,Math.min(120,delta))/120);
 zoomChart(plot,zoom*scale,trendPosition(plot,event.clientX));
},{passive:false});

app.addEventListener('focusin',event=>{
  const input=event.target.closest('.deck-combo-input');if(!input)return;
  const combo=input.closest('.deck-combo');closeDeckCombos(combo);filterDeckCombo(combo,'');
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||document.querySelector('.avatar-crop-overlay'))return;
  if(state.modal)backModal();
  else if(state.quickResultOpen&&!state.quickPending){state.quickResultOpen=false;render();}
});
app.addEventListener('keydown',event=>{
  if(event.target.id==='trend-plot'&&activeChart){
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    const {key,target}=event;
    if(key==='ArrowLeft'||key==='ArrowRight')stepChart(target,key==='ArrowLeft'?-1:1);
    else if(key==='Home'||key==='End')selectChartIndex(target,key==='Home'?0:activeChart.times.length-1);
    else if(['+','=','-','0'].includes(key))adjustChartZoom(target,key==='0'?'reset':key==='-'?'out':'in');
    else return;
    event.preventDefault();
    return;
  }
  if(!event.target.matches('.deck-combo-input'))return;
  if(event.key==='Escape'){event.preventDefault();closeDeckCombos();event.target.blur();}
  if(event.key==='ArrowDown'||event.key==='Enter'){
    const combo=event.target.closest('.deck-combo');
    const first=combo?.querySelector('.deck-combo-option:not([hidden])');
    if(first){event.preventDefault();filterDeckCombo(combo,event.target.value);first.focus();}
  }
});
app.addEventListener('change',async event=>{
  const target=event.target;
  if(target.closest('[data-form="tournament-result"]')&&['deckA','deckB'].includes(target.name)){
    const chosen=state.decks.find(d=>d.id===target.value);
    const frame=target.closest('.tournament-deck-choice')?.querySelector('.deck-art-tournament');
    if(frame){
      const image=guardedImage(chosen?.imageData);
      frame.innerHTML=image?`<img src="${image}" alt="${e(chosen.name)} 牌組封面" loading="lazy">`
        :'<span class="deck-art-missing" aria-label="尚無牌組圖片">▧<small>尚無圖片</small></span>';
    }
    return;
  }
  if(['quick-history-from','quick-history-to'].includes(target.id)){
    state[target.id==='quick-history-from'?'quickHistoryFrom':'quickHistoryTo']=target.value;
    state.quickHistoryLimit=5;refreshQuickHistoryResults();return;
  }
  if(target.id==='daily-min-games'){
    state.trend.minGames=Number(target.value);state.trend.dayPage=0;
    $('#daily-results').innerHTML=dailyResults(state.trend);return;
  }
  if(target.dataset.trend){
    const key=target.dataset.trend,t=state.trend;
    if(key==='playerId'){chooseTrendPlayer(target.value);return;}
    if(key==='from'||key==='to')t.dayPage=0;
    if(key==='metric'&&target.value==='total'){t.playerId='';t.deckId='';}
    t[key]=target.value;render();return;
  }
  if(target.id==='matchup-sort'){state.draft.sort=target.value;render();return;}
  if(target.id==='deck-sort'){state.deckSort=target.value;render();return;}
  if(['match-filter','match-from','match-to','match-duration'].includes(target.id)){
    if(target.id==='match-duration')state.durationFilter=target.value;
    if(target.id==='match-filter')state.playerFilter=target.value;
    if(target.id==='match-from')state.matchFrom=target.value;
    if(target.id==='match-to')state.matchTo=target.value;
    render();return;
  }
  if(target.name==='avatar'&&target.files?.[0]){
    const file=target.files[0];target.value='';
    if(guardedAvatar(state.profile?.avatarData)){toast('已有頭像，請先從設定移除舊圖片。',true);return;}
    try{
      const source=await prepareImageSource(file,145000);
      await applyAvatarCrop(source);
    }catch(err){console.error(err);toast(readableError(err),true)}
    return;
  }
  if(target.name==='profileCover'&&target.files?.[0]){
    const file=target.files[0];target.value='';
    if(guardedCover(state.profile?.profileCoverData)){toast('已有背景圖片，請先從設定移除舊圖片。',true);return;}
    try{
      const source=await prepareImageSource(file,145000);
      await applyProfileCoverCrop(source);
    }catch(err){console.error(err);toast(readableError(err),true)}
    return;
  }
  if(target.name==='cardCover'&&target.files?.[0]){
    const file=target.files[0];target.value='';
    if(guardedCover(state.draft.cardCoverData)){toast('已有名片背景，請先移除後才能重新上傳。',true);return;}
    try{
      const source=await prepareImageSource(file,145000);
      await applyCardCoverCrop(source);
    }catch(err){console.error(err);toast(readableError(err),true)}
    return;
  }
  if(target.name==='cover'&&target.files?.[0]){
    const file=target.files[0];target.value='';
    if(guardedImage(state.draft.imageData)){toast('已有牌組圖片，請先移除後才能重新上傳。',true);return;}
    try{
      const source=await prepareImageSource(file,145000);
      await applyDeckCrop(source);
    }catch(err){console.error(err);toast(readableError(err),true)}
    return;
  }
  if(state.modal==='deck'&&target.name==='ownerUid'){state.draft.ownerUid=target.value;return;}
  if(state.tab==='quick' && state.quickCreate && target.closest('[data-form="quick-setup"]')){
    const d=state.quickDraft;
    if(target.name==='playerA'){d.playerA=target.value;if(d.playerB===d.playerA)d.playerB=state.players.find(p=>p.id!==d.playerA)?.id||'';d.deckA=pickDeck(d.playerA);d.deckB=pickDeck(d.playerB);loadPlayerDecksSoon(d.playerA);loadPlayerDecksSoon(d.playerB);}
    else if(target.name==='playerB'){d.playerB=target.value;d.deckB=pickDeck(d.playerB);loadPlayerDecksSoon(d.playerB);}
    else if(target.name==='deckA'||target.name==='deckB')d[target.name]=target.value;
    else if(target.name==='guestDeckColor'){d.guestDeck||=guestDefault();d.guestDeck.color=target.value;}
    else if(target.name==='timerDisabled')d.timerEnabled=!target.checked;
    render();return;
  }
  if(['match','match-edit'].includes(state.modal)&&target.name==='firstPlayer'){state.draft.firstPlayer=target.value;return;}
  if(!inMatchForm())return;
  const d=state.draft;
  if(target.name==='playerA'){
    d.playerA=target.value;delete d.queryA;
    if(d.playerB===d.playerA){
      d.playerB=state.players.find(p=>p.id!==d.playerA)?.id||'';
      delete d.queryB;d.deckB=pickDeck(d.playerB);
    }
    d.deckA=pickDeck(d.playerA);d.winner=d.playerA;if(d.firstPlayer&&![d.playerA,d.playerB].includes(d.firstPlayer))d.firstPlayer=d.playerA;render();loadPlayerDecksSoon(d.playerA);loadPlayerDecksSoon(d.playerB);
  }else if(target.name==='playerB'){
    d.playerB=target.value;delete d.queryB;d.deckB=pickDeck(d.playerB);if(![d.playerA,d.playerB].includes(d.winner))d.winner=d.playerA;if(d.firstPlayer&&![d.playerA,d.playerB].includes(d.firstPlayer))d.firstPlayer=d.playerA;render();loadPlayerDecksSoon(d.playerB);
  }else if(target.name==='deckA'){d.deckA=target.value}
  else if(target.name==='deckB'){d.deckB=target.value}
  else if(target.name==='guestDeckColor'){d.guestDeck||=guestDefault();d.guestDeck.color=target.value}
});
app.addEventListener('input',event=>{
  if(event.target.id==='matchup-search'){state.draft.search=event.target.value;filterMatchups();return;}
  if(event.target.id==='quick-history-search'){state.quickHistorySearch=event.target.value;state.quickHistoryLimit=5;refreshQuickHistoryResults();return;}
  if(event.target.matches('.deck-combo-input')){
    const combo=event.target.closest('.deck-combo'),side=event.target.dataset.deckSide;
    const hidden=combo?.querySelector('input[type="hidden"]');if(hidden)hidden.value='';
    const draft=inMatchForm()?state.draft:state.quickDraft;
    if(inMatchForm())draft['query'+side]=event.target.value;
    draft['deck'+side]='';filterDeckCombo(combo,event.target.value);
    const submit=combo?.closest('form')?.querySelector('button[type="submit"]');
    if(submit&&state.tab==='quick'&&state.quickCreate&&!state.modal)submit.disabled=true;
    return;
  }
  const {name,value}=event.target;
  if(inMatchForm()&&['note','playedAt','durationMinutes','durationSeconds'].includes(name))state.draft[name]=value;
  if(state.modal==='deck'&&name==='name')state.draft.name=value;
  if(name==='guestDeckName'){
    const d=inMatchForm()?state.draft:state.quickDraft;
    d.guestDeck||=guestDefault();d.guestDeck.name=value;
  }
});
function battleChoices(d,fields){
 const {playerA,playerB,winner}=d;
 return {playerA,playerB,winner,
   deckA:playerA===GUEST_PLAYER_ID?GUEST_DECK_ID:fields.deckA||'',
   deckB:playerB===GUEST_PLAYER_ID?GUEST_DECK_ID:fields.deckB||'',
   ...(isGuestMatch(d)?{guestDeck:{name:(fields.guestDeckName||'').trim(),color:fields.guestDeckColor||'OTHER'}}:{})};
}
app.addEventListener('submit',event=>{
  const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();
  const fields=Object.fromEntries(new FormData(form));
  runBusy(async()=>{
    switch(form.dataset.form){
    case 'save-profile':{
      const result=await adapter.saveProfile(state.user.uid,fields.nickname,fields.bio||'',state.groupIds);
      state.profile={...state.profile,nickname:fields.nickname.trim(),bio:(fields.bio||'').trim()};
      state.players=state.players.map(p=>p.id===state.user.uid?{...p,nickname:fields.nickname.trim()}:p);
      render();toast(result.failures?.length?'個人資料已更新，但部分群組暱稱同步失敗。':'個人資料已更新');break;
    }
    case 'save-card':{
      const all=ownStats();
      if(fields.showOverallStats&&!state.historyReady)throw new Error('各戰團戰績還在載入，請稍後再儲存名片。');
      const favorite=state.decks.find(d=>d.id===fields.favoriteDeckId&&d.ownerUid===state.user.uid&&d.active!==false);
      const favoriteStats=personalDeckStats().find(d=>d.id===favorite?.id)||{games:0,wins:0,losses:0,rate:0};
      const visibleTotal=fields.showOverallStats?{games:all.games,wins:all.wins,losses:all.losses,rate:all.rate}:{games:0,wins:0,losses:0,rate:0};
      const card={nickname:userLabel().slice(0,24),bio:state.profile?.bio||'',coverData:guardedCover(state.draft.cardCoverData??state.myCard?.coverData),coverSourceData:validCropSource(state.draft.cardCoverSourceData)||'',showBio:!!fields.showBio,
        showGroupStats:!!fields.showGroupStats,showOverallStats:!!fields.showOverallStats,
        showFavoriteDeck:!!fields.showFavoriteDeck,
        favoriteDeck:favorite&&fields.showFavoriteDeck?{name:favorite.name,color:favorite.color}:{name:'',color:'OTHER'},
        favoriteDeckStats:fields.showFavoriteDeck?{games:favoriteStats.games,wins:favoriteStats.wins,losses:favoriteStats.losses,rate:favoriteStats.rate}:{games:0,wins:0,losses:0,rate:0},
        totalStats:visibleTotal};
      await adapter.savePlayerCard(state.user.uid,card);
      state.myCard={...card};state.profile={...state.profile,cardCoverSourceData:card.coverSourceData};state.modal=null;render();toast('公開玩家名片已儲存。');break;
    }
    case 'create-tournament':{
      const id=await adapter.createTournament(state.groupId,state.user.uid,fields.title,fields.description||'',userLabel(),fields.eventAt,fields.format);
      state.modal=null;state.tab='tournaments';state.tournamentId=id;render();toast('錦標賽建立成功！');break;
    }
    case 'tournament-result-simple':{
      const t=state.tournaments.find(x=>x.id===state.tournamentId);
      const round=Number(fields.round),match=Number(fields.match);
      const pair=deserializeTournamentRounds(t?.rounds)[round]?.[match];
      if(!t||t.createdBy!==state.user.uid||!pair?.a||!pair?.b||pair.winner||![pair.a,pair.b].includes(fields.winner))
        throw new Error('這場賽程無法登錄。');
      await adapter.changeTournament(state.groupId,t.id,state.user.uid,'result',{round,match,winner:fields.winner});
      state.modal=null;render();toast('已記錄勝負；此場僅計入錦標賽，不影響正式玩家戰績。');break;
    }
    case 'tournament-result':{
      const t=state.tournaments.find(x=>x.id===state.tournamentId);
      const round=Number(fields.round),match=Number(fields.match);
      const side=deserializeTournamentRounds(t?.rounds)[round]?.[match];
      if(!t||t.createdBy!==state.user.uid||!side?.a||!side?.b||side.winner)throw new Error('這場賽程無法登錄。');
      const data={playerA:side.a,playerB:side.b,deckA:fields.deckA,deckB:fields.deckB,winner:fields.winner,firstPlayer:fields.firstPlayer,
        round,match,playedAt:fields.playedAt,durationMs:manualDuration(fields),note:fields.note||''};
      assertMatch(data,state.players,state.decks);
      parsePlayedAt(data.playedAt);
      await adapter.saveTournamentMatch(state.groupId,t.id,state.user.uid,data);
      state.modal=null;render();toast('本場勝負、牌組與時間已登錄，勝者自動晉級。');
      break;
    }
    case 'tournament-add-guest':{
      if(!fields.nickname?.trim())throw new Error('請填寫訪客名稱。');
      await adapter.changeTournament(state.groupId,state.tournamentId,state.user.uid,'addGuest',fields.nickname.trim());
      toast('訪客已加入參賽名單');break;
    }
    case 'tournament-add':{
      if(!fields.uid)throw new Error('請選擇參賽者。');
      await adapter.changeTournament(state.groupId,state.tournamentId,state.user.uid,'add',fields.uid);
      toast('已加入參賽名單');break;
    }
    case 'auth':
      if(state.authMode==='register')await adapter.signUp(fields.email.trim(),fields.password,fields.nickname.trim());
      else await adapter.signIn(fields.email.trim(),fields.password);
      break;
    case 'create-group':{const gid=await adapter.createGroup(state.user.uid,fields.nickname,fields.name);state.groupIds=[...new Set([...state.groupIds,gid])];state.inviteId='';restartPersonalHistory();if(state.tournamentHistoryRequested)restartPersonalTournaments();await loadGroup(gid);toast('對戰團建立成功！');break;}
    case 'join-group':{let gid=(fields.code||'').trim();if(gid.includes('://')){try{gid=new URL(gid).searchParams.get('join')||gid}catch{}}await adapter.joinGroup(state.user.uid,fields.nickname,gid);state.groupIds=[...new Set([...state.groupIds,gid])];state.inviteId='';restartPersonalHistory();if(state.tournamentHistoryRequested)restartPersonalTournaments();history.replaceState({},'',location.pathname);await loadGroup(gid);toast('成功加入群組！');break;}
    case 'quick-setup':{
      const d=state.quickDraft;
      const match={playerA:d.playerA,playerB:d.playerB,deckA:d.playerA===GUEST_PLAYER_ID?GUEST_DECK_ID:(fields.deckA||pickDeck(d.playerA,d.deckA)),deckB:d.playerB===GUEST_PLAYER_ID?GUEST_DECK_ID:(fields.deckB||pickDeck(d.playerB,d.deckB)),
        ...(isGuestMatch(d)?{guestDeck:{name:(fields.guestDeckName||d.guestDeck?.name||'').trim(),color:fields.guestDeckColor||d.guestDeck?.color||'OTHER'}}:{})};
      assertMatch({...match,winner:d.playerA},state.players,state.decks,{allowGuest:isPersonal()});
      if(d.timerEnabled){
        const id=await adapter.createQuickMatch(state.groupId,state.user.uid,match);
        state.quickSessionId=id;state.quickCreate=false;state.quickPending=null;state.quickResultOpen=false;
        render();toast('計時場次已建立，請先按「開始決鬥」。');
      } else {state.quickCreate=false;state.quickPending=match;state.quickResultOpen=true;render();}
      break;
    }
    case 'quick-result':{
      const winner=fields.winner,note=fields.note||'';
      if(state.quickPending){
        assertMatch({...state.quickPending,winner},state.players,state.decks,{allowGuest:isPersonal()});
        parsePlayedAt(fields.playedAt);
        await adapter.addMatch(state.groupId,state.user.uid,{...state.quickPending,winner,firstPlayer:fields.firstPlayer,note,playedAt:fields.playedAt,durationMs:manualDuration(fields)});
      } else {
        const selected=state.quickMatches.find(x=>x.id===state.quickSessionId);
        if(!selected)throw new Error('找不到計時中的對戰，請重整頁面。');
        if(![selected.playerA,selected.playerB].includes(winner))throw new Error('無效的勝者。');
        await adapter.finishQuickMatch(state.groupId,state.quickSessionId,state.user.uid,winner,note);
      }
      state.quickPending=null;state.quickResultOpen=false;state.quickCreate=true;state.quickSessionId='';
      state.tab='matches';render();toast('對戰結果已儲存！');
      break;
    }
    case 'edit-tournament-match':
    case 'edit-timed-match':
    case 'edit-match':
    case 'new-match':{
      const d=state.draft,kind=form.dataset.form;
      const m=kind==='new-match'?null:state.matches.find(x=>x.id===d.id);
      if(kind!=='new-match'&&m?.status!=='active')throw new Error('找不到可編輯的戰績。');
      const payload=battleChoices(d,fields);
      assertMatch(payload,state.players,state.decks,{allowGuest:isPersonal(),original:m});
      if(kind==='edit-timed-match'){
        await adapter.updateTimedMatch(state.groupId,m.id,{...payload,note:fields.note||''});
      }else{
        payload.durationMs=manualDuration(fields);
        if(kind==='edit-tournament-match'){
          await adapter.updateTournamentDecks(state.groupId,m.id,payload);
        }else{
          parsePlayedAt(fields.playedAt);
          Object.assign(payload,{playedAt:fields.playedAt,firstPlayer:fields.firstPlayer||'',note:fields.note||''});
          if(kind==='new-match'){
            await adapter.addMatch(state.groupId,state.user.uid,payload);
            closeDialogs();state.tab='matches';render();toast('成功登錄一場對戰！');break;
          }
          await adapter.updateMatch(state.groupId,m.id,payload);
        }
      }
      if(state.draft===d)backModal(true);
      toast('戰績已更新。');break;
    }
    case 'save-deck':{
      const data={...state.draft,name:fields.name.trim(),ownerUid:state.user.uid};
      if(!data.name||data.name.length>42)throw new Error('請填寫 1–42 字元的牌組名稱。');
      if(!COLORS.some(c=>c.id===data.color))throw new Error('請選擇有效的牌組顏色。');
      if(data.ownerUid!==state.user.uid)throw new Error('只能在自己的帳號下管理牌組。');
      if(data.id)await adapter.updateDeck(state.groupId,data.id,data);else await adapter.addDeck(state.groupId,state.user.uid,data);
      if(state.modalStack.length)backModal(true);
      else {closeDialogs();state.tab='decks';render();}
      toast('牌組已儲存！');break;
    }
    case 'ask-rule':{
      const question=(fields.question||'').trim();if(question.length<6)throw new Error('請輸入完整問題。');
      state.rulesEdition=fields.edition;state.rulesQuestion=question;state.rulesReply='正在查詢…';render();
      const response=await adapter.askRule(question,fields.edition);
      state.rulesReply=response;render();toast('Gemini 已回覆。');break;
    }
    }
  });
});
async function init(){
  const watchId=params.get('watch');
  if(watchId){
    if(!/^[a-zA-Z0-9_-]{12,80}$/.test(watchId)){state.publicWatchError='觀賽連結格式不正確。';publicWatchPage();return;}
    try{
      adapter=configured?(await import('./firebase-adapter.js?v=2.11.0')).firebaseAdapter:demoAdapter;
      adapter.subscribePublicTournament(watchId,t=>{state.publicTournament=t;state.publicWatchError=t?'':'找不到賽事或公開資料尚未建立。';publicWatchPage();},err=>{state.publicWatchError=readableError(err);publicWatchPage();});
      publicWatchPage();return;
    }catch(err){state.publicWatchError=readableError(err);publicWatchPage();return;}
  }
  if(!configured){adapter=demoAdapter;state.user=null;authPage();return}
  try{const mod=await import('./firebase-adapter.js?v=2.11.0');adapter=mod.firebaseAdapter;adapter.onAuth(afterAuth);}
  catch(error){console.error(error);app.innerHTML=`<div class="intro-box"><h2>Firebase 初始化失敗</h2><p>${e(readableError(error))}</p><p>請檢查 firebase-config.js 的專案設定，並確認已啟用 Authentication 與 Firestore。</p></div>`;}
}
init();
