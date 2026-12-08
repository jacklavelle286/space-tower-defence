# Runbook: backups and restores of the game data

What is backed up, how to check it, and the four restore procedures (A–D) from
[H §H.13](../plan/H-infrastructure-and-delivery.md#h13-daily-backup-and-restore-runbook-spine-s84). First draft (Phase 33,
M2-11); the drill that proves it is Phase 70 (AC-39).

The restore calls in A–C are **operator data procedures, not deployments**: you run them from your machine with the
`space-tower-defence` profile. Each one is a local AWS write, so before its first use it needs a row in
[Local AWS writes that are not deployments](../build-phases.md#local-aws-writes-that-are-not-deployments) and your approval
at a gate. Every Terraform change still goes through a release. The one exception is the state edit in B.3, which is
break-glass and gets an ADR.

## What exists

| What | Where | Label |
|---|---|---|
| Daily backup | AWS Backup plan `space-tower-defence-prod-daily`: one snapshot per table per day at 02:00 UTC, each kept 7 days, in vault `space-tower-defence-prod-vault` | **[PROPOSAL]** [modules/backup](../../infrastructure/modules/backup/main.tf) |
| What it covers | Selection `space-tower-defence-prod-tables`, by table ARN: `space-tower-defence-prod-game` and `space-tower-defence-prod-content`. Gate G-5 fails a release that drops either | **[PROPOSAL]** [main/backup.tf](../../infrastructure/main/backup.tf), [check_invariants.py](../../scripts/check_invariants.py) |
| Point-in-time recovery | PITR on both tables: any second from about 5 minutes ago back 35 days. The right tool for undoing a bad write | **[VERIFIED]** [dynamodb_table module](../../infrastructure/modules/dynamodb_table/main.tf) |
| Failure alarm | `space-tower-defence-prod-backup-job-failed` (`AWS/Backup NumberOfBackupJobsFailed`) to the alerts topic. Its dimensions are **[UNVERIFIED]**: see "After the first backup" | **[PROPOSAL]** |
| Audio clips | The audio bucket, versioned, keys never reused. Not in AWS Backup (procedure D) | **[VERIFIED]** H.4.6 |

**Neither backup is wave-level recovery.** A restore loses everything since its restore point, which can be more than
one wave (`prompt.md:1026`). **[CONFIRMED]**

## After the first backup (read-only checks)

Two days after the release that creates the plan, check and record the result in the Phase 33 row of the
[gate log](../build-phases.md#gate-log) (at the latest at Phase 34's gate):

```sh
P="--profile space-tower-defence --region eu-west-2"
aws backup list-recovery-points-by-backup-vault $P --backup-vault-name space-tower-defence-prod-vault \
  --query 'RecoveryPoints[].[ResourceArn,CreationDate,Status]' --output table   # two per day, both tables, COMPLETED
aws backup list-backup-jobs $P --by-backup-vault-name space-tower-defence-prod-vault --by-state FAILED   # empty
aws cloudwatch list-metrics $P --namespace AWS/Backup --metric-name NumberOfBackupJobsFailed
```

The last command shows the dimensions AWS publishes the metric with. If they are not exactly `BackupVaultName` and
`ResourceType`, the alarm can never fire: tell Claude, and the module's `dimensions` are changed in the next release.
A first job that fails with an access error means the backup role's trust (`backup.amazonaws.com`) is wrong: the
module's other open point (plan risk M2-11).

## A. `game` table: selective recovery (the default)

For one account's data, or a bad batch of writes.

1. Choose the source: a PITR timestamp (a bad write in the last 35 days) or a vault recovery point.
2. Restore to a scratch table `space-tower-defence-prod-game-restore-<yyyymmdd>`:
   - PITR: `aws dynamodb restore-table-to-point-in-time --source-table-name space-tower-defence-prod-game
     --target-table-name <scratch> --restore-date-time <ISO time> $P`
   - Vault: `aws backup start-restore-job --recovery-point-arn <arn> --iam-role-arn
     arn:aws:iam::263185198757:role/space-tower-defence-prod-backup --metadata targetTableName=<scratch> $P`
3. Verify: the table is ACTIVE; its item count is explained by the restore time; the canary profile and run read back
   field by field (`get-item`).
4. Copy the account's items back with `scripts/restore_copy.py` (Phase 70; dry run by default, `--apply` to write):
   ```sh
   python scripts/restore_copy.py --profile space-tower-defence compare --restored <scratch> --sub <sub>   # what differs
   python scripts/restore_copy.py --profile space-tower-defence copy --restored <scratch> --sub <sub>      # dry run
   python scripts/restore_copy.py --profile space-tower-defence copy --restored <scratch> --sub <sub> --apply
   ```
   It **never lowers `SESSION.generation`**: it first sets the live SESSION to max(live, restored) + 1, released and
   held by `RESTORE#<time>`, so a browser still holding the old lease is fenced and cannot write over the restored data
   ([spine S3.4](../plan/00-spine.md#s34-play-session-account-wide-lease-with-fencing-token)); the next claim starts a new
   tenure. Every item is then written in transactions that also check the SESSION still holds that generation, so a
   browser that claims meanwhile stops the copy (run it again). Items written since the restore point are kept unless
   `--delete-extra`. The sub is the account's Cognito `sub` (`admin-get-user`); the script prints sort keys and
   attribute names only, never values or the sub.
5. Delete the scratch table once satisfied (restored tables have deletion protection off).

## B. `game` table: whole-table cut-over

Only if the live table is lost or damaged beyond selective repair. Writes between the restore point and the cut-over are
lost; offline devices sync their queued ops later and may diverge.

1. Stop writers: ask the family to stop playing and sign out. There is no maintenance mode in v1; closing sign-up
   (`player_signup_closed`) only stops new accounts.
2. Restore to a new name as in A.2, and verify as in A.3.
3. **Break-glass, you, locally:** `terraform state rm 'module.game_table.aws_dynamodb_table.this'` in
   `infrastructure/main`. This edits state only and changes no AWS resource; the old table stays, untracked and
   deletion-protected, for forensics. Record it as an ADR.
4. Commit `table_name_overrides = { game = "<restored name>" }` and an `import` block for the restored table in
   `infrastructure/main/imports.tf` (removed again afterwards).
5. **Before the release:** `python scripts/restore_copy.py --profile space-tower-defence bump-generations --table
   <restored> --old-table space-tower-defence-prod-game` (dry run; then `--apply`; `--old-table none` if the old table
   cannot be read) sets every restored `SESSION.generation` to max(old table, restored) + 1, or restored + 1000 where
   the old value cannot be read, and leaves each SESSION released. **This is the fencing step:** a restored generation could otherwise equal one a device
   already used, and that device's old queue would be accepted. After the bump every pre-restore branch fails the fence
   and goes through the divergence dialog ([F §12.9](../plan/F-state-and-data.md#129-backup-and-restore--data-aspects-operations-in-h),
   spine S8.4).
6. Normal release. The plan shows the import and in-place updates: tags, PITR, deletion protection, TTL, the functions'
   table name, **the backup selection** (local.table_arns follows the override) and the alarm dimensions. Review, approve
   `prod-apply`.
7. Smoke checks, then tell the family they can play again. Record the event in [docs/releases/](../releases/).

## C. `content` table

Never rolled back behind `game` ([spine S1](../plan/00-spine.md#s1-system-shape)): runs pin activity versions, so the
content table only ever gets missing items back.

1. Restore to a scratch table as in A.2.
2. Copy back only the missing or damaged items, with create-only conditional writes. Versions are immutable, so a copy
   never overwrites a published version.
3. Verify that every `activityId@version` (and each clip's `speechId@version`) pinned by an IN_PROGRESS run's slots
   resolves in the live table: `python scripts/verify_pins.py --profile space-tower-defence --content-table
   space-tower-defence-prod-content` (read-only; exit 0 when none is unresolved).

## D. Audio clips

The audio bucket is versioned and clip keys are never reused. Restore a deleted clip from its previous version
(`aws s3api list-object-versions`, then copy that version back). Re-synthesising does not reliably give the same bytes,
and clients check a downloaded clip against the `sha256` on its approved speech version, so a restored object must be the
exact approved bytes. Reviewed clips are never expired.

## E. The drill (Phase 70, then quarterly)

[H §H.13.4](../plan/H-infrastructure-and-delivery.md#h134-restore-drill-ac-39), AC-39. Restores the latest vault recovery
point of each table to a scratch table, checks it, rehearses the fencing step on the scratch copy, and deletes the
scratch tables. **Nothing is written to either live table.** About an hour, most of it waiting. Your admin profile;
the writes are the Phase 70 row of the Local AWS writes table.

**Before:** do not play as `test-player-1` between the night's backup (02:00 UTC) and the drill, so its items in the
restore point and in the live table should be the same. It needs at least one saved game from before 02:00 for the
read-back to mean something: `compare` must show `identical` above 0. If it shows 0, play one wave as `test-player-1`
and repeat steps 1–3 and 5 for `game` after the next backup.

```sh
cd ~/Documents/Projects/std-family            # on family
source ~/Documents/Projects/space-tower-defence/api/.venv/bin/activate   # the scripts need boto3
export AWS_PROFILE=space-tower-defence AWS_REGION=eu-west-2
V=space-tower-defence-prod-vault
ROLE=arn:aws:iam::263185198757:role/space-tower-defence-prod-backup
DAY=$(date -u +%Y%m%d)
```

**1. Start both restores** (the latest COMPLETED point of each table):

```sh
for t in game content; do
  RP=$(aws backup list-recovery-points-by-backup-vault --backup-vault-name $V \
    --by-resource-arn arn:aws:dynamodb:eu-west-2:263185198757:table/space-tower-defence-prod-$t \
    --query 'reverse(sort_by(RecoveryPoints[?Status==`COMPLETED`],&CreationDate))[0].RecoveryPointArn' --output text)
  META=$(aws backup get-recovery-point-restore-metadata --backup-vault-name $V --recovery-point-arn "$RP" \
    --query RestoreMetadata --output json \
    | jq -c --arg n "space-tower-defence-prod-$t-restore-$DAY" '.targetTableName = $n | del(."aws:backup:request-id")')
  echo "$t: $RP"
  aws backup start-restore-job --recovery-point-arn "$RP" --iam-role-arn $ROLE --resource-type DynamoDB \
    --metadata "$META" --query RestoreJobId --output text
done
```

Note each recovery point's date (the part of the ARN, or `CreationDate`) for the log.

The metadata passed is the recovery point's own, with the new table name. If `start-restore-job` refuses a key in it,
use `--metadata targetTableName=space-tower-defence-prod-$t-restore-$DAY` alone. **[VERIFIED 2026-12-08]**: the first
drill's restores accepted the full metadata.

**2. Wait and time.** Re-run until both say `COMPLETED`; minutes to ACTIVE = completion − creation:

```sh
aws backup list-restore-jobs --by-created-after $(date -u +%Y-%m-%dT00:00:00Z) \
  --query 'RestoreJobs[].[CreatedResourceArn,Status,CreationDate,CompletionDate]' --output table
aws dynamodb describe-table --table-name space-tower-defence-prod-game-restore-$DAY --query Table.TableStatus
```

**3. `game`: counts, canary, copy dry run, fencing rehearsal:**

```sh
G=space-tower-defence-prod-game-restore-$DAY
python scripts/restore_copy.py count --table space-tower-defence-prod-game --table $G
SUB=$(aws cognito-idp admin-get-user --user-pool-id \
  $(aws cognito-idp list-user-pools --max-results 20 --query 'UserPools[?Name==`space-tower-defence-prod-players`].Id' --output text) \
  --username test-player-1 --query 'UserAttributes[?Name==`sub`].Value' --output text)
python scripts/restore_copy.py compare --restored $G --sub "$SUB"
python scripts/restore_copy.py copy --restored $G --sub "$SUB"          # dry run only: never --apply in the drill
python scripts/restore_copy.py bump-generations --table $G --old-table space-tower-defence-prod-game
python scripts/restore_copy.py bump-generations --table $G --old-table space-tower-defence-prod-game --apply
```

Pass: the counts differ only by what was played since the restore point (more `U/RUN`, `U/SLOT` and so on live,
never fewer of a kind unless runs were pruned); `compare` says `identical` for every item of `test-player-1` (exit 0);
the copy dry run would write nothing; the bump raises every SESSION in the **scratch** table, all of them "above the
old table's value", and reports none refused.

**4. `content`: counts and pins.** The pins come from the live `game` table's unfinished games:

```sh
C=space-tower-defence-prod-content-restore-$DAY
python scripts/restore_copy.py count --table space-tower-defence-prod-content --table $C
python scripts/verify_pins.py --content-table $C
```

Pass: `content` counts differ only by what was drafted, published or audited since the restore point; zero unresolved
pins (exit 0). An unresolved pin means a version published after 02:00 that a game already uses: expected only if
something was published today, and the reason a restore copies `content` items back rather than rolling it back.

**5. Delete the scratch tables** (restored tables have no deletion protection) and check they are gone:

```sh
aws dynamodb delete-table --table-name $G --query TableDescription.TableStatus
aws dynamodb delete-table --table-name $C --query TableDescription.TableStatus
aws dynamodb list-tables --query 'TableNames[?contains(@, `restore`)]'   # []
```

**6. Log it** below (one row per table) and paste the outputs of steps 2 to 4 to Claude for the Phase 70 gate. They hold
counts, sort keys, content IDs and attribute names only.

## Drill log (Phase 70, then quarterly)

| Date | Table | Recovery point | Minutes to ACTIVE | Item counts explained | Canary read back | Fence rehearsed (scratch) | Pins verified (content) | By |
|---|---|---|---|---|---|---|---|---|
| 2026-12-08 | `game` | 2026-12-08 02:00 (`15ad5d08…`) | 5¾ (06:22:30 → 06:28:15) | Yes: 1,304 restored, 1,367 live; live has 1 more run, 54 more slots, 8 more summaries (play since 02:00); profiles 6 = 6, sessions 5 = 5 | **Not proved:** `test-player-1` has no items in either table (never played); repeat with a canary that has data | Yes: 5 of 5 SESSION items raised above the live value, none refused; live table only read | — | owner (Claude checked) |
| 2026-12-08 | `content` | 2026-12-08 02:00 (`4f4cc76c…`) | 6 (06:22:33 → 06:28:35) | Yes: 6,295 restored, 6,299 live; one level published since 02:00 (a version, a publish item, a claim, an audit line) | — | — | Yes: 17 games in progress, 785 slots, 412 activity and 43 speech versions pinned, 0 unresolved | owner (Claude checked) |

Notes from the first drill: the recovery point's own restore metadata with the new table name was accepted (the
fallback in step 1 was not needed); both scratch tables came up without deletion protection, as expected, and were
deleted the same morning (`list-tables` shows only the two live tables).
