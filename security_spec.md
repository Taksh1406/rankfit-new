# RankFit Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{uid}` and its subcollections (`sets`, `meals`, `stepDays`, `xpEvents`, `challenges`) belongs strictly to `request.auth.uid == uid` with `request.auth.token.email_verified == true`.
2. Subcollection documents cannot be created unless their parent `/users/{uid}` document exists (Master Gate).
3. All document IDs (`uid`, `setId`, `mealId`, `date`, `eventId`, `challengeId`) match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters.
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time` on create/update respectively.
5. No unknown/ghost fields are allowed on create (`keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
6. No PII or user data is readable or listable by any user other than the owner.
7. Numeric values enforce valid physical/domain bounds (non-negative weights, positive integer reps, positive calories, non-negative integer steps, non-negative XP points).
8. `allow list` explicitly evaluates `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user profile read**: User B reads `/users/userA`.
2. **Cross-user set creation**: User B writes `/users/userA/sets/set1` with `ownerId: "userA"`.
3. **Owner spoofing**: User A creates `/users/userA/sets/set2` with `ownerId: "userB"`.
4. **Unverified email write**: User A with `email_verified: false` writes `/users/userA`.
5. **Shadow/ghost field on create**: User A creates `/users/userA` with extra field `isAdmin: true`.
6. **Shadow/ghost field on update**: User A updates `/users/userA/sets/set1` with extra field `verified: true`.
7. **Immutable ownerId change**: User A updates `/users/userA/sets/set1` changing `ownerId`.
8. **Forged client timestamp**: User A creates `/users/userA/meals/m1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
9. **ID poisoning**: User A creates `/users/userA/sets/` with a 200-character doc ID containing `$` or `:`.
10. **Negative weight / fractional reps**: User A creates `/users/userA/sets/s_bad` with `w: -10, r: 2.5`.
11. **Value poisoning on string field**: User A creates `/users/userA/meals/m_bad` with a 5,000-character `name`.
12. **Negative XP injection**: User A creates `/users/userA/xpEvents/x_bad` with `points: -50`.
