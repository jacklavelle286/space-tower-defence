# The CI role's scoped policy and the permissions boundary (Phase 69, plan H.5 B-4 and H.5.1, ADR-0060).
#
# Until Phase 69 the CI role had AdministratorAccess (prod.tfvars.json role_policy_arns). It now has one inline policy,
# passed to the terraform-bootstrap module's role_inline_policy_json (the module already takes it at v1.0.0):
#   - reads (Describe, Get, List) on the services the main stack uses, never table items or secret values;
#   - the main stack's state objects, and the artefacts bucket's objects;
#   - management of the main stack's resources, by name where the ARN carries one (space-tower-defence-prod-*,
#     <account>-<region>-prod-*-bucket), otherwise within the account;
#   - IAM roles named space-tower-defence-prod-* only, and only while they carry the boundary below;
#   - explicit denies on what a release must never do (H.5.1), which no allow can override.
#
# The boundary (H.5.1 "escalation caveat"): a role the CI may create or change must carry this managed policy as its
# permissions boundary, so it can never do more than the boundary allows, whatever policy CI writes on it. The boundary
# allows everything except IAM, the state and artefacts buckets' settings, and the denied deletes. It lives here, not in
# the main stack, so the CI role cannot change it; the main stack's roles name it (infrastructure/main/locals.tf).

locals {
  account_id  = data.aws_caller_identity.current.account_id
  name_prefix = "${var.project}-${var.environment}"

  # The CI role (the module's default name) and the boundary's name and ARN.
  ci_role_name      = "${local.name_prefix}-github-oidc"
  boundary_name     = "${local.name_prefix}-role-boundary"
  boundary_arn      = "arn:aws:iam::${local.account_id}:policy/${local.boundary_name}"
  app_role_arns     = "arn:aws:iam::${local.account_id}:role/${local.name_prefix}-*"
  app_bucket_arns   = "arn:aws:s3:::${local.account_id}-${var.region}-${var.environment}-*-bucket"
  state_bucket_arn  = "arn:aws:s3:::${local.state_bucket}"
  artifacts_arn     = "arn:aws:s3:::${local.artifacts_bucket}"
  protected_buckets = [local.state_bucket_arn, local.artifacts_arn]
}

# ---------------------------------------------------------------------------------------------------------------------
# The boundary on every role the main stack makes (the Lambda roles and the Backup role).
# ---------------------------------------------------------------------------------------------------------------------

