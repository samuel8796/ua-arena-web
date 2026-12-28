import { createQuickMatch, changeQuickMatch, quickMatchResult } from './quick-core.mjs?v=2.6';
import { personalGroupId, personalGroupName, parsePlayedAt } from './core.mjs?v=2.10.0';
import { addTournamentEntrant, addTournamentGuest, removeTournamentEntrant, startTournament, recordTournamentWinner, publicTournamentSnapshot, deserializeTournamentRounds } from './tournament-core.mjs?v=2.1';
const K='ua-arena-demo-v1-1';
const SAMPLE_IMAGE='';
function seed(){
  return {quickMatches:[],tournaments:[],tournamentRequests:[],profile:{nickname:'Samuel',bio:''},groups:{demo:{id:'demo',name:'UA 週末對戰團',createdBy:'demo-user',createdAt:Date.now()}},members:[
    {id:'demo-user',uid:'demo-user',nickname:'Samuel',role:'owner'},
    {id:'friend-1',uid:'friend-1',nickname:'Alex',role:'member'},
    {id:'friend-2',uid:'friend-2',nickname:'Kevin',role:'member'},
    {id:'friend-3',uid:'friend-3',nickname:'Yuki',role:'member'}],
  decks:[
    {id:'d1',ownerUid:'demo-user',createdBy:'demo-user',name:'紫色魯夫',color:'PURPLE',imageData:SAMPLE_IMAGE,active:true},
    {id:'d2',ownerUid:'friend-1',createdBy:'demo-user',name:'綠色魯路修',color:'GREEN',imageData:SAMPLE_IMAGE,active:true},
    {id:'d3',ownerUid:'friend-2',createdBy:'demo-user',name:'紅色炭治郎',color:'RED',imageData:SAMPLE_IMAGE,active:true},
    {id:'d4',ownerUid:'friend-3',createdBy:'demo-user',name:'藍色咒術迴戰',color:'BLUE',imageData:SAMPLE_IMAGE,active:true}],
  matches:[
    {id:'m1',playerA:'demo-user',playerB:'friend-1',deckA:'d1',deckB:'d2',winner:'demo-user',firstPlayer:'friend-1',durationMs:1132000,recordedBy:'demo-user',status:'active',createdAt:Date.now()-3600000},
    {id:'m2',playerA:'friend-2',playerB:'demo-user',deckA:'d3',deckB:'d1',winner:'friend-2',firstPlayer:'demo-user',durationMs:1445000,recordedBy:'demo-user',status:'active',createdAt:Date.now()-86400000},
    {id:'m3',playerA:'friend-1',playerB:'friend-3',deckA:'d2',deckB:'d4',winner:'friend-1',recordedBy:'demo-user',status:'active',createdAt:Date.now()-172800000},
    {id:'m4',playerA:'demo-user',playerB:'friend-3',deckA:'d1',deckB:'d4',winner:'demo-user',recordedBy:'demo-user',status:'active',createdAt:Date.now()-259200000},
    {id:'m5',playerA:'friend-2',playerB:'friend-1',deckA:'d3',deckB:'d2',winner:'friend-2',recordedBy:'demo-user',status:'active',createdAt:Date.now()-345600000}]
  };
}
let data;
function read(){try{data=JSON.parse(localStorage.getItem(K))||seed();}catch{data=seed()}return data;}
function save(){try{localStorage.setItem(K,JSON.stringify(data))}catch{}listeners.forEach(cb=>cb({members:data.members,decks:data.decks,matches:data.matches,quickMatches:data.quickMatches||[],tournaments:data.tournaments||[]}));}
const listeners=new Set();
read();
const demoUser={uid:'demo-user',displayName:'Samuel',email:'demo@ua-arena.local'};
export const demoAdapter={
  mode:'demo',aiEnabled:false,
  onAuth(cb){queueMicrotask(()=>cb(demoUser));return ()=>{};},
  async signIn(){return demoUser},async signUp(){return demoUser},async signInGoogle(){return demoUser},async signOut(){},
  async getMyGroups(){
    const gid=personalGroupId(demoUser.uid);
    if(!data.groups[gid])data.groups[gid]={id:gid,name:personalGroupName(demoUser.displayName),createdBy:demoUser.uid};
    if(!data.members.some(m=>m.uid===demoUser.uid&&m.groupId===gid)){
      // Demo's original seed has a flat member list. The personal group always projects only the owner.
      save();
    }
    return Object.keys(data.groups);
  },
  async getProfile(){return data.profile||{};},
  subscribePersonalHistory(groupIds,uid,cb){
    const publish=()=>cb(Object.fromEntries(groupIds.map(gid=>[gid,(data.matches||[]).filter(m=>(m.groupId||'demo')===gid&&(m.playerA===uid||m.playerB===uid))])));
    publish();listeners.add(publish);return ()=>listeners.delete(publish);
  },
  async getOpponentLabels(gid,uid,deckId){
    const d=data.decks.find(d=>d.id===deckId&&d.ownerUid===uid);
    return {playerName:data.members.find(p=>p.id===uid)?.nickname,deckName:d?.name,color:d?.color};
  },
  async getPlayerCard(uid){return (data.playerCards||{})[uid]||null;},
  async savePlayerCard(uid,card){data.playerCards||={};data.profile||={};data.profile.cardCoverSourceData=card.coverSourceData||'';const {coverSourceData:_privateSource,...publicCard}=card;data.playerCards[uid]={...publicCard,updatedAt:Date.now()};save();},

  async saveAvatar(uid,avatarData,groupIds=[],avatarSourceData=''){if(uid!==demoUser.uid)throw new Error('只能修改自己的頭像。');data.profile||={};data.profile.avatarData=avatarData;data.profile.avatarSourceData=avatarSourceData;data.members.filter(m=>m.uid===uid).forEach(m=>m.avatarData=avatarData);save();return {failures:[]};},
  async saveProgression(uid,groupIds,progress){
    if(uid!==demoUser.uid)throw new Error('只能更改自己的等級及外框。');
    data.profile={...data.profile,...progress};
    data.members.filter(m=>m.uid===uid).forEach(m=>{m.level=progress.level;m.frameChoice=progress.frameChoice;});
    save();return {failures:[]};
  },
  async saveProfileCover(uid,profileCoverData,profileCoverSourceData=''){
    if(uid!==demoUser.uid)throw new Error('只能修改自己的資料背景。');
    data.profile||={};data.profile.profileCoverData=profileCoverData;data.profile.profileCoverSourceData=profileCoverSourceData;save();
  },
  async saveProfile(uid,nickname,bio){data.profile={...(data.profile||{}),nickname,bio};demoUser.displayName=nickname;data.members.filter(m=>m.uid===uid).forEach(m=>m.nickname=nickname);save();return {failures:[]};},
  subscribePublicTournament(id,cb){const publish=()=>cb(data.tournaments.find(t=>t.publicId===id)?{...publicTournamentSnapshot(data.tournaments.find(t=>t.publicId===id)),id}:null);publish();const fn=()=>publish();listeners.add(fn);return ()=>listeners.delete(fn);},
  async getGroup(gid){return data.groups[gid]||data.groups.demo},
  async createGroup(uid,nickname,title){const id=`demo-${Date.now().toString(36)}`;data.groups[id]={id,name:title,createdBy:uid};data.members.push({id:uid,uid,nickname,role:'owner'});save();return id;},
  async joinGroup(uid,nickname,gid){if(!data.groups[gid])throw new Error('沒有這個示範群組');save();return gid;},
  subscribe(gid,cb){
    const send=()=>cb({coreReady:true,members:gid===personalGroupId(demoUser.uid)?data.members.filter(m=>m.id===demoUser.uid):data.members,
      decks:gid===personalGroupId(demoUser.uid)?data.decks.filter(d=>d.ownerUid===demoUser.uid):data.decks,
      matches:(data.matches||[]).filter(m=>gid===personalGroupId(demoUser.uid)?m.groupId===gid:!m.groupId || m.groupId===gid),
      quickMatches:(data.quickMatches||[]).filter(q=>gid===personalGroupId(demoUser.uid)?q.groupId===gid:!q.groupId||q.groupId===gid),
      tournaments:gid===personalGroupId(demoUser.uid)?[]:(data.tournaments||[])});
    send();listeners.add(send);return ()=>listeners.delete(send);
  },
  async getDeckSource(uid,id){return (data.deckImageSources||{})[id]||'';},
  async addDeck(gid,uid,d){if(d.ownerUid!==uid)throw new Error('只能建立自己的牌組');const {imageSourceData,...publicDeck}=d;const id=`d-${Date.now().toString(36)}`;data.decks.push({...publicDeck,id,createdBy:uid,active:true,createdAt:Date.now()});data.deckImageSources||={};data.deckImageSources[id]=imageSourceData||'';save();},
  async updateDeck(gid,id,d){const {imageSourceData,...publicDeck}=d;Object.assign(data.decks.find(x=>x.id===id),publicDeck);data.deckImageSources||={};data.deckImageSources[id]=imageSourceData||'';save();},
  async archiveDeck(gid,id){data.decks.find(x=>x.id===id).active=false;save();},
  async addMatch(gid,uid,m){data.matches.unshift({...m,isBackfill:m.isBackfill===true,groupId:gid,id:`m-${Date.now().toString(36)}`,recordedBy:uid,status:'active',createdAt:Date.now(),playedAt:m.playedAt?parsePlayedAt(m.playedAt).getTime():Date.now()});save();},
  async updateMatch(gid,id,m){
    const before=(data.matches||[]).find(x=>x.id===id&&(!x.groupId||x.groupId===gid));
    if(!before||before.status!=='active'||before.tournamentId||before.quickMatchId)throw new Error('不可編輯此對戰。');
    const payload={...m,playedAt:parsePlayedAt(m.playedAt).getTime()};
    Object.assign(before,payload,{isBackfill:before.isBackfill===true||m.isBackfill===true});
    if(!m.firstPlayer)delete before.firstPlayer;
    if(!m.guestDeck)delete before.guestDeck;
    if(m.durationMs==null)delete before.durationMs;
    save();
  },
  async updateTimedMatch(gid,id,m){
    const before=(data.matches||[]).find(x=>x.id===id&&(!x.groupId||x.groupId===gid));
    if(!before||before.status!=='active'||!before.quickMatchId||before.tournamentId||
        before.playerA!==m.playerA||before.playerB!==m.playerB||
        ![before.playerA,before.playerB].includes(m.winner))throw new Error('不可編輯此對戰。');
    Object.assign(before,{deckA:m.deckA,deckB:m.deckB,winner:m.winner,note:(m.note||'').trim().slice(0,200)});
    if(m.guestDeck)before.guestDeck={...m.guestDeck};
    save();
  },
  async updateTournamentDecks(gid,id,m){
    const before=data.matches.find(x=>x.id===id&&x.groupId===gid);
    if(before?.status!=='active'||!before.tournamentId||before.recordedBy!==demoUser.uid||
        before.playerA!==m.playerA||before.playerB!==m.playerB||
        !data.tournaments.some(t=>t.id===before.tournamentId&&t.createdBy===demoUser.uid))
      throw new Error('此賽事戰績不可編輯。');
    before.deckA=m.deckA;before.deckB=m.deckB;
    if(m.durationMs!=null)before.durationMs=m.durationMs;else delete before.durationMs;
    save();
  },
  async voidMatch(gid,id){data.matches.find(x=>x.id===id).status='void';save();},
  async createQuickMatch(gid,uid,payload){const id=`q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
    data.quickMatches.unshift({...createQuickMatch(payload,uid,Date.now()),id,groupId:gid});save();return id;},
  async hideQuickMatch(gid,id,uid){const q=data.quickMatches.find(x=>x.id===id);if(!q||![q.playerA,q.playerB,q.createdBy,data.groups[gid]?.createdBy].includes(uid))throw new Error('沒有權限移除。');if(!['finished','cancelled'].includes(q.status))throw new Error('請先結束計時。');q.hiddenAt=Date.now();save();},
  async changeQuickMatch(gid,id,uid,action,playerId=''){
    const idx=data.quickMatches.findIndex(x=>x.id===id);if(idx<0)throw new Error('找不到對戰。');
    data.quickMatches[idx]=changeQuickMatch(data.quickMatches[idx],action,{uid,playerId,now:Date.now()});save();},
  async finishQuickMatch(gid,id,uid,winner,note=''){
    const idx=data.quickMatches.findIndex(x=>x.id===id);if(idx<0)throw new Error('找不到對戰。');
    const before=data.quickMatches[idx];if(![before.playerA,before.playerB].includes(winner))throw new Error('無效的勝者。');
    const matchId=`m-q-${Date.now().toString(36)}`;
    const next=changeQuickMatch(before,'finish',{uid,matchId,now:Date.now()});
    data.quickMatches[idx]={...next,id};
    data.matches.unshift({id:matchId,groupId:gid,playerA:before.playerA,playerB:before.playerB,deckA:before.deckA,deckB:before.deckB,
      ...(before.firstPlayer?{firstPlayer:before.firstPlayer}:{}),
      ...(before.guestDeck?{guestDeck:before.guestDeck}:{}),
      winner,note,recordedBy:uid,status:'active',createdAt:Date.now(),playedAt:before.startedAtMs||before.createdAtMs,quickMatchId:id,timing:quickMatchResult(next,next.finishedAtMs)});
    save();},

  subscribePersonalTournaments(groupIds,uid,cb){
    const emit=()=>cb(Object.fromEntries(groupIds.map(gid=>[gid,(data.tournaments||[]).filter(t=>t.participants?.some(p=>p.uid===uid))])));
    emit();listeners.add(emit);return ()=>listeners.delete(emit);
  },
  subscribeTournamentRequests(gid,id,cb){const fn=()=>cb((data.tournamentRequests||[]).filter(r=>r.tournamentId===id));fn();listeners.add(fn);return ()=>listeners.delete(fn);},
  async hasTournamentRequest(gid,id,uid){return (data.tournamentRequests||[]).some(r=>r.tournamentId===id&&r.uid===uid);},
  async requestTournamentJoin(gid,id,uid,nickname){data.tournamentRequests||=[];data.tournamentRequests.push({tournamentId:id,uid,nickname,status:'pending'});save();},
  async approveTournamentRequest(gid,id,uid,hostUid){await this.changeTournament(gid,id,hostUid,'add',uid);data.tournamentRequests=data.tournamentRequests.filter(r=>!(r.tournamentId===id&&r.uid===uid));save();},
  async createTournament(gid,uid,title,description,hostName,eventTime,format='single'){
     if(!['single','swiss'].includes(format))throw new Error('請選擇有效的賽制。');
    const id=`t-${Date.now().toString(36)}`,publicId=`p-${id}`;
    data.tournaments ||= [];data.tournaments.push({id,publicId,title,description,format,hostName,status:'registration',createdBy:uid,participants:[],rounds:[],champion:'',eventAt:parsePlayedAt(eventTime).getTime(),createdAt:Date.now()});save();return id;
  },
  async changeTournament(gid,id,uid,action,arg){
    const idx=data.tournaments.findIndex(t=>t.id===id);if(idx<0)throw new Error('賽事不存在。');
    const cur=data.tournaments[idx];if(cur.createdBy!==uid)throw new Error('只有房主可操作。');let next;
    if(action==='add')next=addTournamentEntrant(cur,data.members.find(p=>p.uid===arg)||{uid:arg,nickname:'參賽者'});
    else if(action==='addGuest')next=addTournamentGuest(cur,arg,'guest_'+crypto.randomUUID().replace(/-/g,''));
    else if(action==='remove')next=removeTournamentEntrant(cur,arg);
    else if(action==='start')next=startTournament(cur);
    else if(action==='result'){
      const round=Number(arg?.round),match=Number(arg?.match);
      if(!Number.isInteger(round)||round<0||round>4||!Number.isInteger(match)||match<0||match>15)throw new Error('無效的賽程場次。');
      next=recordTournamentWinner(cur,round,match,arg.winner);
    }
    else if(action==='cancel'&&cur.status==='registration')next={...cur,status:'cancelled'};
    else throw new Error('操作不允許。');
    data.tournaments[idx]={...next,id,publicId:cur.publicId};save();
  },

  async saveTournamentMatch(gid,id,uid,payload){
    const idx=data.tournaments.findIndex(t=>t.id===id);
    if(idx<0||data.tournaments[idx].createdBy!==uid)throw new Error('只有賽事房主能記錄戰績。');
    const t=data.tournaments[idx],side=deserializeTournamentRounds(t.rounds)[payload.round]?.[payload.match];
    if(!side?.a||!side?.b||side.winner)throw new Error('此場尚未開放或已有結果。');
    if(side.a!==payload.playerA||side.b!==payload.playerB)throw new Error('玩家須依照抽籤結果。');
    const idMatch=`t_${id}_${payload.round}_${payload.match}`;
    if(data.matches.some(m=>m.id===idMatch))throw new Error('此場已登錄。');
    const next=recordTournamentWinner(t,payload.round,payload.match,payload.winner,idMatch);
    const playedAt=parsePlayedAt(payload.playedAt).getTime();
    data.matches.unshift({id:idMatch,groupId:gid,playerA:side.a,playerB:side.b,
      ...(payload.durationMs!=null?{durationMs:payload.durationMs}:{}),
      ...(payload.firstPlayer?{firstPlayer:payload.firstPlayer}:{}),
      deckA:payload.deckA,deckB:payload.deckB,winner:payload.winner,isBackfill:payload.isBackfill===true,note:String(payload.note||''),
      playedAt,createdAt:Date.now(),recordedBy:uid,status:'active',
      tournamentId:id,tournamentRound:payload.round,tournamentMatch:payload.match,tournamentTitle:t.title});
    data.tournaments[idx]={...next,id};save();
  },
  async deleteTournament(gid,id,uid){
    const t=data.tournaments.find(t=>t.id===id);
    if(!t||t.createdBy!==uid)throw new Error('只有房主可以刪除錦標賽。');
    data.matches=data.matches.filter(m=>m.tournamentId!==id);
    data.tournaments=data.tournaments.filter(t=>t.id!==id);
    data.tournamentRequests=(data.tournamentRequests||[]).filter(req=>req.tournamentId!==id);
    save();
  },
  async askRule(){throw new Error('展示模式尚未連接 Gemini。');}
};
