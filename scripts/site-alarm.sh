#!/usr/bin/env bash
# Checks the live site from outside its own server, and keeps one GitHub issue open while it is down.
# GitHub emails the owner when the issue opens and again when it closes. Run by .github/workflows/site-alarm.yml.
#
# Needs: gh signed in (GH_TOKEN), GITHUB_REPOSITORY. Optional: SITE_URL, SITE_ALARM_OWNER, TRIES, WAIT_SECONDS.
set -euo pipefail

SITE_URL="${SITE_URL:-https://ypnus.com}"
OWNER="${SITE_ALARM_OWNER:-${GITHUB_REPOSITORY%%/*}}"
TRIES="${TRIES:-4}"
WAIT_SECONDS="${WAIT_SECONDS:-45}"
TITLE="ypnus.com is down"

# Prints nothing when both pages answer 200, otherwise what went wrong.
problem() {
  local path code ok
  for path in /api/health /; do
    ok=1
    code=$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE_URL$path") || ok=0
    [ "$code" = 200 ] && [ "$ok" = 1 ] && continue
    [ "$code" = 000 ] && code="no answer"
    # The server said 200 but the page was cut off or timed out part way: that is down too.
    [ "$code" = 200 ] && code="page did not finish loading"
    echo "$SITE_URL$path: $code"
    return
  done
}

# Several tries, so a restart during a release (a few seconds) never raises the alarm.
for ((i = 1; i <= TRIES; i++)); do
  trouble=$(problem)
  [ -z "$trouble" ] && break
  echo "Try $i of $TRIES: $trouble"
  [ "$i" -lt "$TRIES" ] && sleep "$WAIT_SECONDS"
done

# Only issues this alarm opened: anyone can open one with the same title in a public repository.
open_issue=$(gh api "repos/$GITHUB_REPOSITORY/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100" \
  --jq "[.[] | select(.pull_request == null and .title == \"$TITLE\") | .number] | first // empty")

if [ -n "$trouble" ] && [ -z "$open_issue" ]; then
  gh api "repos/$GITHUB_REPOSITORY/issues" -f title="$TITLE" -f "assignees[]=$OWNER" -f body="The outside check could not open the site ($trouble) after $TRIES tries.

What to look at first:
1. Your email, for a billing or suspension notice from AWS.
2. The server in the AWS console (EC2, us-east-2): is it running?
3. The steps in docs/OPERATIONS.md, section 4.

This issue closes by itself when the site answers again." --jq .html_url
elif [ -z "$trouble" ] && [ -n "$open_issue" ]; then
  gh api "repos/$GITHUB_REPOSITORY/issues/$open_issue/comments" -f body="The site answers again." --silent
  gh api -X PATCH "repos/$GITHUB_REPOSITORY/issues/$open_issue" -f state=closed --silent
  echo "Site is back. Closed #$open_issue."
else
  echo "${trouble:-Site is up.} ${open_issue:+Issue #$open_issue is already open.}"
fi
