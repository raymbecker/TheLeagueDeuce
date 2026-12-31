#!/usr/bin/env python3
"""Reconstruct V3.22 keeper Firestore rules tests from synthetic V3.15 audit kit.
Never reads credentials, real roster exports, or production data.
"""
from pathlib import Path
root = Path(__file__).resolve().parents[2]
rules_path = root / 'FIRESTORE-RULES-V3.txt'
test_path = root / 'tests/firestore-emulator-security.mjs'
assert rules_path.exists() and test_path.exists(), 'Missing synthetic isolated test suite'

def replace_once(data, old, new, label):
    assert data.count(old) == 1, f'Unexpected {label} source; refusing to rewrite'
    return data.replace(old, new, 1)

rules = rules_path.read_text(encoding='utf-8')
if "'Hi’yon the Hog'" in rules:
    rules = replace_once(rules, "'Hi’yon the Hog'", '"Hi’yon the Hog"', 'team name quoting')
else:
    assert rules.count('"Hi’yon the Hog"') == 1
for name in ('Players','Picks'):
    a,b='o.send'+name,'o.get'+name
    old=f'({a} + {b}).toSet().size() == {a}.size() + {b}.size()'
    new=f'{a}.toSet().intersection({b}.toSet()).size() == 0'
    if old in rules:
        rules=replace_once(rules,old,new,f'{name} set compatibility')
    else:
        assert rules.count(new) == 1
rules = replace_once(rules, '''    function keeperWindowOpen() {
      return exists(seasonPath()) &&
        get(seasonPath()).data.keeperOpen == true &&
        (get(seasonPath()).data.keeperDeadline == null ||
         request.time < get(seasonPath()).data.keeperDeadline);
    }''', '''    function keeperSalariesVerified() {
      return exists(seasonPath()) && get(seasonPath()).data.keeperValuesVerified == true;
    }
    function keeperWindowOpen() {
      return exists(seasonPath()) &&
        get(seasonPath()).data.keeperOpen == true &&
        get(seasonPath()).data.keeperValuesVerified == true &&
        get(seasonPath()).data.keeperDeadline is timestamp &&
        request.time < get(seasonPath()).data.keeperDeadline;
    }''', 'keeper deadline policy')
rules = replace_once(rules, '''      allow create, update: if
        (commissioner() || (ownsTeam(teamId) && keeperWindowOpen())) &&
        validSubmission(teamId);''', '''      allow create, update: if
        keeperSalariesVerified() &&
        (commissioner() || (ownsTeam(teamId) && keeperWindowOpen())) &&
        validSubmission(teamId);''', 'verified submission policy')
rules_path.write_text(rules,encoding='utf-8')

tests = test_path.read_text(encoding='utf-8')
tests = replace_once(tests,'serverTimestamp, writeBatch}', 'serverTimestamp, writeBatch, Timestamp}', 'Timestamp import')
tests = replace_once(tests,'keeperOpen:true,keeperDeadline:null,tradingOpen:true,season:2027',
 "keeperOpen:true,keeperValuesVerified:true,keeperDeadline:Timestamp.fromDate(new Date('2027-12-31T23:59:00Z')),tradingOpen:true,season:2027", 'verified fixture')
new_tests = '''  test('Unverified salaries block BOTH owner and commissioner keeper writes',async()=>{
    const updated={teamId:'Asa',submitted:true,updatedAt:now(),picks:{QB:'p3',RB:'p1',WR:null,TE:null,DEF:null,K:null}};
    await env.withSecurityRulesDisabled(async ctx=>{
      await updateDoc(ref(ctx.firestore(),'settings/2027'),{keeperValuesVerified:false});
    });
    try {
      await assertFails(setDoc(ref(a,'keeperSelections/Asa'),updated));
      await assertFails(setDoc(ref(c,'keeperSelections/Asa'),updated));
    } finally {
      await env.withSecurityRulesDisabled(async ctx=>{
        await updateDoc(ref(ctx.firestore(),'settings/2027'),{keeperValuesVerified:true});
      });
    }
    await assertSucceeds(setDoc(ref(a,'keeperSelections/Asa'),updated));
  });
  test('Closed, expired and missing-deadline keeper windows block owners',async()=>{
    const updated={teamId:'Asa',submitted:true,updatedAt:now(),picks:{QB:'p3',RB:'p1',WR:null,TE:null,DEF:null,K:null}};
    const change=async fields=>env.withSecurityRulesDisabled(async ctx=>{
      await updateDoc(ref(ctx.firestore(),'settings/2027'),fields);
    });
    try {
      await change({keeperOpen:false});
      await assertFails(setDoc(ref(a,'keeperSelections/Asa'),updated));
      await assertSucceeds(getDoc(ref(a,'keeperSelections/Asa')));
      await change({keeperOpen:true,keeperDeadline:Timestamp.fromDate(new Date('2026-01-01T00:00:00Z'))});
      await assertFails(setDoc(ref(a,'keeperSelections/Asa'),updated));
      await change({keeperDeadline:null});
      await assertFails(setDoc(ref(a,'keeperSelections/Asa'),updated));
      await assertSucceeds(setDoc(ref(c,'keeperSelections/Asa'),updated));
    } finally {
      await change({keeperOpen:true,keeperDeadline:Timestamp.fromDate(new Date('2027-12-31T23:59:00Z'))});
    }
    await assertSucceeds(setDoc(ref(a,'keeperSelections/Asa'),updated));
  });
'''
tests = replace_once(tests,"  test('League chat allows member posts but not unauthorized edits',async()=>{",
                     new_tests+"  test('League chat allows member posts but not unauthorized edits',async()=>{",
                     'keeper test insertion')
test_path.write_text(tests,encoding='utf-8')
assert tests.count("  test('")==17, 'Expected 17 isolated tests'
print('Prepared exact V3.22 keeper rules and 17 demo-only authorization scenarios')
