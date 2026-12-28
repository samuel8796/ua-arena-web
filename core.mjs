/** Pure, testable stat & input functions. Firestore data is handled separately. */
export const GUEST_PLAYER_ID = '__ua_guest__';
export const GUEST_DECK_ID = '__ua_guest_deck__';
export const personalGroupId = uid => `personal_${uid}`;
export const personalGroupName = nickname => `${String(nickname||'玩家').trim().slice(0,24)||'玩家'}的戰團`;
export const isGuestMatch = m => m.playerA===GUEST_PLAYER_ID || m.playerB===GUEST_PLAYER_ID;
export const guestPlayer = () => ({id:GUEST_PLAYER_ID,uid:GUEST_PLAYER_ID,nickname:'訪客玩家',role:'guest',virtual:true});
export const guestDeckLabel = (match,side) => match[side==='A'?'playerA':'playerB']===GUEST_PLAYER_ID ? `${match.guestDeck?.name||'訪客牌組'}（${colorOf(match.guestDeck?.color||'OTHER').name}）` : '';
export const COLORS = [
  {id:'RED',name:'紅色',hex:'#f46b72'},
  {id:'BLUE',name:'藍色',hex:'#5a9dfa'},
  {id:'GREEN',name:'綠色',hex:'#63d5a8'},
  {id:'YELLOW',name:'黃色',hex:'#f4c75a'},
  {id:'PURPLE',name:'紫色',hex:'#ad8bf6'},
  {id:'MULTI',name:'混色',hex:'#d2b2f9'},
  {id:'OTHER',name:'其他',hex:'#a5adbc'}
];
export const colorOf = id => COLORS.find(c=>c.id===id) || COLORS.at(-1);
export const safeText = (x='') => String(x ?? '').replace(/[&<>"']/g, s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
export const shortId = (id='') => id.length>11 ? `${id.slice(0,5)}…${id.slice(-4)}` : id;
export const asDate = value => value?.toDate?.() || (value ? new Date(value) : null);
export const formatDate = value => {
  const date = asDate(value);
  if(!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
};
// The Quick Match form may render before account-owned deck listeners finish.
// Preserve a valid choice; otherwise adopt the first ACTIVE deck owned by the player.
export function resolvePlayerDeckSelection(playerId,selectedId,decks=[]) {
  const eligible=decks.filter(d=>d.ownerUid===playerId && d.active!==false);
  return eligible.some(d=>d.id===selectedId) ? selectedId : (eligible[0]?.id||'');
}
export function assertMatch({playerA,playerB,deckA,deckB,winner,guestDeck}, players=[],decks=[], {allowGuest=false,original=null}={}) {
  if(!playerA || !playerB || playerA===playerB) throw new Error('請選擇兩位不同的玩家。');
  if(!players.some(p=>p.id===playerA)||!players.some(p=>p.id===playerB)) throw new Error('玩家不存在。');
  const hasGuest=playerA===GUEST_PLAYER_ID || playerB===GUEST_PLAYER_ID;
  if(hasGuest && !allowGuest)throw new Error('只有個人戰團可以登錄訪客玩家。');
  if(hasGuest){
    const guestSide=playerA===GUEST_PLAYER_ID?'A':'B';
    if((guestSide==='A'?deckA:deckB)!==GUEST_DECK_ID)throw new Error('訪客牌組只能在本場臨時填寫。');
    if(!guestDeck || typeof guestDeck.name!=='string'||!guestDeck.name.trim()||guestDeck.name.trim().length>42
       || !COLORS.some(c=>c.id===guestDeck.color))throw new Error('請填寫訪客使用牌組的名稱與顏色。');
  }else if(guestDeck)throw new Error('非訪客對戰不可包含訪客牌組。');
  for(const [id,deckId,side] of [[playerA,deckA,'A'],[playerB,deckB,'B']]){
    if(id===GUEST_PLAYER_ID)continue;
    // An existing assignment may have since been archived. It cannot be reassigned.
    if(deckId && original?.playerA===playerA && original.playerB===playerB && original['deck'+side]===deckId)continue;
    const found=decks.find(d=>d.id===deckId);
    if(!found||found.ownerUid!==id||found.active===false)throw new Error('牌組必須屬於所選玩家且仍在使用中。');
  }
  if(![playerA,playerB].includes(winner)) throw new Error('請選擇本場勝者。');
  return true;
}

export const matchDateValue = m => m?.playedAt || m?.createdAt;
export const matchTimeMs = m => {
  const v=matchDateValue(m);
  return Number(v?.seconds)*1000 || v?.toDate?.()?.getTime?.() || (v instanceof Date?v.getTime():new Date(v||0).getTime()) || 0;
};
export function parsePlayedAt(raw,now=Date.now()) {
  const text=String(raw||'').trim();
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text))throw new Error('請填寫有效的對戰日期與時間。');
  const d=new Date(text),m=d.getTime();
  if(!Number.isFinite(m)||d.getFullYear()<2000||m>now+300000 || d.getFullYear()!==Number(text.slice(0,4)) || d.getMonth()+1!==Number(text.slice(5,7)) || d.getDate()!==Number(text.slice(8,10)) || d.getHours()!==Number(text.slice(11,13)) || d.getMinutes()!==Number(text.slice(14,16)))throw new Error('對戰時間不可早於 2000 年、晚於現在，或使用無效日期。');
  return d;
}
export function matchDurationMs(m) {
  const value=m.timing?.enabled ? m.timing.elapsedMs : m.durationMs;
  return Number.isSafeInteger(value)&&value>=0?value:null;
}
export function manualDuration({durationMinutes='',durationSeconds=''}={}) {
  if(durationMinutes===''&&durationSeconds==='')return null;
  const min=Number(durationMinutes),sec=Number(durationSeconds);
  const ms=(min*60+sec)*1000;
  if(!Number.isInteger(min)||min<0||!Number.isInteger(sec)||sec<0||sec>59||ms<1000||ms>86400000)
    throw new Error('請填寫 1 秒到 24 小時的對戰時長，秒數須為 0 到 59。');
  return ms;
}
export function durationMatches(m,filter='') {
  if(!filter)return true;
  const ms=matchDurationMs(m);
  if(filter==='unknown')return ms===null;
  if(ms===null)return false;
  const minutes=ms/60000;
  switch(filter){
    case 'known':return true;
    case 'short':return minutes<10;
    case 'medium':return minutes>=10&&minutes<20;
    case 'long':return minutes>=20&&minutes<30;
    case 'overtime':return minutes>=30;
    default:return false;
  }
}
// Align date filters and chart boundaries with the Taipei timestamps on the history page.
export const dayStartMs=date=>Date.parse(date+'T00:00:00+08:00');
export function filterMatches(matches=[], {playerId='',from='',to='',duration=''}={}) {
  const start=from?dayStartMs(from):-Infinity;
  const end=to?dayStartMs(to)+86400000-1:Infinity;
  return matches.filter(m=>(!playerId||m.playerA===playerId||m.playerB===playerId)
    && durationMatches(m,duration)
    && matchTimeMs(m)>=start && matchTimeMs(m)<=end)
    .sort((a,b)=>matchTimeMs(b)-matchTimeMs(a));
}
/** A retroactively entered match must not change the live win streak.
 * Such matches still contribute to total matches, deck rates and history. */
export function isHistoricalBackfill(playedAtMs,nowMs=Date.now(),latestRecordedPlayMs=0){
 return Number.isFinite(playedAtMs)&&playedAtMs>0
   && (playedAtMs<nowMs-30*60*1000 || (latestRecordedPlayMs>0&&playedAtMs<latestRecordedPlayMs));
}
/** All valid matches count toward streaks in actual play-time order, regardless
 * of when they were recorded. An older loss cannot reset a newer run of wins.
 * Past "isBackfill" flags are intentionally ignored for backward compatibility. */
export function playerWinStreak(playerId,matches=[]) {
  if(!playerId)return {current:0,best:0,games:0};
  const eligible=matches
    .filter(m=>m.status==='active'
      && (m.playerA===playerId || m.playerB===playerId)
      && (m.winner===m.playerA || m.winner===m.playerB))
    .slice()
    .sort((a,b)=>matchTimeMs(a)-matchTimeMs(b)
      || matchTimeMs({playedAt:a.createdAt})-matchTimeMs({playedAt:b.createdAt})
      || String(a.id||'').localeCompare(String(b.id||'')));
  let current=0,best=0;
  for(const m of eligible) {
    current=m.winner===playerId?current+1:0;
    best=Math.max(best,current);
  }
  return {current,best,games:eligible.length};
}
export const streakTier=streak=>{
  if(streak>=20)return 'prismatic';
  if(streak>=10)return 'gold';
  if(streak>=5)return 'silver';
  if(streak>=2)return 'bronze';
  return null;
};
export function filteredMatchStats(matches=[],playerId='') {
  const active=matches.filter(m=>m.status==='active');
  const wins=playerId?active.filter(m=>m.winner===playerId).length:0;
  return {games:active.length,wins,losses:playerId?active.length-wins:0,
    rate:playerId&&active.length?Math.round(wins*100/active.length):0,
    uniquePlayers:new Set(active.flatMap(m=>[m.playerA,m.playerB])).size,
    voided:matches.length-active.length};
}
export function aggregateDeckWinRates(uid,groupMatches={},decks=[]) {
  const byId=new Map(decks.filter(d=>d.ownerUid===uid).map(d=>[d.id,d])),byDeck=new Map();
  for(const matches of Object.values(groupMatches||{}))for(const m of matches||[]){
    if(m.status!=='active')continue;
    const id=m.playerA===uid?m.deckA:m.playerB===uid?m.deckB:null;
    if(!id)continue;
    const d=byId.get(id);
    if(!byDeck.has(id))byDeck.set(id,{id,name:d?.name||'已封存牌組',color:d?.color||'OTHER',games:0,wins:0,losses:0,rate:0});
    const item=byDeck.get(id);item.games++;
    if(m.winner===uid)item.wins++;else item.losses++;
    item.rate=Math.round(item.wins*100/item.games);
  }
  return [...byDeck.values()].sort((a,b)=>b.games-a.games || b.wins-a.wins || a.name.localeCompare(b.name));
}
/**
 * Public player-card deck leaderboard: only decks with completed matches.
 * Compare exact win ratios rather than displayed rounded percentages, then
 * prefer larger samples and stable naming for ties.
 */
export function topDecksByWinRate(deckStats=[],limit=5) {
  return (Array.isArray(deckStats)?deckStats:[])
    .filter(d=>Number.isFinite(d?.games)&&d.games>0&&Number.isFinite(d?.wins)&&d.wins>=0&&d.wins<=d.games)
    .slice()
    .sort((a,b)=>(b.wins/b.games)-(a.wins/a.games)
      || b.games-a.games
      || b.wins-a.wins
      || String(a.name||'').localeCompare(String(b.name||''),'zh-Hant')
      || String(a.id||'').localeCompare(String(b.id||'')))
    .slice(0,Math.max(0,Math.floor(limit)));
}

/** Every personal deck sort offers both directions.
 * Unplayed decks stay last in win-rate sorting: no games is not 0%. */
export function sortDeckLibrary(decks=[],stats=[],sort='rate'){
 const byId=new Map(stats.map(x=>[x.id,x]));
 const reverse=sort.endsWith('-asc')||sort==='name-desc';
 const field=sort.replace(/-asc$|-desc$/,'');
 const nameSort=(a,b)=>String(a.name).localeCompare(String(b.name),'zh-Hant')||String(a.id).localeCompare(String(b.id));
 return decks.slice().sort((a,b)=>{
   const x=byId.get(a.id)||{games:0,wins:0},y=byId.get(b.id)||{games:0,wins:0};
   const gx=x.games||0,gy=y.games||0,wx=x.wins||0,wy=y.wins||0;
   if(field==='name')return reverse?-nameSort(a,b):nameSort(a,b);
   if(field==='games')return (reverse?gx-gy:gy-gx)||nameSort(a,b);
   const played=(gy>0)-(gx>0);
   if(played)return played;
   const rate=gx&&gy?(reverse?wx/gx-wy/gy:wy/gy-wx/gx):0;
   return rate||(reverse?gx-gy:gy-gx)||nameSort(a,b);
 });
}

/** Known first/second turn results. Historical battles without this field
 * remain in all-time win rate but are not included in role-specific rates. */
export function sideRecordStats(uid,matches=[]) {
 const known={first:{games:0,wins:0,losses:0,rate:0},second:{games:0,wins:0,losses:0,rate:0}};
 let unknown=0;
 for(const m of matches){
  if(m.status!=='active'||![m.playerA,m.playerB].includes(uid))continue;
  if(![m.playerA,m.playerB].includes(m.firstPlayer)){unknown++;continue;}
  const position=m.firstPlayer===uid?'first':'second',t=known[position];
  t.games++;if(m.winner===uid)t.wins++;else t.losses++;
 }
 for(const t of [known.first,known.second])t.rate=t.games?Math.round(100*t.wins/t.games):0;
 return {...known,unknown,known:known.first.games+known.second.games};
}
/** Deck statistics across any provided group histories, including win rates
 * by play order and the most frequently defeated/defeating opponent deck. */
export function deckDetailStats(uid,deckId,matches=[],players=[],decks=[]) {
 const games=matches.filter(m=>m.status==='active'&&(
   (m.playerA===uid&&m.deckA===deckId)||(m.playerB===uid&&m.deckB===deckId)));
 const wins=games.filter(m=>m.winner===uid).length;
 const opponents=new Map();
 for(const m of games){
  const oppId=m.playerA===uid?m.playerB:m.playerA;
  const oppDeck=m.playerA===uid?m.deckB:m.deckA;
  const guest=oppId===GUEST_PLAYER_ID?m.guestDeck:null;
  const key=JSON.stringify([oppId,oppDeck,guest?.name?.trim(),guest?.color]);
  if(!opponents.has(key))opponents.set(key,{key,playerId:oppId,deckId:oppDeck,guest,groupId:m.groupId,games:0,wins:0,losses:0});
  const item=opponents.get(key);item.games++;
  if(m.winner===uid)item.wins++;else item.losses++;
 }
 const combos=[...opponents.values()];
 const best=(key)=>combos.filter(x=>x[key]>0).sort((a,b)=>b[key]-a[key]||b.games-a.games||a.playerId.localeCompare(b.playerId))[0]||null;
 const names=new Map(players.map(p=>[p.id,p.nickname]));
 const libraries=new Map(decks.map(d=>[d.id,d]));
 const label=item=>{
   if(!item)return null;
   const d=item.guest||libraries.get(item.deckId);
   const visitor=item.playerId===GUEST_PLAYER_ID;
   return {...item,rate:Math.round(item.wins*100/item.games),
     playerName:visitor?'訪客玩家':names.get(item.playerId)||'其他戰團玩家',
     deckName:d?.name||(visitor?'訪客牌組':'未載入牌組'),color:d?.color};
 };
 return {games:games.length,wins,losses:games.length-wins,rate:games.length?Math.round(wins*100/games.length):0,
   sides:sideRecordStats(uid,games),mostDefeated:label(best('wins')),mostLostTo:label(best('losses')),
   matchups:combos.map(label).sort((a,b)=>b.games-a.games||b.wins-a.wins||a.deckName.localeCompare(b.deckName,'zh-Hant'))};
}
export function computeStats(players=[],decks=[],matches=[]) {
  const active=matches.filter(m=>m.status==='active');
  const decksById=Object.fromEntries(decks.map(d=>[d.id,d]));
  // One pass over matches instead of scanning all matches once per player.
  // This keeps the scoreboard roughly linear when groups grow.
  const gamesByPlayer=new Map();
  for(const m of active){
    if(m.playerA){
      if(!gamesByPlayer.has(m.playerA))gamesByPlayer.set(m.playerA,[]);
      gamesByPlayer.get(m.playerA).push(m);
    }
    if(m.playerB&&m.playerB!==m.playerA){
      if(!gamesByPlayer.has(m.playerB))gamesByPlayer.set(m.playerB,[]);
      gamesByPlayer.get(m.playerB).push(m);
    }
  }
  const perPlayer=players.map(p=>{
    const games=gamesByPlayer.get(p.id)||[];
    const wins=games.filter(m=>m.winner===p.id).length;
    const deckSummary={};
    for(const m of games){
      const id=m.playerA===p.id?m.deckA:m.deckB;
      const d=decksById[id]||(id===GUEST_DECK_ID&&p.id===GUEST_PLAYER_ID&&m.guestDeck?{name:m.guestDeck.name,color:m.guestDeck.color}:null); if(!d)continue;
      const statId=id===GUEST_DECK_ID?`${id}:${d.name}:${d.color}`:id;
      if(!deckSummary[statId])deckSummary[statId]={id:statId,name:d.name,color:d.color,games:0,wins:0,losses:0};
      deckSummary[statId].games++;
      if(m.winner===p.id)deckSummary[statId].wins++; else deckSummary[statId].losses++;
    }
    const ds=Object.values(deckSummary).map(d=>({...d,rate:d.games?Math.round(d.wins*100/d.games):0}));
    const by=(field)=>[...ds].sort((a,b)=>b[field]-a[field] || b.games-a.games)[0] || null;
    return {...p,games:games.length,wins,losses:games.length-wins,rate:games.length?Math.round(wins/games.length*100):0,
      favorite:by('games'),mostWins:by('wins'),mostLosses:by('losses'),deckStats:ds};
  });
  const leaderboard=[...perPlayer].sort((a,b)=>b.wins-a.wins||b.rate-a.rate||b.games-a.games);
  return {totalMatches:active.length,players:perPlayer,leaderboard,activeMatches:active};
}
export function matchupSummary(matches=[], players=[]) {
  const wins=new Map();
  for(const m of matches)if(m.status==='active'&&m.winner)
    wins.set(m.winner,(wins.get(m.winner)||0)+1);
  return players.map(p=>({name:p.nickname,wins:wins.get(p.id)||0}));
}
export const RULE_SYSTEM_PROMPT = `你是繁體中文的 BANDAI UNION ARENA（UA）專用規則助手。只討論 UA；不得混用寶可夢、遊戲王、航海王卡牌等其他 TCG。對用戶非 UA 的問題回答「我只回答 UNION ARENA 的相關問題。」。先給簡短結論，再說理由，預設 80–150 字。區分日文、英文、繁體中文、簡體中文與混合版本，必要時要求卡號和效果全文。沒有可靠官方依據時，明確表示無法確認，不得捏造卡片效果、法規或來源連結。不得把不同語言版本的規則視為必然一致。AI 回答不是官方裁定。`;

/** Consolidates only this user's active matches across each joined play group.
 * IDs remain scoped to their group; duplicate doc IDs in different groups count separately.
 * A revoked/voided match never contributes to a personal record.
 */
export function aggregatePersonalStats(uid, groupMatches={}) {
  const byGroup=Object.entries(groupMatches||{}).map(([groupId, all])=>{
    const matches=(all||[]).filter(m=>m.status==='active'&&(m.playerA===uid||m.playerB===uid));
    const wins=matches.filter(m=>m.winner===uid).length;
    const games=matches.length;
    return {groupId,games,wins,losses:games-wins,rate:games?Math.round(wins*100/games):0,matches};
  });
  const games=byGroup.reduce((n,g)=>n+g.games,0);
  const wins=byGroup.reduce((n,g)=>n+g.wins,0);
  return {games,wins,losses:games-wins,rate:games?Math.round(100*wins/games):0,byGroup};
}

// Analytics use playedAt, falling back to createdAt for older records.
// Taipei has a fixed UTC+8 offset throughout the supported history (2000 onward).
const TAIPEI_OFFSET=8*3600000;
export const taipeiDate=ms=>new Date(ms+TAIPEI_OFFSET).toISOString().slice(0,10);
export function periodStart(ms,interval){
  const local=new Date(ms+TAIPEI_OFFSET);
  local.setUTCMinutes(0,0,0);
  if(interval!=='hour')local.setUTCHours(0);
  if(interval==='week')local.setUTCDate(local.getUTCDate()-(local.getUTCDay()+6)%7);
  if(interval==='month')local.setUTCDate(1);
  return local.getTime()-TAIPEI_OFFSET;
}
export function trendDeckKey(match,uid){
  if(uid===GUEST_PLAYER_ID)return JSON.stringify([match.guestDeck?.name?.trim(),match.guestDeck?.color]);
  return match.playerA===uid?match.deckA:match.playerB===uid?match.deckB:'';
}

function emptyTotals(){return {games:0,wins:0,timed:0,elapsed:0}}
function addTotals(t,games,wins,timed,elapsed){
  t.games+=games;t.wins+=wins;t.timed+=timed;t.elapsed+=elapsed;
}
function summary(t){
  return {games:t.games,wins:t.wins,losses:t.games-t.wins,rate:t.games?t.wins*100/t.games:null,
    timed:t.timed,average:t.timed?t.elapsed/t.timed:null};
}
function trendPoints(buckets,metric,cumulative){
  const running=emptyTotals(),points=[];
  for(const [time,bucket] of buckets){
    const {games,wins,timed,elapsed}=bucket;
    addTotals(running,games,wins,timed,elapsed);
    // A period without a measured game has no duration, even for a running average.
    if(metric==='average'&&!timed)continue;
    const stats=summary(cumulative?running:bucket);
    points.push({time,...stats,value:stats[metric]});
  }
  return points;
}
export function battleTrends(matches,players,options={}){
  const {playerId='',deckId='',interval='day',metric='rate',cumulative=true}=options;
  const groupTotal=metric==='total'&&!playerId;
  const selected=filterMatches(matches,options).reverse().filter(m=>
    m.status==='active' && matchTimeMs(m)>0 && m.playerA && m.playerB && m.playerA!==m.playerB &&
    [m.playerA,m.playerB].includes(m.winner) &&
    (!deckId || (playerId && trendDeckKey(m,playerId)===deckId)));
  const names=new Map(players.map(p=>[p.id,p.nickname]));
  const playerStats=new Map(),periods=new Map(),overall=emptyTotals();
  for(const m of selected){
    const time=periodStart(matchTimeMs(m),interval);
    const ms=matchDurationMs(m),timed=Number(ms!==null);
    addTotals(overall,1,0,timed,ms??0);
    if(!periods.has(time))periods.set(time,emptyTotals());
    addTotals(periods.get(time),1,0,timed,ms??0);
    for(const id of playerId?[playerId]:[m.playerA,m.playerB]){
      if(!playerStats.has(id))playerStats.set(id,{id,name:names.get(id)||'未知玩家',
        ...emptyTotals(),buckets:new Map(),recent:[],first:0,firstWins:0,second:0,secondWins:0});
      const row=playerStats.get(id),win=Number(m.winner===id);
      if(!row.buckets.has(time))row.buckets.set(time,emptyTotals());
      addTotals(row,1,win,timed,ms??0);
      addTotals(row.buckets.get(time),1,win,timed,ms??0);
      if([m.playerA,m.playerB].includes(m.firstPlayer)){
        const role=m.firstPlayer===id?'first':'second';
        row[role]++;row[role+'Wins']+=win;
      }
      row.recent.push(win);
      if(row.recent.length>10)row.recent.shift();
    }
  }
  const rows=[...playerStats.values()].map(row=>{
    const {buckets,recent,...fields}=row;
    const change=recent.length===10?recent.reduce((sum,x,i)=>sum+(i<5?-x:x),0)*20:null;
    return {...fields,...summary(row),recent,change,points:groupTotal?[]:trendPoints(buckets,metric==='total'?'games':metric,cumulative)};
  }).sort((a,b)=>b.games-a.games||b.wins-a.wins||a.name.localeCompare(b.name,'zh-Hant'));
  const series=groupTotal?[{id:'',name:'全團合計',points:trendPoints(periods,'games',cumulative)}]:rows;
  return {games:overall.games,timed:overall.timed,average:summary(overall).average,rows,series,
    periods:[...periods].map(([time,t])=>({time,games:t.games}))};
}

// Each Taipei day is a separate competition across the whole group. A chart's
// player, deck, running totals and display window never narrow the opponents.
export function dailyChampionships(matches,players,{from='',to='',minGames=1}={}){
  const daily=battleTrends(matches,players,{from,to,interval:'day',metric:'rate',cumulative:false});
  const dates=new Map(daily.periods.map(({time,games})=>[time,{time,games,entries:[],champions:[]}]));
  const standings=new Map();
  for(const {id,name,points} of daily.rows){
    const row={id,name,days:points.length,qualified:0,titles:0,solo:0,shared:0};
    standings.set(id,row);
    for(const {time,wins,losses,games,rate} of points){
      const qualified=games>=minGames;
      if(qualified)row.qualified++;
      dates.get(time).entries.push({id,name,wins,losses,games,rate,qualified,champion:false});
    }
  }
  const days=[...dates.values()].reverse();
  let sharedDays=0,awardedDays=0;
  // Compare the fractions before rounding percentages for display.
  const byRate=(a,b)=>b.wins*a.games-a.wins*b.games;
  for(const {entries,champions} of days){
    entries.sort((a,b)=>Number(b.qualified)-Number(a.qualified)||byRate(a,b)||b.games-a.games||a.name.localeCompare(b.name,'zh-Hant'));
    for(const entry of entries){
      if(!entry.qualified||!entry.wins)continue;
      if(champions.length&&byRate(entry,champions[0])!==0)break;
      entry.champion=true;
      champions.push(entry);
    }
    if(!champions.length)continue;
    awardedDays++;
    if(champions.length>1)sharedDays++;
    for(const {id} of champions){
      const row=standings.get(id);
      row.titles++;
      if(champions.length>1)row.shared++;
      else row.solo++;
    }
  }
  const rows=[...standings.values()].sort((a,b)=>b.titles-a.titles||b.solo-a.solo||a.name.localeCompare(b.name,'zh-Hant'));
  const leaders=rows.filter(r=>r.titles>0&&r.titles===rows[0].titles);
  return {days,rows,leaders,awardedDays,sharedDays};
}

// The viewport clips the time axis only. Keep the original periods for the
// cursor, including the data that contributed to earlier cumulative points.
export const MAX_TREND_ZOOM=32;
export function nearestTrendIndex(times,ms){
  let lo=0,hi=times.length-1;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(ms<(times[mid]+times[mid+1])/2)hi=mid;
    else lo=mid+1;
  }
  return times.length?lo:-1;
}
export function trendViewport(times,previous,zoom=1,anchor=.5,position=anchor){
  if(!times.length)return null;
  const min=times[0],max=times.at(-1);
  if(!previous||zoom<=1||min===max)return {from:min,to:max,zoom:1,first:0,last:times.length-1};
  zoom=Math.min(zoom,MAX_TREND_ZOOM);
  const width=(max-min)/zoom;
  const focus=previous.from+(previous.to-previous.from)*anchor;
  const from=Math.max(min,Math.min(max-width,focus-width*position));
  const to=Math.min(max,from+width);
  let first=nearestTrendIndex(times,from),last=nearestTrendIndex(times,to);
  if(times[first]<from)first++;
  if(times[last]>to)last--;
  // first > last is a gap. The two indices still locate the next/previous records.
  return {from,to,zoom,first,last};
}
