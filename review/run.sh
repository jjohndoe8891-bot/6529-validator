set -u
I=crates/validator/src/identity.rs
T="cargo test --locked -p validator --bin validator identity::tests::"
echo "STEP page test"; node --test crates/node-ui/tools/nft12.test.mjs | grep -E "^(#|ℹ) (tests|pass|fail)"
echo "STEP with the suggestion"; $T 2>&1 | tail -40 | grep -E "^test result|FAILED|failed|error" ; A=${PIPESTATUS[0]}
cargo fmt -p validator -- --check | head -40; echo "fmt exit=${PIPESTATUS[0]}"
cp $I keep.rs; cp review/identity-prs.rs $I; touch $I
echo "STEP the two pull requests as they are, new tests"; $T 2>&1 | grep -E "^test result|^test .*FAILED|panicked|left:|right:|^error" | head -20
cp keep.rs $I; rm keep.rs
echo "STEP done, suggestion exit=$A"; exit $A
