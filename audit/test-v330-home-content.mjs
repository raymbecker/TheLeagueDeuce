import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,getDocs,setDoc,deleteDoc,collection,serverTimestamp} from 'firebase/firestore';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')) throw Error('Local demo emulator required');
const env=await initializeTestEnvironment({projectId:'demo-tld-keeper-security',firestore:{rules:readFileSync(new URL('../FIRESTORE-RULES-V3.txt',import.meta.url),'utf8')}});
const cm=env.authenticatedContext('commissioner').firestore();
const ow=env.authenticatedContext('regular-owner').firestore();
const guest=env.unauthenticatedContext().firestore();
const path=(db,key)=>doc(db,'leagueContent',key);
const home={headline:'Commissioner Update',message:'Offseason test update',imageUrl:'',imageData:'',videoUrl:'',updatedBy:'commissioner',updatedAt:serverTimestamp()};
const badges={ids:['player-1','player-2'],updatedBy:'commissioner',updatedAt:serverTimestamp()};
let num=0;
async function check(label,fn){await fn();console.log('PASS',label);num++;}
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await setDoc(doc(db,'owners','commissioner'),{role:'commissioner',teamId:'Tailgate Smoke'});
  await setDoc(doc(db,'owners','regular-owner'),{role:'owner',teamId:'Asa'});
 });
 await check('public reads permitted; unauthorized lists denied',async()=>{
  await assertSucceeds(getDoc(path(guest,'home')));
  await assertSucceeds(getDoc(path(guest,'keeperConfirmations')));
  await assertFails(getDocs(collection(guest,'leagueContent')));
 });
 await check('only commissioner publishes home announcements',async()=>{
  await assertFails(setDoc(path(ow,'home'),{...home,updatedBy:'regular-owner'}));
  await assertFails(setDoc(path(guest,'home'),home));
  await assertSucceeds(setDoc(path(cm,'home'),home));
 });
 await check('invalid media protocol, document schema and impersonation blocked',async()=>{
  await assertFails(setDoc(path(cm,'home'),{...home,imageUrl:'javascript:alert(1)'}));
  await assertFails(setDoc(path(cm,'home'),{...home,imageData:'data:text/html;base64,abcd'}));
  await assertFails(setDoc(path(cm,'home'),{...home,updatedBy:'regular-owner'}));
  await assertFails(setDoc(path(cm,'home'),{...home,privateEmail:'secret@example.com'}));
 });
 await check('bounded JPEG picture data and YouTube HTTPS URL permitted',async()=>{
  await assertSucceeds(setDoc(path(cm,'home'),{...home,imageData:'data:image/jpeg;base64,AA==',videoUrl:'https://www.youtube.com/watch?v=abcdefghijk'}));
  assert.equal((await getDoc(path(guest,'home'))).data().headline,home.headline);
  await assertFails(setDoc(path(cm,'home'),{...home,imageData:'A'.repeat(345001)}));
 });
 await check('only commissioner publishes confirmed K badges',async()=>{
  await assertFails(setDoc(path(ow,'keeperConfirmations'),{...badges,updatedBy:'regular-owner'}));
  await assertSucceeds(setDoc(path(cm,'keeperConfirmations'),badges));
  assert.deepEqual((await getDoc(path(guest,'keeperConfirmations'))).data().ids,badges.ids);
 });
 await check('duplicate keeper IDs or too many badges rejected',async()=>{
  await assertFails(setDoc(path(cm,'keeperConfirmations'),{...badges,ids:['dup','dup']}));
  await assertFails(setDoc(path(cm,'keeperConfirmations'),{...badges,ids:Array.from({length:73},(_,i)=>'id-'+i)}));
 });
 await check('public cannot delete, commissioner cannot delete',async()=>{
  await assertFails(deleteDoc(path(guest,'home')));
  await assertFails(deleteDoc(path(cm,'home')));
  await assertFails(deleteDoc(path(cm,'keeperConfirmations')));
 });
 console.log('PASS:',num,'V3.30 Firestore security scenarios');
}catch(e){console.error('FAIL',e);process.exitCode=1;}finally{await env.cleanup();}
