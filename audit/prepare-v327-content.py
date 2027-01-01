from pathlib import Path
import hashlib
p=Path('audit-work/FIRESTORE-RULES-V3.txt')
s=p.read_text(encoding='utf-8')
assert hashlib.sha256(s.encode()).hexdigest() == '7e8c0d610ce090da49aca5970797c9d48bfb756e6d53f4ef9bc349df514faf9a', 'Not starting from exact V3.26 rules'
needle='    // No other collections are exposed.\n'
insert='''    // Public league pages: visible to visitors, editable ONLY by the commissioner.
    // These collections never store owner contact information or private conversations.
    match /leagueContent/links {
      allow get: if true;
      allow list: if false;
      allow create, update: if commissioner() &&
        request.resource.data.keys().hasAll(['yahooUrl','xUrl','streamUrl','extraLinks','updatedBy','updatedAt']) &&
        request.resource.data.keys().hasOnly(['yahooUrl','xUrl','streamUrl','extraLinks','updatedBy','updatedAt']) &&
        request.resource.data.yahooUrl is string && request.resource.data.yahooUrl.size() <= 500 &&
        request.resource.data.xUrl is string && request.resource.data.xUrl.size() <= 500 &&
        request.resource.data.streamUrl is string && request.resource.data.streamUrl.size() <= 500 &&
        request.resource.data.extraLinks is string && request.resource.data.extraLinks.size() <= 2000 &&
        request.resource.data.updatedBy == request.auth.uid &&
        request.resource.data.updatedAt == request.time;
      allow delete: if false;
    }
    match /leagueContent/bylaws {
      allow get: if true;
      allow list: if false;
      allow create, update: if commissioner() &&
        request.resource.data.keys().hasAll(['text','updatedBy','updatedAt']) &&
        request.resource.data.keys().hasOnly(['text','updatedBy','updatedAt']) &&
        request.resource.data.text is string &&
        request.resource.data.text.size() >= 100 && request.resource.data.text.size() <= 100000 &&
        request.resource.data.updatedBy == request.auth.uid &&
        request.resource.data.updatedAt == request.time;
      allow delete: if false;
    }
'''
assert s.count(needle)==1
s=s.replace(needle,insert+needle)
p.write_text(s,encoding='utf-8')
digest=hashlib.sha256(s.encode()).hexdigest()
assert digest=='b900c49c54dd1f2d4700f5bfb4670b92fc7381723c63fb2bd7b8d733817d84db',f'Unexpected rules checksum: {digest}'
print('PASS: exact V3.27 staging Firestore rules integrated')
