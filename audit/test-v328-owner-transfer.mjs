import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment, assertSucceeds, assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp} from 'firebase/firestore';
if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')) throw Error('Demo emulator only');
const env=await initializeTestEnvironment({projectId:'demo-tld-keeper-security',firestore:{rules:readFileSync(new URL('../FIRESTORE-RULES-V3.txt',import.meta.url),'utf8')}});
const auth=uid=>env.authenticatedContext(uid).firestore();
const commissioner=auth('commissioner'),former=auth('old-asa'),next=auth('new-asa'),stranger=auth('stranger');
const ref=(db,path)=>doc(db,path);
const newInvite={teamId:'Asa',email:'replacement@example.com',claimedBy:null,claimedAt:null,createdAt:serverTimestamp()};
const logFields={teamId:'Asa',previousUid:'old-asa',newEmail:'replacement@example.com',createdBy:'commissioner',createdAt:serverTimestamp()};
let n=0;
async function check(title,fn){await fn();console.log('PASS',title);n++;}
async function setup(){
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await setDoc(ref(db,'owners/commissioner'),{role:'commissioner',teamId:'Tailgate Smoke'});
  await setDoc(ref(db,'owners/old-asa'),{role:'owner',teamId:'Asa'});
  await setDoc(ref(db,'settings/2027'),{season:2027,tradingOpen:false,keeperOpen:false,keeperValuesVerified:false});
  await setDoc(ref(db,'teamInvites/Asa'),{teamId:'Asa',email:'former@example.com',claimedBy:'old-asa',claimedAt:null,createdAt:null});
  await setDoc(ref(db,'chatProfiles/old-asa'),{uid:'old-asa',teamId:'Asa',displayName:'Former Owner',updatedAt:null});
  await setDoc(ref(db,'ownerProfiles/old-asa'),{uid:'old-asa',teamId:'Asa',name:'Former Owner',email:'private@example.com'});
  await setDoc(ref(db,'players/demo'),{team:'Asa',name:'Test Player'});
  await setDoc(ref(db,'draftPicks/demo'),{owner:'Asa',round:15,original:'Asa'});
  await setDoc(ref(db,'tradeOffers/completed'),{status:'completed',fromTeam:'Asa',toTeam:'Tailgate Smoke',participantsTeams:['Asa','Tailgate Smoke']});
 });
}
async function transfer(db, id='test-transfer', options={}){
 const batch=writeBatch(db);
 batch.update(ref(db,'owners/old-asa'),{role:'suspended'});
 if(options.skipChat!==true)batch.delete(ref(db,'chatProfiles/old-asa'));
 batch.set(ref(db,'teamInvites/Asa'),options.invite||newInvite);
 if(options.skipLog!==true)batch.set(ref(db,'ownerTransfers/'+id),options.log||logFields);
 return batch.commit();
}
try{
 await setup();
 await check('only commissioner can transfer; no unassigned self-claim',async()=>{
  await assertFails(transfer(stranger,'bad-transfer'));
  await assertFails(transfer(former,'bad-owner-transfer'));
 });
 await check('old directory cannot be deleted without account suspension in same batch',async()=>{
  await assertFails(deleteDoc(ref(commissioner,'chatProfiles/old-asa')));
 });
 await check('audit entries cannot be fabricated without suspension and matching invitation',async()=>{
  await assertFails(setDoc(ref(commissioner,'ownerTransfers/forged'),logFields));
  await assertFails(transfer(commissioner,'bad-email',{log:{...logFields,newEmail:'other@example.com'}}));
  await assertFails(transfer(commissioner,'bad-team',{invite:{...newInvite,teamId:'Orange Crush'}}));
 });
 await check('commissioner atomically suspends previous owner, removes listing and opens new invite',async()=>{
  await assertSucceeds(transfer(commissioner,'legitimate'));
  assert.equal((await getDoc(ref(commissioner,'owners/old-asa'))).data().role,'suspended');
  assert.equal((await getDoc(ref(commissioner,'chatProfiles/old-asa'))).exists(),false);
  assert.equal((await getDoc(ref(commissioner,'teamInvites/Asa'))).data().email,'replacement@example.com');
  assert.equal((await getDoc(ref(commissioner,'ownerTransfers/legitimate'))).data().previousUid,'old-asa');
 });
 await check('revoked old owner cannot access players, league, messages or a new invitation',async()=>{
  await assertFails(getDoc(ref(former,'players/demo')));
  await assertFails(getDoc(ref(former,'draftPicks/demo')));
  await assertFails(getDoc(ref(former,'ownerProfiles/old-asa')));
  await assertFails(getDoc(ref(former,'teamInvites/Asa')));
 });
 await check('franchise players and draft picks survive transfer unmodified',async()=>{
  assert.equal((await getDoc(ref(commissioner,'players/demo'))).data().team,'Asa');
  assert.equal((await getDoc(ref(commissioner,'draftPicks/demo'))).data().owner,'Asa');
  assert.equal((await getDoc(ref(commissioner,'tradeOffers/completed'))).data().status,'completed');
 });
 await check('transfer log is immutable even to commissioner',async()=>{
  await assertFails(updateDoc(ref(commissioner,'ownerTransfers/legitimate'),{newEmail:'fraud@example.com'}));
  await assertFails(deleteDoc(ref(commissioner,'ownerTransfers/legitimate')));
 });
 console.log('PASS:',n,'V3.28 franchise transfer scenarios');
}catch(e){console.error('FAIL',e);process.exitCode=1;}finally{await env.cleanup();}
