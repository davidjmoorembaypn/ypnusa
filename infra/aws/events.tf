# ---------- Event pipeline (docs/EVENT_PIPELINE.md) ----------
#
# Off by default: nothing here is created unless event_pipeline_enabled = true.
#
#   app (outbox worker) --PutEvents--> event bus --rule--> Firehose --> S3 archive
#                                                     \--> SQS dead-letter queue, when Firehose
#                                                          refuses an event for a whole day
#
# The archive is the long-term record of every event. PostgreSQL keeps the recent months for the
# daily rollups and drops a month only after every event in it was delivered to the bus.
#
# IAM, least privilege:
#   - The app's task role may call events:PutEvents on this one bus, and only with this app's
#     `source`. It gets nothing else: no secrets, no S3, no ECS, no RDS.
#   - The bus-to-Firehose role may put records on this one delivery stream.
#   - The Firehose role may write to this one bucket.
#   - This one rule may put what it could not deliver on the one dead-letter queue.
#   - There is no scheduler role and no iam:PassRole anywhere: the rollups and the partition
#     upkeep run inside the app under a database lock, so nothing launches tasks.
#   - There is no separate "metrics worker" role: the app reaches PostgreSQL with DATABASE_URL
#     (a Secrets Manager value the execution role already reads), not with IAM database auth or
#     the RDS Data API, so no rds-db:connect or rds-data:* permission is needed or granted.

variable "event_pipeline_enabled" {
  description = "Create the event bus, the S3 archive and the app's permission to publish, and start the event workers in the app. Needs DATABASE_URL in secret_names."
  type        = bool
  default     = false
}

variable "event_source" {
  description = "The `source` the app puts on every event. The publish permission and the archive rule match on it."
  type        = string
  default     = "ypnus.app"

  # The app trims the value it is given. A padded value here would make the permission and the
  # archive rule match a source the app never sends, so publishing would be refused.
  validation {
    condition     = can(regex("^[A-Za-z0-9][A-Za-z0-9._-]*$", var.event_source))
    error_message = "event_source must be letters, digits, dots, dashes or underscores, with no spaces."
  }
}

variable "event_workers" {
  description = "Which event workers the app runs: any of outbox, metrics, maintenance, or all."
  type        = string
  default     = "all"
}

variable "event_metrics_timezone" {
  description = "Time zone the daily rollups use for \"a day\"."
  type        = string
  default     = "America/New_York"
}

variable "event_retention_months" {
  description = "Months of events kept in PostgreSQL after the current one. 0 keeps everything. The S3 archive is not affected."
  type        = number
  default     = 0
}

locals {
  events = var.event_pipeline_enabled ? 1 : 0

  # Added to the app container's environment in main.tf.
  event_environment = var.event_pipeline_enabled ? concat(
    [
      { name = "YPN_EVENT_WORKERS", value = var.event_workers },
      { name = "YPN_EVENT_BUS", value = aws_cloudwatch_event_bus.events[0].name },
      { name = "YPN_EVENT_BUS_REGION", value = var.region },
      { name = "YPN_EVENT_SOURCE", value = var.event_source },
      { name = "YPN_METRICS_TIMEZONE", value = var.event_metrics_timezone },
    ],
    var.event_retention_months > 0 ? [{ name = "YPN_EVENT_RETENTION_MONTHS", value = tostring(var.event_retention_months) }] : [],
  ) : []
}

data "aws_caller_identity" "current" {}

resource "aws_cloudwatch_event_bus" "events" {
  count = local.events
  name  = "${var.name}-events"
}

# ---------- The app may publish to this bus, as this source, and nothing more ----------
data "aws_iam_policy_document" "publish_events" {
  count = local.events
  statement {
    sid       = "PublishAppEvents"
    actions   = ["events:PutEvents"]
    resources = [aws_cloudwatch_event_bus.events[0].arn]
    # Every entry of a request must carry the app's own source...
    condition {
      test     = "ForAllValues:StringEquals"
      variable = "events:source"
      values   = [var.event_source]
    }
    # ...and "for all values" alone would also pass a request with no source at all.
    condition {
      test     = "Null"
      variable = "events:source"
      values   = ["false"]
    }
  }
}

resource "aws_iam_role_policy" "task_publish_events" {
  count  = local.events
  name   = "publish-events"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.publish_events[0].json
}

