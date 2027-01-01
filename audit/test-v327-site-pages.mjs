import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Demo emulator required');
const env=await initializeTestEnvironment({
 projectId:'demo-tld-keeper-security',
 firestore:{rules:readFileSync(new URL('../FIRESTORE-RULES-V3.txt',import.meta.url),'utf8')}
});
const commissioner=env.authenticatedContext('cm').firestore();
const owner=env.authenticatedContext('own').firestore();
const publicDb=env.unauthenticatedContext().firestore();
const ref=(db,name)=>doc(db,'leagueContent',name);
const links={
 yahooUrl:'https://football.fantasysports.yahoo.com/league/theleaguedeuce',
 xUrl:'https://x.com/TheLeagueDeuce',streamUrl:'',
 extraLinks:'',updatedBy:'cm',updatedAt:serverTimestamp()
};
let n=0;
async function check(title,fn){await fn();console.log('PASS',title);n++;}
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await setDoc(doc(db,'owners','cm'),{role:'commissioner',teamId:'Tailgate Smoke'});
  await setDoc(doc(db,'owners','own'),{role:'owner',teamId:'Asa'});
 });
 await check('public read of league content is allowed',async()=>{
  await assertSucceeds(getDoc(ref(publicDb,'links')));
  await assertSucceeds(getDoc(ref(publicDb,'bylaws')));
 });
 await check('only commissioner can create website links',async()=>{
  await assertFails(setDoc(ref(owner,'links'),{...links,updatedBy:'own'}));
  await assertFails(setDoc(ref(publicDb,'links'),{...links,updatedBy:'cm'}));
  await assertSucceeds(setDoc(ref(commissioner,'links'),links));
 });
 await check('write must match commissioner UID and exact field schema',async()=>{
  await assertFails(setDoc(ref(commissioner,'links'),{...links,updatedBy:'own'}));
  await assertFails(setDoc(ref(commissioner,'links'),{...links,allowSelfAssign:true}));
  await assertFails(setDoc(ref(commissioner,'links'),{...links,extraLinks:'x'.repeat(2001)}));
  await assertFails(updateDoc(ref(owner,'links'),{xUrl:'https://x.com/attacker'}));
  await assertSucceeds(updateDoc(ref(commissioner,'links'),{xUrl:'https://x.com/TheLeagueDeuce',updatedAt:serverTimestamp()}));
 });
 await check('only commissioner can publish bylaws; minimum text enforced',async()=>{
  const bylawText='Original bylaws plus amendment '.repeat(10);
  await assertFails(setDoc(ref(owner,'bylaws'),{text:bylawText,updatedBy:'own',updatedAt:serverTimestamp()}));
  await assertFails(setDoc(ref(commissioner,'bylaws'),{text:'Too short',updatedBy:'cm',updatedAt:serverTimestamp()}));
  await assertSucceeds(setDoc(ref(commissioner,'bylaws'),{text:bylawText,updatedBy:'cm',updatedAt:serverTimestamp()}));
  assert.equal((await getDoc(ref(publicDb,'bylaws'))).data().text,bylawText);
 });
 await check('no public list or deletion of content',async()=>{
  await assertFails(deleteDoc(ref(owner,'links')));
  await assertFails(deleteDoc(ref(commissioner,'bylaws')));
 });
 console.log('PASS',n,'V3.27 site-content security scenarios');
}catch(e){console.error('FAIL',e);process.exitCode=1;}finally{await env.cleanup();}
