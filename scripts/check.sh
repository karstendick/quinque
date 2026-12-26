#!/bin/sh
# Runs types, lint and tests at the same time and fails if any of them does.
npx tsc --noEmit & types=$!
npx eslint . & lint=$!
npx vitest run & tests=$!
status=0
wait $types || { echo 'FAILED: types'; status=1; }
wait $lint || { echo 'FAILED: lint'; status=1; }
wait $tests || { echo 'FAILED: tests'; status=1; }
exit $status
