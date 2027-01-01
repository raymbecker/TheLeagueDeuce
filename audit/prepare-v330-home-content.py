from pathlib import Path
import hashlib
p=Path('audit-work/FIRESTORE-RULES-V3.txt')
s=p.read_text(encoding='utf-8')
assert hashlib.sha256(s.encode()).hexdigest()=='369074c5f69b108fffd413083d0d551edff373088bb84a8755216a0d61acbda1','Wrong V3.28 baseline'
marker='    // No other collections are exposed.\n'
assert s.count(marker)==1
insert="""    // V3.30 free-plan commissioner announcements. Photo data is tightly bounded
    // and is public material; NEVER put owner/private files in this document.
    match /leagueContent/home {
      allow get: if true;
      allow list: if false;
      allow create, update: if commissioner() &&
        request.resource.data.keys().hasAll(['headline','message','imageUrl','imageData','videoUrl','updatedBy','updatedAt']) &&
        request.resource.data.keys().hasOnly(['headline','message','imageUrl','imageData','videoUrl','updatedBy','updatedAt']) &&
        request.resource.data.headline is string &&
        request.resource.data.headline.size() > 0 && request.resource.data.headline.size() <= 100 &&
        request.resource.data.message is string && request.resource.data.message.size() <= 6000 &&
        request.resource.data.imageUrl is string && request.resource.data.imageUrl.size() <= 500 &&
        request.resource.data.imageData is string && request.resource.data.imageData.size() <= 345000 &&
        request.resource.data.videoUrl is string && request.resource.data.videoUrl.size() <= 500 &&
        request.resource.data.imageUrl.matches('^$|^https://.*$') &&
        request.resource.data.videoUrl.matches('^$|^https://.*$') &&
        request.resource.data.imageData.matches('^$|^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') &&
        request.resource.data.updatedBy == request.auth.uid &&
        request.resource.data.updatedAt == request.time;
      allow delete: if false;
    }
    // K badges are published explicitly only after official submissions are
    // final. Never expose private provisional keeper selections to owners.
    match /leagueContent/keeperConfirmations {
      allow get: if true;
      allow list: if false;
      allow create, update: if commissioner() &&
        request.resource.data.keys().hasAll(['ids','updatedBy','updatedAt']) &&
        request.resource.data.keys().hasOnly(['ids','updatedBy','updatedAt']) &&
        request.resource.data.ids is list && request.resource.data.ids.size() <= 72 &&
        request.resource.data.ids.toSet().size() == request.resource.data.ids.size() &&
        request.resource.data.updatedBy == request.auth.uid &&
        request.resource.data.updatedAt == request.time;
      allow delete: if false;
    }
"""
s=s.replace(marker,insert+marker)
p.write_text(s,encoding='utf-8')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='2116fe4f24fd17fbfd618905b1690326d5f5723ed96def87eaa448eadfdb681f','Not exact staging rules'
print('PASS: byte-exact V3.30 home/keeper-badge rules staged')
