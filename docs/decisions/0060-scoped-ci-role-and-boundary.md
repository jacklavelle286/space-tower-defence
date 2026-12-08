# 0060. The CI role scoped, with a permissions boundary on every role it makes
Status: Accepted (Phase 69 gate, owner 2026-12-08) · Date: 2026-12-07

Context: the release pipeline's role (`space-tower-defence-prod-github-oidc`) has had `AdministratorAccess` since
Phase 0 [VERIFIED infrastructure/envs/prod.tfvars.json before Phase 69]. Plan H.5 B-4 and H.5.1 outline a scoped
policy and warn that, without a permissions boundary, a role allowed to create roles and write their policies can make
an administrator role and pass it to a Lambda. The shared module `terraform-bootstrap` v1.0.0 already accepts
`role_inline_policy_json` [VERIFIED modules/bootstrap/main.tf:77-83 at v1.0.0], so the module needs no new version.

Decision [CONFIRMED by owner, 2026-12-08]:
1. The CI role gets one inline policy (`infrastructure/bootstrap/ci_policy.tf`) and no managed policy
   (`role_policy_arns: []`). It allows reads (Describe, Get, List) on the services the main stack uses; the state
   objects; the artefacts bucket's objects; the stack's buckets, tables, functions, queues, topics, secret and
   parameters by name; the services whose ARNs carry IDs (CloudFront, ACM, Cognito, API Gateway, CloudWatch, Logs,
   Backup, Budgets) within the account; `iam:CreateServiceLinkedRole` for API Gateway, the CloudFront logger and
   Backup only. Checked against the role's 90-day CloudTrail history, IAM's simulator and Access Analyzer
   ([phase-69-ci-role.md](../validation/phase-69-ci-role.md)).
2. Explicit denies, which no allow overrides: changing or deleting the state and artefacts buckets' settings or
   object versions; deleting artefacts; `dynamodb:DeleteTable` and `DeleteBackup`; `cognito-idp:DeleteUserPool`;
   `backup:DeleteBackupVault` and `DeleteRecoveryPoint`; `secretsmanager:GetSecretValue`; any change to the CI role,
   the OIDC provider or any managed policy; IAM users and keys; attaching AdministratorAccess, PowerUserAccess or
   IAMFullAccess.
3. A permissions boundary, `space-tower-defence-prod-role-boundary`, a managed policy in the bootstrap root: it
   allows everything except IAM, the state bucket, the two buckets' settings and the denied deletes. The CI role may
   create or change a role named `space-tower-defence-prod-*` only while it carries that boundary, and may pass it
   only to Lambda and Backup.
4. The main stack's eight roles (seven Lambda roles, the Backup role) name the boundary. This is the one main-stack
   change in Phase 69; the module input is required, so a new role cannot leave it out.
5. Order: the owner's bootstrap apply first (it creates the boundary and swaps the policy); then a release, which
   puts the boundary on the existing roles. A release of this commit before the bootstrap apply would fail at the
   roles, because the boundary would not exist yet.

Alternatives:
- `ReadOnlyAccess` for the reads: shorter, but it can read table items and S3 objects in every bucket.
- No boundary, IAM limited by role name only: H.5.1's caveat stands (a pipeline compromise reaches administrator).
- Scoping every service by name: CloudFront, Cognito, ACM and Backup ARNs carry IDs, so it would mean tracking IDs
  in the bootstrap root after each change.

Consequences:
- A pipeline compromise can still change or break the application (that is its job), but cannot read secrets, delete
  the data or its backups, touch the state, or reach IAM beyond the bounded roles.
- A new AWS service in the main stack needs a line in `ci_policy.tf` and an owner bootstrap apply first.
- Rollback if a release fails for a missing permission: put AdministratorAccess back in `role_policy_arns`, bootstrap
  apply, release; then add the missing action.
