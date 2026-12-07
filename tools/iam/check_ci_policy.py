"""Phase 69 check of the CI role's scoped policy and the role boundary (ADR-0060). Read-only AWS calls only.

1. Every action the CI role made in CloudTrail's 90-day event history (eu-west-2 and us-east-1), matched against the
   policy's action patterns. The match ignores resources and conditions, so a DENIED line can be an action allowed on
   one resource and denied on another (bucket settings: allowed on the app buckets, denied on state and artefacts);
   docs/validation/phase-69-ci-role.md explains each flagged line. CloudTrail keeps management events only: S3
   object, DynamoDB item and Lambda invoke calls are not in it, so the simulator cases cover those.
2. IAM's policy simulator (simulate-custom-policy) on chosen (action, resource, context) cases, with the verdict each
   should get.
3. Access Analyzer validate-policy on both documents.

Inputs, the two policy documents as JSON:
  - after the bootstrap apply, the live ones:
      aws iam get-role-policy --role-name <CI role> --policy-name <name> --query PolicyDocument
      aws iam get-policy-version --policy-arn <boundary ARN> --version-id <default> --query PolicyVersion.Document
  - before it, rendered offline from infrastructure/bootstrap/ci_policy.tf (the data sources only, with the account
    ID written in and a fake-credential provider: no AWS call).

Usage: AWS_PROFILE=space-tower-defence-readonly python tools/iam/check_ci_policy.py <ci.json> <boundary.json>
(needs boto3, e.g. the api venv). Prints actions, counts and verdicts only: no event bodies, no tokens.
"""

import fnmatch
import json
import re
import sys
from collections import Counter
from pathlib import Path

import boto3
from botocore.config import Config

ACCOUNT = "263185198757"
PROFILE = "space-tower-defence-readonly"
ROLE = "space-tower-defence-prod-github-oidc"
PREFIX = "space-tower-defence-prod"
session = boto3.Session(profile_name=PROFILE)

# CloudTrail event source -> IAM action prefix, where they differ.
SOURCE = {"monitoring": "cloudwatch", "cognito-idp": "cognito-idp", "sts": "sts", "apigateway": "apigateway"}


def iam_action(source: str, name: str) -> str:
    service = source.split(".")[0]
    service = SOURCE.get(service, service)
    name = re.sub(r"20\d\d_?\d\d_?\d\d(v\d+)?$", "", name)  # lambda/cloudfront version suffixes
    if service == "apigateway":
        verb = (
            "GET"
            if name.startswith(("Get", "List"))
            else "DELETE"
            if name.startswith("Delete")
            else "PATCH"
            if name.startswith("Update")
            else "POST"
        )
        return f"apigateway:{verb}"
    if service == "s3" and name == "HeadBucket":
        return "s3:ListBucket"
    if service == "s3" and name == "HeadObject":
        return "s3:GetObject"
    return f"{service}:{name}"


def events():
    seen = Counter()
    errors = Counter()
    for region in ["eu-west-2", "us-east-1"]:
        ct = session.client(
            "cloudtrail", region_name=region, config=Config(retries={"max_attempts": 15, "mode": "adaptive"})
        )
        pages = ct.get_paginator("lookup_events").paginate(
            LookupAttributes=[{"AttributeKey": "Username", "AttributeValue": "GitHubActions"}]
        )
        for page in pages:
            for e in page["Events"]:
                body = json.loads(e["CloudTrailEvent"])
                arn = body.get("userIdentity", {}).get("arn", "")
                if f"assumed-role/{ROLE}/" not in arn:
                    continue
                action = iam_action(body["eventSource"], body["eventName"])
                seen[action] += 1
                if body.get("errorCode"):
                    errors[(action, body["errorCode"])] += 1
    return seen, errors


def allowed_patterns(policy):
    allow, deny = [], []
    for st in policy["Statement"]:
        acts = st.get("Action", [])
        acts = [acts] if isinstance(acts, str) else acts
        (allow if st["Effect"] == "Allow" else deny).extend(acts)
    return allow, deny


