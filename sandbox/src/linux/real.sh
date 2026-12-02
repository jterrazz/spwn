#!/usr/bin/env bash
# invariant: what `make real` runs, from the repository's root, on a marked Linux guest: the init built, one run
# begun, every test of tier R under the paths it is given (each `*.real.test.ts`, and the box's own rules) on WORKERS
# bun test processes over disjoint sets of files, SOAK times, never retried; the run ended however it ends. It fails
# when a worker fails, when no test passed, when the files that declare tier R listed no name, or when the boxes run
# differ from the names the files declared.
set -euo pipefail

workers=${WORKERS:-$(($(nproc) - 1))}
soak=${SOAK:-1}
paths=("$@")
[[ ${#paths[@]} -gt 0 ]] || paths=(.)
refuse() {
	echo "refused: $*" >&2
	exit 2
}

total=$(awk '/^MemTotal:/ { print $2 }' /proc/meminfo)
(((workers * 80 * 1024) * 4 <= total)) ||
	refuse "$workers workers of 80 MiB of bounded memory each pass a quarter of this guest's $((total / 1024)) MiB: ask fewer by WORKERS"

mapfile -t files < <(git ls-files -- "${paths[@]}" | grep -E '(\.real\.test\.ts|^sandbox/src/linux/__tests__/[^/]+\.test\.ts)$' || true)
[[ ${#files[@]} -gt 0 ]] || refuse "no test of tier R stands under ${paths[*]}"

(cd sandbox/native/init && CARGO_TARGET_DIR="$PWD/../../../.artifacts/sandbox/target" cargo build --quiet --release --locked)
install -m 0755 .artifacts/sandbox/target/release/init .artifacts/sandbox/init

run=$(sudo -n sandbox/src/linux/run.sh begin $$ "$(id -u):$(id -g)")
mkdir -p .artifacts/real
rm -f .artifacts/real/worker-*.log
ended() {
	cat "$run"/ran/ran-*.txt >.artifacts/real/ran.txt 2>/dev/null || true
	rm -f .artifacts/real/run
	sudo -n sandbox/src/linux/run.sh end "$run"
}
trap ended EXIT
echo "$run" >.artifacts/real/run

failed=0
for round in $(seq "$soak"); do
	pids=()
	for worker in $(seq 0 $((workers - 1))); do
		share=()
		for index in "${!files[@]}"; do
			((index % workers == worker)) && share+=("${files[$index]}")
		done
		[[ ${#share[@]} -gt 0 ]] || continue
		bun test --timeout 120000 "${share[@]}" >".artifacts/real/worker-$round-$worker.log" 2>&1 &
		pids+=($!)
	done
	for pid in "${pids[@]}"; do
		wait "$pid" || failed=1
	done
done

lines() { (cat "$@" 2>/dev/null || true) | wc -l; }
names=$(lines "$run"/ran/names-*.txt)
ran=$(lines "$run"/ran/ran-*.txt)
passed=$(awk '$2 == "pass" && $1 ~ /^[0-9]+$/ { sum += $1 } END { print sum + 0 }' .artifacts/real/worker-*.log)
declaring=$(printf '%s\n' "${files[@]}" | grep -c '\.real\.test\.ts$' || true)
echo "real: $passed tests passed, $ran boxes run for $names names declared, $soak round(s), $workers workers"
((failed == 0)) || refuse "a worker failed: read .artifacts/real/worker-*.log"
((passed > 0)) || refuse "no test of tier R passed"
((declaring == 0 || names > 0)) || refuse "$declaring files declare tier R and no name was listed: they were skipped"
((ran == names)) || refuse "$ran boxes ran for $names names declared: a declared test was skipped"
