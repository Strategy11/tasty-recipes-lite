#!/usr/bin/env bash
#
# Report the latest real result of a check on the PR's head commit.
#
# A label event for an unrelated label starts a new run of every PR workflow, and
# GitHub only shows the newest run per workflow. This script lets that new run
# repeat the earlier result under the same check name instead of hiding it.
#
# Env: CHECK_NAME, HEAD_SHA, RUN_ID, GITHUB_REPOSITORY, GH_TOKEN.

set -euo pipefail

: "${CHECK_NAME:?}" "${HEAD_SHA:?}" "${RUN_ID:?}" "${GITHUB_REPOSITORY:?}"

poll_seconds=20
missing_grace_seconds=180
started=$(date +%s)
encoded_name=$(jq -rn --arg name "$CHECK_NAME" '$name | @uri')

latest_real_check() {
	gh api --paginate \
		"repos/$GITHUB_REPOSITORY/commits/$HEAD_SHA/check-runs?check_name=$encoded_name&filter=all&per_page=100" \
		--jq '.check_runs[]' |
		jq -rs --arg own_run "/actions/runs/$RUN_ID/" '
			map(
				select(.html_url | contains($own_run) | not)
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
