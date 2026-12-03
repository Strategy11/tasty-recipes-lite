#!/usr/bin/env bash
#
# Report the latest real result of a check on the PR's head commit.
#
# A label event for an unrelated label starts a new run of every PR workflow, and
# GitHub only shows the newest run per workflow. This script lets that new run
# repeat the earlier result under the same check name instead of hiding it.
#
# Env: CHECK_NAME, HEAD_SHA, GITHUB_REPOSITORY, GH_TOKEN.

set -euo pipefail

: "${CHECK_NAME:?}" "${HEAD_SHA:?}" "${GITHUB_REPOSITORY:?}"

poll_seconds=20
missing_grace_seconds=180
started=$(date +%s)

# Mirror runs report under CHECK_NAME too, so they are left out: their workflow
# run-name starts with "[mirror] ". Waiting on another mirror would deadlock.
mirror_run_ids() {
	gh api --paginate \
		"repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$HEAD_SHA&per_page=100" \
		--jq '.workflow_runs[] | select(.display_title | startswith("[mirror] ")) | .id' |
		jq -sc .
}

latest_real_check() {
	local mirrors
	mirrors=$(mirror_run_ids)
	gh api --paginate \
		"repos/$GITHUB_REPOSITORY/commits/$HEAD_SHA/check-runs?filter=all&per_page=100" \
		--jq '.check_runs[]' |
		jq -rs --arg name "$CHECK_NAME" --argjson mirrors "$mirrors" '
			map(
				select(.name == $name)
				| select(.html_url | capture("/actions/runs/(?<id>[0-9]+)/") | .id | tonumber | IN($mirrors[]) | not)
				| select(.conclusion != "skipped" and .conclusion != "cancelled")
			)
			| sort_by(.started_at)
			| last
			| if . == null then "" else "\(.status) \(.conclusion // "-") \(.html_url)" end
		'
}

while true; do
	read -r status conclusion url <<<"$(latest_real_check)" || true

	if [ -z "${status:-}" ]; then
		if [ $(( $(date +%s) - started )) -ge "$missing_grace_seconds" ]; then
			echo "::error::No earlier \"$CHECK_NAME\" result on $HEAD_SHA. Re-add its label to run it."
			exit 1
		fi
		echo "No \"$CHECK_NAME\" run on this commit yet, waiting..."
	elif [ "$status" != "completed" ]; then
		echo "\"$CHECK_NAME\" is $status ($url), waiting..."
	else
		echo "Latest \"$CHECK_NAME\" result: $conclusion ($url)"
		case "$conclusion" in
			success | neutral) exit 0 ;;
			*) exit 1 ;;
		esac
	fi

	sleep "$poll_seconds"
done
