#!/bin/bash
# Runs inside the test machine: the checks of the parts the open pull requests change.
step() { local name="$1"; shift; "$@" > step.log 2>&1; local r=$?; echo "STEP $name exit=$r $(grep -aE '^(ℹ|#) (pass|fail) |^test result|^Ran |^OK|^FAILED' step.log | sort | uniq -c | tr -s ' ' | tr '\n' ';' | cut -c1-400)"; [ $r = 0 ] || tail -25 step.log | cut -c1-220; }
node --version; rustc --version
step pages node --test crates/node-ui/tools/*.test.mjs
step writing python3 -I -B scripts/check_writing.py --self-test --summary
step docs python3 -I -B scripts/check_docs.py --self-test
step download python3 -I -B scripts/test_release_download.py
step rules python3 -I -B scripts/rule_parameters.py --check
step vectors python3 -I -B scripts/check_vectors.py --self-test
step tdhpage python3 -I -B tools/tdhpage/build.py --check
step tdh-core cargo test --locked -p tdh-core
step compare cargo test --locked -p compare
step tdh-vectors cargo run --locked -q -p tdh-core --bin tdh-vectors -- vectors/tdh
step approvals cargo test --locked -p chain-tx --test approvals_v2_vectors
step rewards cargo test --locked -p chain-exec --lib award_rule
true
