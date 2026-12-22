#!/usr/bin/env bash
# Reads changed file paths on stdin, one per line. Prints "true" when the CI
# must run its tests and builds, "false" when only documentation changed.
# Anything not listed as documentation counts as code; so does an empty list.
set -euo pipefail

seen=false
while IFS= read -r file || [ -n "$file" ]; do
  [ -n "$file" ] || continue
  seen=true
  case "$file" in
    # Read by a test or shipped in an image: not documentation.
    docs/wiki/FR/06-Alertes-Apogee.md | docs/wiki/EN/06-Peak-Maturity-Alerts.md) ;;
    THIRD_PARTY_NOTICES.md) ;;
    api/* | web/* | shared/* | e2e/* | scripts/*) ;;
    docs/* | LICENSE | .github/ISSUE_TEMPLATE/* | .github/*.md) continue ;;
    */*) ;;
    *.md) continue ;;
  esac
  cat >/dev/null
  echo true
  exit 0
done

if [ "$seen" = true ]; then echo false; else echo true; fi
