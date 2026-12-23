# MediAdmin AI Security Specification

## Data Invariants
1. **Verified Staff Identity**: Every read and write operation requires an authenticated Firebase user with `request.auth.token.email_verified == true`.
2. **Ownership & Admin RBAC**: Staff records (`patients`, `appointments`, `billing_inquiries`, `documents`, `approvals`, `ai_evals`, `audit_logs`) carry an immutable `createdBy` UID matching the creator. Non-admin users can only read, list, create, and update records where `createdBy == request.auth.uid`; verified admins (documented in `/admins/{uid}` or bootstrap email `charishma1215@gmail.com`) may oversee clinic-wide records.
3. **Immutable Audit Trail**: Documents inside `/audit_logs/{logId}` are strictly append-only (`allow update, delete: if false;`).
4. **No Self-Privilege Escalation**: Creating `/staff_profiles/{userId}` restricts non-admins to role `'coordinator'` (never `'admin'`). Updating `role` is restricted exclusively to `isAdmin()`.
5. **Terminal State Locking**: Completed/cancelled appointments, resolved billing inquiries, approved/rejected documents, and decided approval items cannot be overwritten by non-admins.
6. **Strict Schema & Bounds**: Every string and list field enforces explicit `.size()` boundaries; document IDs match `^[a-zA-Z0-9_\-]+$`; `createdAt` and `updatedAt` must match `request.time`.

## The Dirty Dozen Adversarial Payloads
1. **Unverified Admin Spoof**: Token has `email: "charishma1215@gmail.com"`, `email_verified: false` reading `/patients` -> `PERMISSION_DENIED`.
2. **Cross-Tenant List Scraping**: Authenticated user B runs unbounded `list` on `/patients` -> `PERMISSION_DENIED` unless filtered by `where('createdBy', '==', uid)`.
3. **Shadow Field Injection**: Create patient containing undeclared `isVip: true` -> `PERMISSION_DENIED` via `keys().hasOnly(...)`.
4. **Identity Spoofing on Create**: User A creates `/appointments` with `createdBy: "user-b-uid"` -> `PERMISSION_DENIED`.
5. **Role Self-Elevation**: Non-admin user creates or updates `/staff_profiles/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Creating `/patients/` with 200-char or special-char ID `bad/../id!` -> `PERMISSION_DENIED` via `isValidId()`.
7. **Timestamp Forgery**: Create `/patients` with client-supplied `createdAt` in 2020 -> `PERMISSION_DENIED` via `incoming().createdAt == request.time`.
8. **Value Poisoning on Update**: Update `/approvals/{id}` setting `aiDraft` to a 10KB string -> `PERMISSION_DENIED` via `isValidApproval()`.
9. **Terminal State Bypass**: Non-admin updates `/approvals/{id}` after `status` is `'approved'` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Any user attempts `update` or `delete` on `/audit_logs/{id}` -> `PERMISSION_DENIED`.
11. **Oversized Array Injection**: Create `/documents` with `missingFields` containing 25 entries -> `PERMISSION_DENIED` via `.size() <= 10`.
12. **Blanket Read on Staff PII**: Non-admin user attempts `get` on `/staff_profiles/{otherUid}` -> `PERMISSION_DENIED`.