def main():
    ci = json.loads(Path(sys.argv[1]).read_text())
    boundary = json.loads(Path(sys.argv[2]).read_text())
    allow, deny = allowed_patterns(ci)
    seen, errors = events()
    print(f"CloudTrail: {sum(seen.values())} events, {len(seen)} distinct actions by {ROLE}")
    missing = []
    for action, n in sorted(seen.items()):
        ok = any(fnmatch.fnmatchcase(action.lower(), p.lower()) for p in allow)
        denied = any(fnmatch.fnmatchcase(action.lower(), p.lower()) for p in deny)
        mark = "DENIED" if denied else ("ok" if ok else "MISSING")
        if mark != "ok":
            missing.append(action)
        print(f"  {mark:8} {action}  ({n})")
    if errors:
        print("Errors already in the history (not caused by this policy):")
        for (a, code), n in sorted(errors.items()):
            print(f"  {a} {code} ({n})")

    iam = session.client("iam")
    b_arn = f"arn:aws:iam::{ACCOUNT}:policy/{PREFIX}-role-boundary"
    app_role = f"arn:aws:iam::{ACCOUNT}:role/{PREFIX}-player-api-role"
    ci_role = f"arn:aws:iam::{ACCOUNT}:role/{ROLE}"
    state = "arn:aws:s3:::prod-state-bucket-space-tower-defence"
    arts = f"arn:aws:s3:::{ACCOUNT}-eu-west-2-prod-artifacts-bucket"
    site = f"arn:aws:s3:::{ACCOUNT}-eu-west-2-prod-player-spa-bucket"
    table = f"arn:aws:dynamodb:eu-west-2:{ACCOUNT}:table/{PREFIX}-game"
    fn = f"arn:aws:lambda:eu-west-2:{ACCOUNT}:function:{PREFIX}-eu-west-2-player-api"
    secret = f"arn:aws:secretsmanager:eu-west-2:{ACCOUNT}:secret:{PREFIX}-openai-api-key-AbCdEf"
    boundary_ctx = [
        {"ContextKeyName": "iam:PermissionsBoundary", "ContextKeyValues": [b_arn], "ContextKeyType": "string"}
    ]
    other_ctx = [
        {
            "ContextKeyName": "iam:PermissionsBoundary",
            "ContextKeyValues": [f"arn:aws:iam::{ACCOUNT}:policy/other"],
            "ContextKeyType": "string",
        }
    ]
    lambda_ctx = [
        {
            "ContextKeyName": "iam:PassedToService",
            "ContextKeyValues": ["lambda.amazonaws.com"],
            "ContextKeyType": "string",
        }
    ]
    ec2_ctx = [
        {"ContextKeyName": "iam:PassedToService", "ContextKeyValues": ["ec2.amazonaws.com"], "ContextKeyType": "string"}
    ]
    admin_ctx = [
        *boundary_ctx,
        {
            "ContextKeyName": "iam:PolicyARN",
            "ContextKeyValues": ["arn:aws:iam::aws:policy/AdministratorAccess"],
            "ContextKeyType": "string",
        },
    ]
    cases = [
        ("s3:GetObject", f"{state}/main/terraform.tfstate", [], "allowed"),
        ("s3:PutObject", f"{state}/main/terraform.tfstate", [], "allowed"),
        ("s3:DeleteObject", f"{state}/main/terraform.tfstate.tflock", [], "allowed"),
        ("s3:DeleteObject", f"{state}/main/terraform.tfstate", [], "implicitDeny"),
        ("s3:DeleteBucket", state, [], "explicitDeny"),
        ("s3:PutBucketPolicy", state, [], "explicitDeny"),
        ("s3:PutObject", f"{arts}/releases/x.json", [], "allowed"),
        ("s3:GetObjectVersion", f"{arts}/lambda/x.zip", [], "allowed"),
        ("s3:DeleteObject", f"{arts}/lambda/x.zip", [], "explicitDeny"),
        ("s3:PutBucketVersioning", arts, [], "explicitDeny"),
        ("s3:PutObject", f"{site}/index.html", [], "allowed"),
        ("s3:PutBucketPolicy", site, [], "allowed"),
        ("dynamodb:UpdateTable", table, [], "allowed"),
        ("dynamodb:DeleteTable", table, [], "explicitDeny"),
        (
            "dynamodb:GetItem",
            table,
            [],
            "implicitDeny",
        ),  # no item reads: a child's data stays out of the pipeline's reach
        ("lambda:UpdateFunctionCode", fn, [], "allowed"),
        ("secretsmanager:GetSecretValue", secret, [], "explicitDeny"),
        ("secretsmanager:DescribeSecret", secret, [], "allowed"),
        (
            "cognito-idp:DeleteUserPool",
            f"arn:aws:cognito-idp:eu-west-2:{ACCOUNT}:userpool/eu-west-2_x",
            [],
            "explicitDeny",
        ),
        (
            "backup:DeleteBackupVault",
            f"arn:aws:backup:eu-west-2:{ACCOUNT}:backup-vault:{PREFIX}-vault",
            [],
            "explicitDeny",
        ),
        ("iam:CreateRole", app_role, boundary_ctx, "allowed"),
        ("iam:CreateRole", app_role, other_ctx, "implicitDeny"),
        ("iam:PutRolePolicy", app_role, boundary_ctx, "allowed"),
        ("iam:PutRolePolicy", app_role, other_ctx, "implicitDeny"),
        ("iam:PutRolePermissionsBoundary", app_role, boundary_ctx, "allowed"),
        ("iam:DeleteRolePermissionsBoundary", app_role, boundary_ctx, "explicitDeny"),
        ("iam:AttachRolePolicy", app_role, admin_ctx, "explicitDeny"),
        ("iam:PassRole", app_role, lambda_ctx, "allowed"),
        ("iam:PassRole", app_role, ec2_ctx, "implicitDeny"),
        ("iam:PutRolePolicy", ci_role, boundary_ctx, "explicitDeny"),
        ("iam:UpdateAssumeRolePolicy", ci_role, [], "explicitDeny"),
        ("iam:CreateRole", f"arn:aws:iam::{ACCOUNT}:role/other-role", boundary_ctx, "implicitDeny"),
        ("iam:CreatePolicyVersion", b_arn, [], "explicitDeny"),
        ("iam:CreateUser", f"arn:aws:iam::{ACCOUNT}:user/x", [], "explicitDeny"),
        ("ec2:RunInstances", "*", [], "implicitDeny"),
        (
            "iam:AttachRolePolicy",
            f"arn:aws:iam::{ACCOUNT}:role/{PREFIX}-backup",
            [
                *boundary_ctx,
                {
                    "ContextKeyName": "iam:PolicyARN",
                    "ContextKeyValues": ["arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup"],
                    "ContextKeyType": "string",
                },
            ],
            "allowed",
        ),
        (
            "iam:CreateServiceLinkedRole",
            f"arn:aws:iam::{ACCOUNT}:role/aws-service-role/ops.apigateway.amazonaws.com/AWSServiceRoleForAPIGateway",
            [
                {
                    "ContextKeyName": "iam:AWSServiceName",
                    "ContextKeyValues": ["ops.apigateway.amazonaws.com"],
                    "ContextKeyType": "string",
                }
            ],
            "allowed",
        ),
        (
            "iam:CreateServiceLinkedRole",
            f"arn:aws:iam::{ACCOUNT}:role/aws-service-role/ec2.amazonaws.com/x",
            [
                {
                    "ContextKeyName": "iam:AWSServiceName",
                    "ContextKeyValues": ["ec2.amazonaws.com"],
                    "ContextKeyType": "string",
                }
            ],
            "implicitDeny",
        ),
        ("s3:ListBucketVersions", arts, [], "allowed"),
        ("s3:ListBucket", state, [], "allowed"),
        ("s3:PutBucketVersioning", site, [], "allowed"),
        ("s3:DeleteBucket", "arn:aws:s3:::testing-bucket-1", [], "implicitDeny"),
    ]
    print("Simulator (simulate-custom-policy, the CI policy alone):")
    bad = 0
    for action, resource, ctx, want in cases:
        r = iam.simulate_custom_policy(
            PolicyInputList=[json.dumps(ci)], ActionNames=[action], ResourceArns=[resource], ContextEntries=ctx
        )
        got = r["EvaluationResults"][0]["EvalDecision"]
        flag = "ok" if got == want else "UNEXPECTED"
        bad += got != want
        print(f"  {flag:10} {action} on {resource.split(':::')[-1].split(':')[-1]} -> {got} (want {want})")
    print("Boundary (an app role inside it):")
    for action, resource, want in [
        ("dynamodb:PutItem", table, "allowed"),
        ("iam:CreateRole", app_role, "explicitDeny"),
        ("s3:GetObject", f"{state}/main/terraform.tfstate", "explicitDeny"),
        ("dynamodb:DeleteTable", table, "explicitDeny"),
        ("polly:SynthesizeSpeech", "*", "allowed"),
    ]:
        r = iam.simulate_custom_policy(
            PolicyInputList=[json.dumps(boundary)], ActionNames=[action], ResourceArns=[resource]
        )
        got = r["EvaluationResults"][0]["EvalDecision"]
        bad += got != want
        print(f"  {'ok' if got == want else 'UNEXPECTED':10} {action} -> {got} (want {want})")
    aa = session.client("accessanalyzer", region_name="eu-west-2")
    for name, doc, kind in [("ci", ci, "IDENTITY_POLICY"), ("boundary", boundary, "IDENTITY_POLICY")]:
        findings = aa.validate_policy(policyDocument=json.dumps(doc), policyType=kind)["findings"]
        print(f"Access Analyzer validate-policy, {name}: {len(findings)} finding(s)")
        for f in findings:
            print(f"  {f['findingType']} {f['issueCode']}: {f['findingDetails'][:140]}")
    print(f"MISSING or DENIED actions from the history: {missing}")
    print(f"Simulator surprises: {bad}")


main()
