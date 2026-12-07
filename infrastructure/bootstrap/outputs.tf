output "ci_role_arn" {
  description = "Use as role-to-assume in aws-actions/configure-aws-credentials"
  value       = module.bootstrap.ci_role_arn
}

output "state_bucket_name" {
  description = "Backend bucket for infrastructure/main"
  value       = module.bootstrap.state_bucket_name
}

output "ecr_repository_urls" {
  value = module.bootstrap.ecr_repository_urls
}

output "artifacts_bucket_name" {
  description = "Release artefacts bucket (Lambda zips, static archives, manifests, saved plans)"
  value       = aws_s3_bucket.artifacts.bucket
}

output "role_boundary_arn" {
  description = "Permissions boundary every role in infrastructure/main must carry (Phase 69, ADR-0060)"
  value       = aws_iam_policy.role_boundary.arn
}