data "aws_iam_policy_document" "role_boundary" {
  statement {
    sid       = "UpToTheRolesOwnPolicies"
    actions   = ["*"]
    resources = ["*"]
  }

  # No IAM at all: a role inside the boundary can never make or change a role, a user or a policy.
  statement {
    sid       = "NoIam"
    effect    = "Deny"
    actions   = ["iam:*", "organizations:*", "account:*"]
    resources = ["*"]
  }

  statement {
    sid    = "NoStateOrArtefactsSettings"
    effect = "Deny"
    actions = [
      "s3:DeleteBucket*",
      "s3:PutBucket*",
      "s3:PutLifecycleConfiguration",
      "s3:PutEncryptionConfiguration",
      "s3:DeleteObjectVersion",
    ]
    resources = local.protected_buckets
  }

  statement {
    sid       = "NoStateObjects"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [local.state_bucket_arn, "${local.state_bucket_arn}/*"]
  }

  statement {
    sid    = "NoDataDeletes"
    effect = "Deny"
    actions = [
      "dynamodb:DeleteTable",
      "cognito-idp:DeleteUserPool",
      "backup:DeleteBackupVault",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_policy" "role_boundary" {
  name        = local.boundary_name
  description = "Permissions boundary on every role the release pipeline makes (Phase 69, ADR-0060)"
  policy      = data.aws_iam_policy_document.role_boundary.minified_json
  tags        = var.extra_tags
}

# ---------------------------------------------------------------------------------------------------------------------
# The CI role's inline policy.
# ---------------------------------------------------------------------------------------------------------------------

data "aws_iam_policy_document" "ci" {
  # Plan and refresh read every resource the main stack has. Describe/Get/List only: no dynamodb:Get* (items), no
  # secretsmanager:GetSecretValue. ssm:GetParameter is needed: Terraform reads back the parameters it writes.
  statement {
    sid = "Read"
    actions = [
      "acm:Describe*", "acm:Get*", "acm:List*",
      "apigateway:GET",
      "backup:Describe*", "backup:Get*", "backup:List*",
      "budgets:ViewBudget", "budgets:ListTagsForResource",
      "cloudfront:Describe*", "cloudfront:Get*", "cloudfront:List*",
      "cloudwatch:Describe*", "cloudwatch:Get*", "cloudwatch:List*",
      "cognito-idp:Describe*", "cognito-idp:Get*", "cognito-idp:List*", "cognito-idp:AdminGetUser", "cognito-idp:AdminListGroupsForUser",
      "dynamodb:Describe*", "dynamodb:List*",
      "iam:Get*", "iam:List*",
      "kms:DescribeKey", "kms:ListAliases",
      "lambda:Get*", "lambda:List*",
      "logs:Describe*", "logs:List*",
      "s3:GetBucket*", "s3:GetAccelerateConfiguration", "s3:GetEncryptionConfiguration", "s3:GetLifecycleConfiguration",
      "s3:GetReplicationConfiguration", "s3:ListAllMyBuckets",
      "secretsmanager:DescribeSecret", "secretsmanager:GetResourcePolicy", "secretsmanager:ListSecrets", "secretsmanager:ListSecretVersionIds",
      "sns:Get*", "sns:List*",
      "sqs:Get*", "sqs:List*",
      "ssm:DescribeParameters", "ssm:GetParameter", "ssm:GetParameters", "ssm:ListTagsForResource",
      "sts:GetCallerIdentity",
    ]
    resources = ["*"]
  }

  # The main stack's state (S3 native locking: the .tflock object is written and deleted each run).
  statement {
    sid       = "StateList"
    actions   = ["s3:ListBucket"]
    resources = [local.state_bucket_arn]
  }
  statement {
    sid       = "StateObject"
    actions   = ["s3:GetObject", "s3:PutObject"]
    resources = ["${local.state_bucket_arn}/main/terraform.tfstate"]
  }
  statement {
    sid       = "StateLock"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${local.state_bucket_arn}/main/terraform.tfstate.tflock"]
  }

  # The application buckets (sites, audio, pictures) and the artefacts bucket's objects. The denies below keep the
  # artefacts bucket's settings and versions out of reach.
  statement {
    sid       = "AppBuckets"
    actions   = ["s3:*"]
    resources = [local.app_bucket_arns, "${local.app_bucket_arns}/*"]
  }

  # The tables: managed, never read. No item actions, so the pipeline cannot read a child's profile or progress.
  statement {
    sid = "Tables"
    actions = [
      "dynamodb:CreateTable", "dynamodb:UpdateTable", "dynamodb:UpdateTimeToLive", "dynamodb:UpdateContinuousBackups",
      "dynamodb:UpdateContributorInsights", "dynamodb:TagResource", "dynamodb:UntagResource",
      "dynamodb:PutResourcePolicy", "dynamodb:DeleteResourcePolicy",
    ]
    resources = ["arn:aws:dynamodb:*:${local.account_id}:table/${local.name_prefix}-*"]
  }

  # Named resources: the ARN carries the space-tower-defence-prod prefix (functions add the Region to it).
  statement {
    sid = "NamedResources"
    actions = [
      "lambda:*",
      "sqs:*",
      "sns:*",
      "secretsmanager:*",
      "ssm:*",
    ]
    resources = [
      "arn:aws:lambda:*:${local.account_id}:function:${local.name_prefix}-*",
      "arn:aws:sqs:*:${local.account_id}:${local.name_prefix}-*",
      "arn:aws:sns:*:${local.account_id}:${local.name_prefix}-*",
      "arn:aws:secretsmanager:*:${local.account_id}:secret:${local.name_prefix}-*",
      "arn:aws:ssm:*:${local.account_id}:parameter/${var.project}/${var.environment}/*",
      "arn:aws:ssm:*:${local.account_id}:parameter/${local.name_prefix}/*",
    ]
  }

  # Services whose ARNs carry an ID, not our name (or that act on the account): managed within this account. The
  # destructive actions among them are denied below.
  statement {
    sid = "AccountServices"
    actions = [
      "acm:*",
      "apigateway:*",
      "backup:*",
      "backup-storage:MountCapsule",
      "budgets:*",
      "cloudfront:*",
      "cloudwatch:*",
      "cognito-idp:*",
      "lambda:CreateEventSourceMapping", "lambda:DeleteEventSourceMapping", "lambda:UpdateEventSourceMapping",
      "lambda:GetEventSourceMapping", "lambda:TagResource", "lambda:UntagResource",
      "logs:*",
    ]
    resources = ["*"]
  }

  # IAM: only the stack's own roles, and only with the boundary on them. CreateRole and PutRolePermissionsBoundary
  # must name the boundary; the other writes need the role to carry it already.
  statement {
    sid       = "RolesWithTheBoundary"
    actions   = ["iam:CreateRole", "iam:PutRolePermissionsBoundary", "iam:PutRolePolicy", "iam:DeleteRolePolicy", "iam:AttachRolePolicy", "iam:DetachRolePolicy"]
    resources = [local.app_role_arns]
    condition {
      test     = "StringEquals"
      variable = "iam:PermissionsBoundary"
      values   = [local.boundary_arn]
    }
  }
  statement {
    sid       = "RoleUpkeep"
    actions   = ["iam:DeleteRole", "iam:UpdateRole", "iam:UpdateRoleDescription", "iam:UpdateAssumeRolePolicy", "iam:TagRole", "iam:UntagRole"]
    resources = [local.app_role_arns]
  }
  statement {
    sid       = "PassOwnRolesToLambdaAndBackup"
    actions   = ["iam:PassRole"]
    resources = [local.app_role_arns]
    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["lambda.amazonaws.com", "backup.amazonaws.com"]
    }
  }
  # The service-linked roles the stack's services make on first use, and that API Gateway asks for again when it
  # creates a domain (CloudTrail, 2026-11-15 to 11-17). They exist now; the call must still not be refused.
  statement {
    sid       = "ServiceLinkedRoles"
    actions   = ["iam:CreateServiceLinkedRole"]
    resources = ["arn:aws:iam::${local.account_id}:role/aws-service-role/*"]
    condition {
      test     = "StringEquals"
      variable = "iam:AWSServiceName"
      values   = ["ops.apigateway.amazonaws.com", "logger.cloudfront.amazonaws.com", "backup.amazonaws.com"]
    }
  }

  # ---- Explicit denies (H.5.1): an allow above never overrides these. ----

  statement {
    sid    = "DenyStateAndArtefactsSettings"
    effect = "Deny"
    actions = [
      "s3:DeleteBucket*",
      "s3:PutBucket*",
      "s3:PutLifecycleConfiguration",
      "s3:PutEncryptionConfiguration",
      "s3:DeleteObjectVersion",
    ]
    resources = local.protected_buckets
  }
  statement {
    sid       = "DenyArtefactsDeletes"
    effect    = "Deny"
    actions   = ["s3:DeleteObject"]
    resources = ["${local.artifacts_arn}/*"]
  }
  statement {
    sid    = "DenyDataDeletes"
    effect = "Deny"
    actions = [
      "dynamodb:DeleteTable",
      "dynamodb:DeleteBackup",
      "cognito-idp:DeleteUserPool",
      "backup:DeleteBackupVault",
      "backup:DeleteRecoveryPoint",
      "secretsmanager:GetSecretValue",
    ]
    resources = ["*"]
  }
  statement {
    sid    = "DenyTheCiRoleTheProviderAndTheBoundary"
    effect = "Deny"
    actions = [
      "iam:*OpenIDConnectProvider*",
      "iam:DeleteRolePermissionsBoundary",
      "iam:CreatePolicy", "iam:CreatePolicyVersion", "iam:DeletePolicy", "iam:DeletePolicyVersion", "iam:SetDefaultPolicyVersion",
      "iam:CreateUser", "iam:CreateAccessKey", "iam:CreateLoginProfile", "iam:AttachUserPolicy", "iam:PutUserPolicy",
    ]
    resources = ["*"]
  }
  statement {
    sid         = "DenyChangesToTheCiRole"
    effect      = "Deny"
    not_actions = ["iam:Get*", "iam:List*"]
    resources   = ["arn:aws:iam::${local.account_id}:role/${local.ci_role_name}"]
  }
  statement {
    sid       = "DenyBroadManagedPolicies"
    effect    = "Deny"
    actions   = ["iam:AttachRolePolicy"]
    resources = ["*"]
    condition {
      test     = "ArnLike"
      variable = "iam:PolicyARN"
      values = [
        "arn:aws:iam::aws:policy/AdministratorAccess",
        "arn:aws:iam::aws:policy/PowerUserAccess",
        "arn:aws:iam::aws:policy/IAMFullAccess",
      ]
    }
  }
}
