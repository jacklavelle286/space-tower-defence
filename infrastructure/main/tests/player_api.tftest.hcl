# player-api's access to the game table (main.tf): the DynamoDB actions its routes use, only on the child's own items
# (U#<sub>). Offline: mock providers and a plan, nothing reaches AWS or the state bucket. Run from infrastructure/main:
# terraform init -backend=false && terraform test (CI repo job). The IAM policy documents are data sources a mock
# provider cannot evaluate: their statement blocks (the inputs) are checked here.

mock_provider "aws" {
  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }
}

mock_provider "aws" {
  alias = "us_east_1"
}

mock_provider "random" {}

variables {
  project                     = "space-tower-defence"
  environment                 = "prod"
  region                      = "eu-west-2"
  aws_account_id              = "123456789012"
  domain_name                 = "example.com"
  player_hostname             = "aliens.example.com"
  admin_hostname              = "admin.aliens.example.com"
  notification_email          = "alerts@example.com"
  operator_email              = "owner@example.com"
  operator_username           = "owner"
  player_auth_domain_prefix   = "test-play"
  operator_auth_domain_prefix = "test-admin"
  lambda_artifacts = {
    "player-api"        = { s3_key = "lambda/player-api/${join("", [for i in range(64) : "a"])}.zip", sha256_b64 = "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=" }
    "admin-api"         = { s3_key = "lambda/admin-api/${join("", [for i in range(64) : "b"])}.zip", sha256_b64 = "u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7s=" }
    "tts"               = { s3_key = "lambda/tts/${join("", [for i in range(64) : "c"])}.zip", sha256_b64 = "zMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMzMw=" }
    "cognito-presignup" = { s3_key = "lambda/cognito-presignup/${join("", [for i in range(64) : "d"])}.zip", sha256_b64 = "3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d0=" }
    "picture-gen"       = { s3_key = "lambda/picture-gen/${join("", [for i in range(64) : "e"])}.zip", sha256_b64 = "7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u4=" }
    "game-data-publish" = { s3_key = "lambda/game-data-publish/${join("", [for i in range(64) : "f"])}.zip", sha256_b64 = "//////////////////////////////////////////8=" }
    "game-data-check"   = { s3_key = "lambda/game-data-check/${join("", [for i in range(64) : "0"])}.zip", sha256_b64 = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" }
  }
}

# Known values at plan time for what the checks read: both distributions, and the queues' ARNs and URLs.
override_module {
  target = module.player_site
  outputs = {
    bucket_name                 = "player-spa-bucket"
    bucket_arn                  = "arn:aws:s3:::player-spa-bucket"
    distribution_id             = "E1PLAYER"
    distribution_arn            = "arn:aws:cloudfront::123456789012:distribution/E1PLAYER"
    distribution_domain_name    = "d1.cloudfront.net"
    distribution_hosted_zone_id = "Z2FDTNDATAQYW2"
  }
}

override_module {
  target = module.admin_site
  outputs = {
    bucket_name                 = "admin-spa-bucket"
    bucket_arn                  = "arn:aws:s3:::admin-spa-bucket"
    distribution_id             = "E2ADMIN"
    distribution_arn            = "arn:aws:cloudfront::123456789012:distribution/E2ADMIN"
    distribution_domain_name    = "d2.cloudfront.net"
    distribution_hosted_zone_id = "Z2FDTNDATAQYW2"
  }
}

run "player_api_game_items" {
  command = plan

  assert {
    condition = length(setsubtract(toset([
      "dynamodb:GetItem", "dynamodb:Query", "dynamodb:BatchGetItem", "dynamodb:PutItem", "dynamodb:UpdateItem",
      "dynamodb:DeleteItem", "dynamodb:ConditionCheckItem",
    ]), toset(flatten([for s in data.aws_iam_policy_document.player_api.statement : s.actions if s.sid == "GameOwnPlayerItems"])))) == 0
    error_message = "player-api may get, query, batch-get (MG3: a Flashcards finish reads its cards in one batch), put, update, delete and condition-check game items"
  }

  assert {
    condition = alltrue(flatten([
      for s in data.aws_iam_policy_document.player_api.statement : [
        for c in s.condition : c.test == "ForAllValues:StringLike" && c.variable == "dynamodb:LeadingKeys" && toset(c.values) == toset(["U#*"])
      ] if s.sid == "GameOwnPlayerItems"
    ]))
    error_message = "player-api's game-table access is only to keys under U#*"
  }
}
