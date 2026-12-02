#!/usr/bin/env bash
# invariant: what `make real` runs, from the repository's root, on a marked Linux guest: the init built, one run
# begun, every test of tier R under the paths it is given (each `*.real.test.ts`, and the cell's own rules) on WORKERS
# bun test processes over disjoint sets of files, then every suite of a cell specification by the router, one cell per
# test name on WORKERS at once, SOAK times, never retried; the run ended however it ends. Its workers
# are as many as a quarter of the guest's memory holds cells of the largest root and memory the files declare, or the
# defaults of `bounds`, and no more than the cores but one. It fails
# when a worker fails, when no test passed, when the files that declare tier R listed no name, or when the cells run
# differ from the names the files declared.
set -euo pipefail

soak=${SOAK:-1}
paths=("$@")
[[ ${#paths[@]} -gt 0 ]] || paths=(.)
refuse() {
	echo "refused: $*" >&2
	exit 2
}

mapfile -t files < <(git ls-files -- "${paths[@]}" | grep -E '(\.real\.test\.ts|^packages/test/cell/src/linux/__tests__/[^/]+\.test\.ts)$' || true)
mapfile -t specifications < <(git ls-files -- "${paths[@]}" | grep -E '\.specification\.ts$' || true)
[[ ${#files[@]} -gt 0 ]] || refuse "no test of tier R stands under ${paths[*]}"

kib() {
	local number=${1%[kmg]}
	case ${1: -1} in
	k) echo "$number" ;;
	m) echo $((number * 1024)) ;;
	g) echo $((number * 1024 * 1024)) ;;
	esac
}
largest() {
	local bound=$1 most given
	most=$(kib "$(awk -v bound="$bound" '$1 == bound { print $2 }' packages/test/cell/src/linux/bounds)")
	for given in $(grep -ohE "$bound: '[0-9]+[kmg]'" "${files[@]}" "${specifications[@]}" | grep -oE '[0-9]+[kmg]'); do
		(($(kib "$given") > most)) && most=$(kib "$given")
	done
	echo "$most"
}
each=$(($(largest size) + 16 * 1024 + $(largest memory)))
quarter=$(($(awk '/^MemTotal:/ { print $2 }' /proc/meminfo) / 4))
fit=$((quarter / each))
workers=${WORKERS:-$((fit < $(nproc) - 1 ? fit : $(nproc) - 1))}
((workers >= 1 && workers <= fit)) ||
	refuse "$workers workers of $((each / 1024)) MiB each (the largest root and memory these files declare, and /dev/shm) pass a quarter of this guest's memory, $((quarter / 1024)) MiB: at most $fit"

(cd packages/test/cell/native/init && CARGO_TARGET_DIR="$PWD/../../../../../.artifacts/sandbox/target" cargo build --quiet --release --locked)
install -m 0755 .artifacts/sandbox/target/release/init .artifacts/sandbox/init

run=$(sudo -n packages/test/cell/src/linux/run.sh begin $$ "$(id -u):$(id -g)")
mkdir -p .artifacts/real
rm -f .artifacts/real/worker-*.log
ended() {
	cat "$run"/ran/ran-*.txt >.artifacts/real/ran.txt 2>/dev/null || true
	rm -f .artifacts/real/run
	sudo -n packages/test/cell/src/linux/run.sh end "$run"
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
	bun packages/test/route/route.ts real --workers="$workers" "${paths[@]}" >".artifacts/real/worker-$round-route.log" 2>&1 || failed=1
done

lines() { (cat "$@" 2>/dev/null || true) | wc -l; }
names=$(lines "$run"/ran/names-*.txt)
ran=$(lines "$run"/ran/ran-*.txt)
passed=$(awk '$2 == "pass" && $1 ~ /^[0-9]+$/ { sum += $1 } END { print sum + 0 }' .artifacts/real/worker-*.log)
declaring=$(printf '%s\n' "${files[@]}" | grep -c '\.real\.test\.ts$' || true)
echo "real: $passed tests passed, $ran cells run for $names names declared, $soak round(s), $workers workers"
((failed == 0)) || refuse "a worker failed: read .artifacts/real/worker-*.log"
((passed > 0)) || refuse "no test of tier R passed"
((declaring == 0 || names > 0)) || refuse "$declaring files declare tier R and no name was listed: they were skipped"
((ran == names)) || refuse "$ran cells ran for $names names declared: a declared test was skipped"