# ---------- S3 archive ----------
resource "aws_s3_bucket" "event_archive" {
  count  = local.events
  bucket = "${var.name}-event-archive-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "event_archive" {
  count                   = local.events
  bucket                  = aws_s3_bucket.event_archive[0].id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "event_archive" {
  count  = local.events
  bucket = aws_s3_bucket.event_archive[0].id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# The record of every event: an overwrite or a delete keeps the earlier version.
resource "aws_s3_bucket_versioning" "event_archive" {
  count  = local.events
  bucket = aws_s3_bucket.event_archive[0].id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "event_archive" {
  count  = local.events
  bucket = aws_s3_bucket.event_archive[0].id
  rule {
    id     = "older-events-to-cheaper-storage"
    status = "Enabled"
    filter {
      prefix = "events/"
    }
    transition {
      days          = 90
      storage_class = "STANDARD_IA"
    }
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

# Refuse any request that is not over TLS.
data "aws_iam_policy_document" "event_archive_tls" {
  count = local.events
  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.event_archive[0].arn, "${aws_s3_bucket.event_archive[0].arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "event_archive" {
  count      = local.events
  bucket     = aws_s3_bucket.event_archive[0].id
  policy     = data.aws_iam_policy_document.event_archive_tls[0].json
  depends_on = [aws_s3_bucket_public_access_block.event_archive]
}

# ---------- Firehose: bus -> S3 ----------
resource "aws_cloudwatch_log_group" "event_archive" {
  count             = local.events
  name              = "/aws/kinesisfirehose/${var.name}-events"
  retention_in_days = 30
}

resource "aws_cloudwatch_log_stream" "event_archive" {
  count          = local.events
  name           = "delivery"
  log_group_name = aws_cloudwatch_log_group.event_archive[0].name
}

data "aws_iam_policy_document" "firehose_assume" {
  count = local.events
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["firehose.amazonaws.com"]
    }
    # Only Firehose acting for this account can take the role.
    condition {
      test     = "StringEquals"
      variable = "sts:ExternalId"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_iam_role" "firehose" {
  count              = local.events
  name               = "${var.name}-events-firehose"
  assume_role_policy = data.aws_iam_policy_document.firehose_assume[0].json
}

data "aws_iam_policy_document" "firehose_deliver" {
  count = local.events
  statement {
    sid       = "WriteArchiveObjects"
    actions   = ["s3:PutObject", "s3:AbortMultipartUpload"]
    resources = ["${aws_s3_bucket.event_archive[0].arn}/*"]
  }
  statement {
    sid       = "FindArchiveBucket"
    actions   = ["s3:GetBucketLocation", "s3:ListBucket", "s3:ListBucketMultipartUploads"]
    resources = [aws_s3_bucket.event_archive[0].arn]
  }
  statement {
    sid       = "LogDeliveryErrors"
    actions   = ["logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.event_archive[0].arn}:log-stream:${aws_cloudwatch_log_stream.event_archive[0].name}"]
  }
}

resource "aws_iam_role_policy" "firehose_deliver" {
  count  = local.events
  name   = "deliver-to-archive"
  role   = aws_iam_role.firehose[0].id
  policy = data.aws_iam_policy_document.firehose_deliver[0].json
}

resource "aws_kinesis_firehose_delivery_stream" "events" {
  count       = local.events
  name        = "${var.name}-events"
  destination = "extended_s3"

  extended_s3_configuration {
    role_arn            = aws_iam_role.firehose[0].arn
    bucket_arn          = aws_s3_bucket.event_archive[0].arn
    prefix              = "events/year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/"
    error_output_prefix = "errors/!{firehose:error-output-type}/year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/"
    buffering_size      = 64
    buffering_interval  = 300
    compression_format  = "GZIP"

    # One event per line, so the objects can be queried (Athena) without re-splitting them.
    processing_configuration {
      enabled = true
      processors {
        type = "AppendDelimiterToRecord"
      }
    }

    cloudwatch_logging_options {
      enabled         = true
      log_group_name  = aws_cloudwatch_log_group.event_archive[0].name
      log_stream_name = aws_cloudwatch_log_stream.event_archive[0].name
    }
  }

  depends_on = [aws_iam_role_policy.firehose_deliver]
}

# ---------- Dead-letter queue: what the bus could not hand to the archive ----------
# A successful publish means the bus accepted the event, not that it reached S3. If Firehose
# refuses an event for the whole retry period, the bus would drop it. It is kept here instead,
# for 14 days, and the alarm below says so.
#
# To replay: receive the messages (each body is the full event), send each to the Firehose
# stream with `aws firehose put-record`, then delete it from the queue.
resource "aws_sqs_queue" "archive_dead_letter" {
  count                     = local.events
  name                      = "${var.name}-events-archive-dead-letter"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
}

data "aws_iam_policy_document" "archive_dead_letter" {
  count = local.events
  statement {
    sid       = "ArchiveRuleMaySend"
    actions   = ["sqs:SendMessage"]
    resources = [aws_sqs_queue.archive_dead_letter[0].arn]
    principals {
      type        = "Service"
      identifiers = ["events.amazonaws.com"]
    }
    # Only this one rule, not any rule in any account.
    condition {
      test     = "ArnEquals"
      variable = "aws:SourceArn"
      values   = [aws_cloudwatch_event_rule.archive[0].arn]
    }
  }
}

resource "aws_sqs_queue_policy" "archive_dead_letter" {
  count     = local.events
  queue_url = aws_sqs_queue.archive_dead_letter[0].id
  policy    = data.aws_iam_policy_document.archive_dead_letter[0].json
}

# ---------- Rule: every event from the app goes to the archive ----------
data "aws_iam_policy_document" "events_assume" {
  count = local.events
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["events.amazonaws.com"]
    }
    # Only this account's rules can take the role.
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_iam_role" "events_to_firehose" {
  count              = local.events
  name               = "${var.name}-events-to-archive"
  assume_role_policy = data.aws_iam_policy_document.events_assume[0].json
}

data "aws_iam_policy_document" "events_to_firehose" {
  count = local.events
  statement {
    sid       = "PutOnArchiveStream"
    actions   = ["firehose:PutRecord", "firehose:PutRecordBatch"]
    resources = [aws_kinesis_firehose_delivery_stream.events[0].arn]
  }
}

resource "aws_iam_role_policy" "events_to_firehose" {
  count  = local.events
  name   = "put-on-archive-stream"
  role   = aws_iam_role.events_to_firehose[0].id
  policy = data.aws_iam_policy_document.events_to_firehose[0].json
}

resource "aws_cloudwatch_event_rule" "archive" {
  count          = local.events
  name           = "${var.name}-archive-all"
  description    = "Every event the app publishes is archived to S3."
  event_bus_name = aws_cloudwatch_event_bus.events[0].name
  event_pattern  = jsonencode({ source = [var.event_source] })
}

resource "aws_cloudwatch_event_target" "archive" {
  count          = local.events
  rule           = aws_cloudwatch_event_rule.archive[0].name
  event_bus_name = aws_cloudwatch_event_bus.events[0].name
  target_id      = "s3-archive"
  arn            = aws_kinesis_firehose_delivery_stream.events[0].arn
  role_arn       = aws_iam_role.events_to_firehose[0].arn

  # An event the stream refuses is retried for a day, not dropped after the default few attempts...
  retry_policy {
    maximum_event_age_in_seconds = 86400
    maximum_retry_attempts       = 185
  }
  # ...and after that it is kept in the dead-letter queue, never lost.
  dead_letter_config {
    arn = aws_sqs_queue.archive_dead_letter[0].arn
  }

  depends_on = [aws_iam_role_policy.events_to_firehose, aws_sqs_queue_policy.archive_dead_letter]
}

# ---------- Alarms ----------
# The app reports its own queue in /api/health (events.pending, events.dead,
# events.oldestPendingSeconds). These three cover the part after the bus, which the app cannot see.
resource "aws_cloudwatch_metric_alarm" "archive_rule_failed" {
  count               = local.events
  alarm_name          = "${var.name}-events-archive-rule-failed"
  alarm_description   = "The event bus could not hand events to the archive stream."
  namespace           = "AWS/Events"
  metric_name         = "FailedInvocations"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  dimensions = {
    EventBusName = aws_cloudwatch_event_bus.events[0].name
    RuleName     = aws_cloudwatch_event_rule.archive[0].name
  }
}

resource "aws_cloudwatch_metric_alarm" "archive_delivery_stale" {
  count               = local.events
  alarm_name          = "${var.name}-events-archive-delivery-stale"
  alarm_description   = "Events have been waiting more than 30 minutes to be written to the S3 archive."
  namespace           = "AWS/Firehose"
  metric_name         = "DeliveryToS3.DataFreshness"
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 1800
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  dimensions = {
    DeliveryStreamName = aws_kinesis_firehose_delivery_stream.events[0].name
  }
}

resource "aws_cloudwatch_metric_alarm" "archive_dead_letter" {
  count               = local.events
  alarm_name          = "${var.name}-events-archive-dead-letter"
  alarm_description   = "Events could not be archived and are waiting in the dead-letter queue. Replay them within 14 days (see events.tf)."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  dimensions = {
    QueueName = aws_sqs_queue.archive_dead_letter[0].name
  }
}

output "event_bus_name" {
  description = "Set YPN_EVENT_BUS to this where the app is not run by this stack."
  value       = var.event_pipeline_enabled ? aws_cloudwatch_event_bus.events[0].name : null
}

output "event_archive_bucket" {
  value = var.event_pipeline_enabled ? aws_s3_bucket.event_archive[0].bucket : null
}
