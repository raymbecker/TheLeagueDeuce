from pathlib import Path
import hashlib
p=Path('audit-work/FIRESTORE-RULES-V3.txt')
source=p.read_text(encoding='utf-8')
old="""    // Only the commissioner assigns teams and roles.
    match /owners/{userId} {
      allow get: if signedIn() && (request.auth.uid == userId || commissioner());
      allow list: if commissioner();
      allow create, update, delete: if commissioner();
    }
"""
new="""    // One invitation per team. Only verified owner email can redeem it.
    // Claim is an atomic TWO-document batch: owner record + claimed invitation.
    // Neither a guessed link nor a self-entered team ID grants league access.
    function invitePath(teamId) {
      return /databases/$(database)/documents/teamInvites/$(teamId);
    }
    function ownerPath(uid) {
      return /databases/$(database)/documents/owners/$(uid);
    }
    function verifiedInviteEmail(email) {
      return signedIn() && request.auth.token.email_verified == true &&
        request.auth.token.email == email;
    }
    function validInviteClaim(uid, teamId) {
      return uid == request.auth.uid &&
        get(invitePath(teamId)).data.teamId == teamId &&
        verifiedInviteEmail(get(invitePath(teamId)).data.email) &&
        get(invitePath(teamId)).data.claimedBy == null &&
        getAfter(invitePath(teamId)).data.claimedBy == uid &&
        getAfter(invitePath(teamId)).data.teamId == teamId &&
        getAfter(invitePath(teamId)).data.email == get(invitePath(teamId)).data.email;
    }
    match /teamInvites/{teamId} {
      allow get: if commissioner() ||
        verifiedInviteEmail(resource.data.email);
      allow list: if commissioner();
      allow create, delete: if commissioner();
      allow update: if commissioner() || (
        verifiedInviteEmail(resource.data.email) &&
        resource.data.teamId == teamId &&
        resource.data.claimedBy == null &&
        !exists(ownerPath(request.auth.uid)) &&
        request.resource.data.keys().hasOnly(['teamId','email','claimedBy','createdAt','claimedAt']) &&
        request.resource.data.diff(resource.data).affectedKeys().hasOnly(['claimedBy','claimedAt']) &&
        request.resource.data.claimedBy == request.auth.uid &&
        request.resource.data.claimedAt == request.time &&
        getAfter(ownerPath(request.auth.uid)).data.role == 'owner' &&
        getAfter(ownerPath(request.auth.uid)).data.teamId == teamId
      );
    }
    match /owners/{userId} {
      allow get: if signedIn() && (request.auth.uid == userId || commissioner());
      allow list: if commissioner();
      allow create: if commissioner() || (
        signedIn() && userId == request.auth.uid &&
        request.resource.data.keys().hasAll(['role','teamId']) &&
        request.resource.data.keys().hasOnly(['role','teamId']) &&
        request.resource.data.role == 'owner' &&
        request.resource.data.teamId is string &&
        validInviteClaim(userId, request.resource.data.teamId)
      );
      allow update, delete: if commissioner();
    }
"""
assert source.count(old)==1, 'Unexpected V3.23 base rules'
source=source.replace(old,new,1)
p.write_text(source,encoding='utf-8')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='7e8c0d610ce090da49aca5970797c9d48bfb756e6d53f4ef9bc349df514faf9a', 'Mismatch with exact V3.26 staging Firestore rules'
print('PASS: V3.26 rules byte-exact to staged build')
