import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, getDocs, collection, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

// Firebase web app settings are public client configuration, not administrator credentials.
const firebaseConfig = {
 apiKey: 'AIzaSyAynttaxHHHTSM72SOmE3jpIJHnDekeZ84',
 authDomain: 'the-league-deuce.firebaseapp.com',
 projectId: 'the-league-deuce',
 storageBucket: 'the-league-deuce.firebasestorage.app',
 messagingSenderId: '185754544823',
 appId: '1:185754544823:web:d262d740b6941bc206fb32',
 measurementId: 'G-225VVM17XD'
};
const app=initializeApp(firebaseConfig);
const auth=getAuth(app),db=getFirestore(app),googleProvider=new GoogleAuthProvider();
const ui=window.LeagueUI;
const byId=id=>document.getElementById(id);
let currentUser=null, profile=null, leagueReady=false, settings=null, latestSaved=null;
const POS=['QB','RB','WR','TE','DEF','K'];
const safe=err=>(err?.code||err?.message||String(err)).replace(/^Firebase: /,'');
const setBanner=(message,kind='')=>{const b=byId('cloudBar');b.textContent=message;b.className='cloudbar '+kind;};
const setSubmitMessage=message=>{byId('submissionInfo').textContent=message;};
const logErr=(context,err)=>{console.error(context,err);setBanner(context+': '+safe(err),'warning');};
const canEdit=t=>!!currentUser && !!profile && leagueReady && (profile.role==='commissioner'||profile.teamId===t) && (!settings||settings.keeperOpen!==false) && (!settings?.keeperDeadline || settings.keeperDeadline.toMillis()>Date.now());
function refreshButtons(){
 const allowed=canEdit(ui.getTeam());
 ui.updateCloudState({cloudLoaded:allowed,teamId:profile?.teamId,commissioner:profile?.role==='commissioner'});
 byId('saveKeepers').disabled=!allowed;
 byId('saveKeepers').hidden=!currentUser || !profile;
 byId('commissionerPanel').hidden=profile?.role!=='commissioner';
 if(!currentUser)setSubmitMessage('Sign in to submit official keepers. All rosters remain visible.');
 else if(!profile)setSubmitMessage('Your account is not assigned to a franchise yet. Send your UID to the commissioner.');
 else if(!leagueReady)setSubmitMessage('League data has not been imported yet. Only the commissioner can initialize it.');
 else if(!allowed)setSubmitMessage('You can view this roster, but may submit keepers only for your assigned franchise.');
 else setSubmitMessage('Selections are a draft until you click Submit keepers.');
}
function setAuthHeading(){
 byId('authLabel').textContent=currentUser?(currentUser.displayName||currentUser.email||'Signed in'):'Not signed in';
 byId('openLogin').hidden=!!currentUser;byId('signOut').hidden=!currentUser;
}
function makeOwnerMessage(user){
 setBanner('Signed in as '+(user.email||'an account')+'. Your account needs franchise assignment. Copy this UID and send it to the commissioner: '+user.uid,'warning');
}
async function loadAssignedSelections(targetTeam){
 if(!canEdit(targetTeam))return;
 try{
  const snap=await getDoc(doc(db,'keeperSelections',targetTeam));
  if(targetTeam!==ui.getTeam())return;
  if(!snap.exists()){
   // Never turn browser drafts into official submissions automatically.
   ui.setSelected(targetTeam,[]);latestSaved=null;
   setSubmitMessage('No official keepers submitted yet. Select players, then click Submit keepers.');
   return;
  }
  const record=snap.data();
  const ids=Object.values(record.picks||{}).filter(v=>typeof v==='string');
  ui.setSelected(targetTeam,ids);latestSaved=record;
  setSubmitMessage('Official keeper submission loaded. Change selections and submit again before the deadline.');
 }catch(err){logErr('Could not load keeper submission',err);}
}
async function fetchLeagueData(){
 const settingSnap=await getDoc(doc(db,'settings','2027'));
 if(!settingSnap.exists()){leagueReady=false;settings=null;return;}
 settings=settingSnap.data();
 const [playersSnap,picksSnap]=await Promise.all([getDocs(collection(db,'players')),getDocs(collection(db,'draftPicks'))]);
 const players=playersSnap.docs.map(d=>({id:d.id,...d.data()}));
 const picks=picksSnap.docs.map(d=>({...d.data(),id:d.id}));
 if(players.length===0||picks.length===0){leagueReady=false;return;}
 ui.setLeagueData(players,picks);
 leagueReady=true;
}
async function syncUser(user){
 currentUser=user;profile=null;leagueReady=false;settings=null;latestSaved=null;
 setAuthHeading();refreshButtons();
 if(!user){ui.clearAllSelections();setBanner('Browsing preview data. Sign in to use official keeper submissions.');return;}
 makeOwnerMessage(user);
 try{
  const snapshot=await getDoc(doc(db,'owners',user.uid));
  if(!snapshot.exists()){makeOwnerMessage(user);return;}
  profile=snapshot.data();
  if(!['owner','commissioner'].includes(profile.role)||!ui.teams.includes(profile.teamId)){
   setBanner('Your account profile is incomplete; ask the commissioner to check the role and team assignment.','warning');return;
  }
  byId('newOwnerTeam').innerHTML=ui.teams.map(t=>`<option>${t.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</option>`).join('');
  await fetchLeagueData();
  ui.setTeam(profile.teamId);
  refreshButtons();
  if(leagueReady){
   setBanner('Connected to Firebase · '+(profile.role==='commissioner'?'Commissioner':'Owner')+' · '+profile.teamId,'good');
   await loadAssignedSelections(profile.teamId);
  }else if(profile.role==='commissioner'){
   setBanner('Commissioner verified. Use the Import button below to initialize Week 16 rosters and 2027 draft picks.','warning');
  }else setBanner('The commissioner must initialize league data before official selections can be submitted.','warning');
 }catch(err){if(err?.code==='permission-denied'){makeOwnerMessage(user);return;}logErr('Firebase connection failed',err);}
}
onAuthStateChanged(auth,user=>{void syncUser(user);});

