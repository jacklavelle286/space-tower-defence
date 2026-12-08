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

## After the bootstrap apply (2026-12-07)

| Step | Result |
|---|---|
| Owner's bootstrap plan | 2 to add (`aws_iam_policy.role_boundary`, `module.bootstrap.aws_iam_role_policy.ci_inline[0]`), 0 to change, 1 to destroy (the AdministratorAccess attachment). OIDC provider, trust policy, state and artefacts buckets refreshed with no change. Reviewed by Claude |
| Owner's bootstrap apply | Done. The CI role has no managed policy attached and one inline policy, `space-tower-defence-prod-github-oidc-inline`; the boundary is at version v1 [VERIFIED `iam list-attached-role-policies`, `list-role-policies`, `get-policy`] |
| The check again, on the live documents | Both live documents are identical to the ones checked above. Same results: 162 actions in the history, the same 13 flagged and explained; all 47 simulator cases as expected; no Access Analyzer findings |
| `simulate-principal-policy` on the role itself (read-only, Claude) | `dynamodb:DeleteTable`: **explicitDeny** on `space-tower-defence-prod-game` and on `space-tower-defence-prod-content`. State bucket: `s3:DeleteBucket` and `s3:PutBucketPolicy` explicitDeny; `s3:GetObject` and `s3:PutObject` on `main/terraform.tfstate` allowed. The CI role itself: `iam:PutRolePolicy`, `iam:AttachRolePolicy` and `iam:UpdateAssumeRolePolicy` explicitDeny |
| Release with the scoped role (run 47940355859, `bccdc62`, 2026-12-07) | Plan: 0 to add, 8 to change, 0 to destroy; each change only adds `permissions_boundary` to one of the 8 roles. Apply, publish, smoke and record succeeded. All 8 roles carry the boundary; the CI role has none (it is scoped by its own policy) [VERIFIED `iam get-role`]. CloudTrail since 23:00 UTC: 545 calls by the CI role, none denied. No Lambda ran overnight, so the first game played after the release is the first run under the boundary |
