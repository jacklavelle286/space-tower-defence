# Phase 69: the scoped CI role

[build-phases.md Phase 69](../build-phases.md#phase-69--scoped-ci-role) ·
[ADR-0060](../decisions/0060-scoped-ci-role-and-boundary.md) · policy:
[ci_policy.tf](../../infrastructure/bootstrap/ci_policy.tf)

## Before the bootstrap apply: the policy against the role's history (2026-12-07)

`tools/iam/check_ci_policy.py`, read-only (the `space-tower-defence-readonly` profile), on the two documents rendered
offline from `ci_policy.tf`: the CI policy, 5,731 of IAM's 10,240 characters (18 statements), and the boundary, 849
characters (5 statements).

| Check | Result |
|---|---|
| CloudTrail, 90 days, eu-west-2 and us-east-1: every call the CI role made | 22,299 events, 162 distinct actions. 149 match an allow and no deny; the 13 others are below, each explained |
| IAM policy simulator, the CI policy: 42 cases (allowed, explicit deny, implicit deny) | All 42 as expected |
| IAM policy simulator, the boundary: 5 cases | All 5 as expected |
| Access Analyzer `validate-policy`, both documents | 0 findings |

**The 13 flagged actions.** The history check matches actions only, not resources or conditions.

| Action (calls) | What the history shows | Under the new policy |
|---|---|---|
| `kms:Decrypt` (1,687), `kms:Encrypt` (18), `kms:CreateGrant` (6) | Made by Lambda, SSM, Backup and ACM on the role's behalf, all with AWS-managed keys (`aws/lambda`, `aws/ssm`, `aws/backup`, `aws/acm`) | Fine without an IAM allow: each key's policy grants these calls to any principal in the account through that service (`kms:CallerAccount` and `kms:ViaService`) [VERIFIED `kms get-key-policy`, 2026-12-07] |
| `s3:PutBucket*`, 7 kinds (28) | The player, admin, audio and pictures buckets, when they were made (15 to 17 Nov) | Allowed: `AppBuckets`. The deny covers only the state and artefacts buckets (simulator: `PutBucketPolicy` and `PutBucketVersioning` on the player bucket allowed, on state and artefacts denied) |
| `iam:AttachRolePolicy` (2) | The two AWS Backup service-role policies on the Backup role | Allowed while the role carries the boundary (simulator); only AdministratorAccess, PowerUserAccess and IAMFullAccess are denied |
| `cognito-idp:DeleteUserPool` (2) | Two spike pools, 15 Nov | Denied on purpose (ADR-0060): no pool is deleted by the pipeline now |
| `s3:DeleteBucket` (1) | A Phase 0 test bucket, 14 Nov, from the deleted interim workflow | Not allowed (no workflow makes test buckets now; `oidc-smoke.yml` calls only `sts get-caller-identity`) |

**Found and fixed by this check:** `iam:CreateServiceLinkedRole`. The pipeline made the API Gateway, CloudFront
logger and Backup service-linked roles, and API Gateway asked again for one that already existed. The policy now allows
that one action for those three services only (`ServiceLinkedRoles`).

**Calls CloudTrail does not list** (S3 objects, DynamoDB items, Lambda invokes): the workflows' own AWS calls are
`sts get-caller-identity`, `s3api` head/get/list/put on the state and artefacts buckets, `lambda wait` and
`get-function-configuration`, and `cloudfront create-invalidation` and `wait`. The simulator covers the S3 ones. No
workflow or release script touches DynamoDB items (`scripts/seed_content.py` does, but it is owner-run with a
profile, not in the pipeline).

## After the bootstrap apply

To be filled at the gate:

| Step | Result |
|---|---|
| Owner's bootstrap plan: expected 2 to add (`aws_iam_policy.role_boundary` and the CI role's inline policy), 1 to destroy (the AdministratorAccess attachment), nothing replaced | |
| Owner's bootstrap apply | |
| The check again, on the live documents | |
| Release with the scoped role: its plan updates the eight roles in place (the boundary), nothing else | |
| `simulate-principal-policy`, `dynamodb:DeleteTable` on both tables | |