const closeLogin=()=>{byId('loginOverlay').hidden=true;byId('loginMessage').textContent='';};
const showLogin=()=>{byId('loginOverlay').hidden=false;byId('loginEmail').focus();};
byId('openLogin').addEventListener('click',showLogin);
byId('closeLogin').addEventListener('click',closeLogin);
byId('loginOverlay').addEventListener('click',e=>{if(e.target===byId('loginOverlay'))closeLogin();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!byId('loginOverlay').hidden)closeLogin();});
byId('googleLogin').addEventListener('click',async()=>{
 try{await signInWithPopup(auth,googleProvider);closeLogin();}
 catch(err){byId('loginMessage').textContent='Google sign-in failed: '+safe(err);}
});
byId('emailForm').addEventListener('submit',async e=>{
 e.preventDefault();
 try{await signInWithEmailAndPassword(auth,byId('loginEmail').value.trim(),byId('loginPassword').value);closeLogin();}
 catch(err){byId('loginMessage').textContent='Sign-in failed: '+safe(err);}
});
byId('createAccount').addEventListener('click',async()=>{
 const form=byId('emailForm');if(!form.reportValidity())return;
 try{await createUserWithEmailAndPassword(auth,byId('loginEmail').value.trim(),byId('loginPassword').value);closeLogin();}
 catch(err){byId('loginMessage').textContent='Cannot create account: '+safe(err);}
});
byId('signOut').addEventListener('click',()=>{void signOut(auth);});
window.addEventListener('league-team-change',async e=>{
 refreshButtons();
 const t=e.detail.team;
 if(canEdit(t))await loadAssignedSelections(t);
});
window.addEventListener('league-local-change',()=>{
 if(canEdit(ui.getTeam()))setSubmitMessage('Unsubmitted changes · Click Submit keepers to save them for your team.');
});
byId('saveKeepers').addEventListener('click',async()=>{
 const t=ui.getTeam();if(!canEdit(t))return;
 const selections=ui.getSelected(t),slots=Object.fromEntries(POS.map(p=>[p,null]));
 const all=ui.getPlayers(); // Firebase security rules enforce authoritative amounts and positions
 for(const id of selections){
  const p=all.find(p=>p.id===id); // Draft-safety fallback: original position values
  if(p && POS.includes(p.pos))slots[p.pos]=id;
 }
 byId('saveKeepers').disabled=true;
 try{
  await setDoc(doc(db,'keeperSelections',t),{
   teamId:t, picks:slots, submitted:true,updatedAt:serverTimestamp()
  });
  setSubmitMessage('Keeper selections submitted successfully. You may revise and submit again while submissions are open.');
  setBanner('Saved official keeper selections for '+t+'.','good');
 }catch(err){logErr('Keeper submission was NOT saved',err);setSubmitMessage('Submission failed. Your selections remain visible in this browser; please try again.');}
 finally{refreshButtons();}
});
const slug=t=>ui.teams.indexOf(t)+1;
byId('importLeague').addEventListener('click',async()=>{
 if(profile?.role!=='commissioner')return;
 if(!confirm('Import the original Week 16 league player list and 180 draft picks into this Firebase project? Do this ONLY for an empty league database.'))return;
 byId('importLeague').disabled=true;
 try{
  const existing=await getDoc(doc(db,'settings','2027'));
  if(existing.exists())throw new Error('League is already initialized. Import canceled to avoid overwriting data.');
  const operations=[];
  for(const p of ui.bootstrapPlayers)operations.push({ref:doc(db,'players',p.id),data:p});
  for(const p of ui.bootstrapDraftPicks){
   const id='r'+p.round+'-t'+slug(p.original);
   operations.push({ref:doc(db,'draftPicks',id),data:{round:p.round,original:p.original,owner:p.owner,pick:p.pick??null,overall:p.overall??null}});
  }
  for(let i=0;i<operations.length;i+=200){
   const batch=writeBatch(db);
   for(const op of operations.slice(i,i+200))batch.set(op.ref,op.data);
   await batch.commit();
  }
  await setDoc(doc(db,'settings','2027'),{keeperOpen:true,keeperDeadline:null,tradingOpen:false,season:2027,lastImportAt:serverTimestamp()});
  await fetchLeagueData();refreshButtons();
  setBanner('Imported '+ui.bootstrapPlayers.length+' players and '+ui.bootstrapDraftPicks.length+' draft picks. Keeper submissions are ready.','good');
 }catch(err){logErr('Import incomplete',err);}
 finally{byId('importLeague').disabled=false;}
});
byId('ownerAssignForm').addEventListener('submit',async e=>{
 e.preventDefault();if(profile?.role!=='commissioner')return;
 const uid=byId('newOwnerUid').value.trim(),t=byId('newOwnerTeam').value;
 if(!/^[a-zA-Z0-9_-]{10,150}$/.test(uid)||!ui.teams.includes(t)){setBanner('Check the UID and team selection.','warning');return;}
 if(!confirm('Assign this signed-in UID to '+t+'? Check ownership before continuing.'))return;
 try{
  const ownerDocs=await getDocs(collection(db,'owners'));
  const existingAtTeam=ownerDocs.docs.find(d=>d.id!==uid && d.data().teamId===t);
  if(existingAtTeam)throw new Error('This franchise is already assigned to another account. Remove or reassign the prior account first.');
  const existingUid=ownerDocs.docs.find(d=>d.id===uid);
  if(existingUid?.data().role==='commissioner')throw new Error('Cannot overwrite a commissioner profile from the owner assignment form.');
  await setDoc(doc(db,'owners',uid),{role:'owner',teamId:t});
  byId('newOwnerUid').value='';setBanner('Owner UID assigned to '+t+'. Ask the owner to sign out and back in.','good');
 }catch(err){logErr('Could not assign owner',err);}
});
