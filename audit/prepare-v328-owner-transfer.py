from pathlib import Path
import hashlib
p=Path('audit-work/FIRESTORE-RULES-V3.txt')
s=p.read_text(encoding='utf-8')
assert hashlib.sha256(s.encode()).hexdigest()=='b900c49c54dd1f2d4700f5bfb4670b92fc7381723c63fb2bd7b8d733817d84db','Expected V3.27 rules baseline'
old="""      allow delete: if false;
    }

    // V3: The public league room"""
new="""      // A commissioner may remove the OLD public directory card only in
      // the same atomic operation that suspends that account. Old private
      // profiles, private DMs and trade history are deliberately retained.
      allow delete: if commissioner() &&
        exists(ownerPath(userId)) &&
        getAfter(ownerPath(userId)).data.role == 'suspended' &&
        getAfter(ownerPath(userId)).data.teamId == resource.data.teamId;
    }

    // V3: The public league room"""
assert s.count(old)==1
s=s.replace(old,new,1)
old='    // Public league pages: visible to visitors, editable ONLY by the commissioner.'
new="""    // Audit trail for explicit franchise handovers. No client-side account
    // deletion, and no change to players, picks, keeper selections or history.
    // Only the commissioner can see the incoming email and former UID.
    match /ownerTransfers/{transferId} {
      allow get, list: if commissioner();
      allow create: if commissioner() &&
        request.resource.data.keys().hasAll(['teamId','previousUid','newEmail','createdBy','createdAt']) &&
        request.resource.data.keys().hasOnly(['teamId','previousUid','newEmail','createdBy','createdAt']) &&
        knownTeam(request.resource.data.teamId) &&
        request.resource.data.previousUid is string &&
        request.resource.data.previousUid != request.auth.uid &&
        request.resource.data.newEmail is string &&
        request.resource.data.newEmail.size() > 3 &&
        request.resource.data.newEmail.size() <= 254 &&
        request.resource.data.createdBy == request.auth.uid &&
        request.resource.data.createdAt == request.time &&
        get(ownerPath(request.resource.data.previousUid)).data.role == 'owner' &&
        get(ownerPath(request.resource.data.previousUid)).data.teamId == request.resource.data.teamId &&
        getAfter(ownerPath(request.resource.data.previousUid)).data.role == 'suspended' &&
        getAfter(ownerPath(request.resource.data.previousUid)).data.teamId == request.resource.data.teamId &&
        getAfter(invitePath(request.resource.data.teamId)).data.teamId == request.resource.data.teamId &&
        getAfter(invitePath(request.resource.data.teamId)).data.email == request.resource.data.newEmail &&
        getAfter(invitePath(request.resource.data.teamId)).data.claimedBy == null;
      allow update, delete: if false;
    }

    // Public league pages: visible to visitors, editable ONLY by the commissioner."""
assert s.count(old)==1
s=s.replace(old,new,1)
p.write_text(s,encoding='utf-8')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='369074c5f69b108fffd413083d0d551edff373088bb84a8755216a0d61acbda1','Not exact V3.28 staging rules'
print('PASS exact V3.28 transfer Firestore rules reconstructed')
