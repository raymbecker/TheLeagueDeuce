import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment, assertSucceeds, assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,writeBatch,serverTimestamp} from 'firebase/firestore';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Refusing non-local tests');
const env=await initializeTestEnvironment({projectId:'demo-tld-keeper-security',firestore:{rules:readFileSync(new URL('../FIRESTORE-RULES-V3.txt',import.meta.url),'utf8')}});
const d=(uid,email,verified=true)=>env.authenticatedContext(uid,{email,email_verified:verified}).firestore();
const c=d('commissioner','c@example.com'),a=d('new-owner','a@example.com'),b=d('wrong-owner','wrong@example.com'),u=d('unverified','a@example.com',false),again=d('other-owner','a@example.com');
const invite=db=>doc(db,'teamInvites','Balls Deep'),owner=(db,id)=>doc(db,'owners',id);
const claim=(db,uid,teamId='Balls Deep',role='owner')=>{const w=writeBatch(db);w.set(owner(db,uid),{role,teamId});w.update(invite(db),{claimedBy:uid,claimedAt:serverTimestamp()});return w.commit();};
let n=0;
async function check(label,fn){await fn();console.log('PASS',label);n++;}
try{
await env.withSecurityRulesDisabled(async x=>{await setDoc(owner(x.firestore(),'commissioner'),{role:'commissioner',teamId:'Tailgate Smoke'});await setDoc(invite(x.firestore()),{teamId:'Balls Deep',email:'a@example.com',claimedBy:null,claimedAt:null,createdAt:serverTimestamp()});});
await check('unauthorized cannot read invite',async()=>{await assertFails(getDoc(invite(b)));await assertFails(getDoc(invite(u)));await assertSucceeds(getDoc(invite(a)));});
await check('uninvited cannot self-assign',async()=>{await assertFails(setDoc(owner(b,'wrong-owner'),{role:'owner',teamId:'Balls Deep'}));await assertFails(setDoc(owner(a,'new-owner'),{role:'owner',teamId:'Balls Deep'}));});
await check('claim requires verified exact email',async()=>{await assertFails(claim(b,'wrong-owner'));await assertFails(claim(u,'unverified'));});
await check('claim cannot elevate role or change team',async()=>{await assertFails(claim(a,'new-owner','Balls Deep','commissioner'));await assertFails(claim(a,'new-owner','Orange Crush','owner'));});
await check('invited owner claims both documents atomically',async()=>{await assertSucceeds(claim(a,'new-owner'));assert.equal((await getDoc(owner(a,'new-owner'))).data().teamId,'Balls Deep');assert.equal((await getDoc(invite(c))).data().claimedBy,'new-owner');});
await check('replayed link and role mutation denied',async()=>{await assertFails(claim(again,'other-owner'));await assertFails(updateDoc(owner(a,'new-owner'),{role:'commissioner'}));});
await check('commissioner can create invites; unassigned user cannot',async()=>{await assertSucceeds(setDoc(doc(c,'teamInvites','Asa'),{teamId:'Asa',email:'asa@example.com',claimedBy:null,claimedAt:null,createdAt:serverTimestamp()}));await assertFails(setDoc(doc(b,'teamInvites','Asa'),{teamId:'Asa',email:'wrong@example.com',claimedBy:null,claimedAt:null}));});
console.log('PASS',n,'secure invitation scenarios');
}catch(e){console.error('FAIL',e);process.exitCode=1;}finally{await env.cleanup();}
