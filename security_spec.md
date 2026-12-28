# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path under `/databases/{database}/documents` is denied for both reads and writes.
2. **Zero-PII & Redacted Invariant (`extension_log_batches`)**: Every document in `/extension_log_batches/{batchId}` MUST have `redacted == true` and `containsPii == false`, and `batchId` in the document body MUST strictly match the `{batchId}` path segment (`^[a-zA-Z0-9_\-]+$`, `4..128` chars).
3. **Append-Only Ledger**: Diagnostic log batches are strictly immutable after creation (`allow update: if false`).
4. **Volumetric & Schema Bounds**: Every string field has explicit `minLength`/`maxLength` guards matching `firebase-blueprint.json` verbatim; `entries` is bounded to `1..40` strings (`<= 600` chars each), `errorCodes` is bounded to `0..20` strings (`<= 64` chars each), and `entryCount == entries.size()`.
5. **Temporal Integrity**: `receivedAt` MUST equal `request.time` (server timestamp); client-forged timestamps are rejected.
6. **Strict Admin Moderation**: Deleting any log batch requires an authenticated, email-verified admin (`request.auth.token.email_verified == true` and either the bootstrapped owner email `mvputribgst@gmail.com` or an existing `/admins/$(request.auth.uid)` document).
7. **Admin Collection Lockout**: `/admins/{adminUid}` cannot be listed, created, updated, or deleted via client SDKs; only verified admins can read their own or admin role docs.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. **Ghost/Shadow Field Injection**: Valid batch payload + extra field `isAdmin: true` or `rawCookies: "sessionid=abc"`.
2. **Unredacted / PII Bypass**: Payload with `redacted: false` or `containsPii: true`.
3. **Path ID Poisoning**: Creating `/extension_log_batches/../../admins/evil` or a 200-char ID or mismatched `data.batchId != batchId`.
4. **Forged Timestamp**: Payload supplying a client-side `receivedAt` instead of `request.time`.
5. **Invalid Platform Enum**: Payload with `platform: "evil_script"`.
6. **Invalid SemVer Injection**: Payload with `extensionVersion: "1.0.0; DROP TABLE"`.
7. **Oversized Array (Denial of Wallet)**: Payload with `entries.size() == 41` or `entries.size() == 0` or `entryCount != entries.size()`.
8. **Type Poisoning in Array**: Payload with `entries: [12345]` or `entries: [{ nested: "obj" }]`.
9. **String Exhaustion**: Payload with `summary` length `501` chars or `pageRoute` length `300` chars.
10. **Immutable Update Tampering**: Any `update` operation on an existing `/extension_log_batches/{batchId}` (even by an admin).
11. **Unverified Admin Email Spoof on Delete**: `delete` with `email: "mvputribgst@gmail.com"` and `email_verified: false`.
12. **Privilege Escalation on `/admins`**: Authenticated user attempting `create`/`update` on `/admins/{uid}` to grant themselves admin rights.
