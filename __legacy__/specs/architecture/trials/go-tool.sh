#!/usr/bin/env bash
# value: usage: go-tool.sh <work dir> [golangci config ...]. The Go halves of trials 1 and 7, on specimens it lays
# value: under <work dir>: a root module with a nested module and a package of its own under __legacy__/, then the
# value: brick of go-brick.sh under the go tool and golangci-lint. Every command is echoed with its exit code.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
W=$1; shift
run() { echo "\$ $*"; "$@" 2>&1 | cut -c1-300 | head -40; echo "  -> rc=${PIPESTATUS[0]}"; }
rm -rf "$W/underscore" "$W/brick"; mkdir -p "$W"

echo "=== trial 1: a root module, a nested module under __legacy__/, a package of the root under __legacy__/"
T=$W/underscore; mkdir -p "$T/kept" "$T/__legacy__/packages/old/sub" "$T/__legacy__/inroot"
cd "$T" || exit 9
printf 'module example.test/root\n\ngo 1.27\n' > go.mod
printf 'package root\n\nfunc Root() string { return "root" }\n' > root.go
printf 'package kept\n\nfunc Kept() string { return "kept" }\n' > kept/kept.go
printf 'package inroot\n\nfunc InRoot() string { return "in the root module, under the underscore folder" }\n' > __legacy__/inroot/inroot.go
printf 'module example.test/old\n\ngo 1.27\n' > __legacy__/packages/old/go.mod
printf 'package old\n\nimport "example.test/old/sub"\n\nfunc Old() string { return sub.Sub() }\n' > __legacy__/packages/old/old.go
printf 'package sub\n\nfunc Sub() string { return "sub" }\n' > __legacy__/packages/old/sub/sub.go
printf 'package old\n\nimport "testing"\n\nfunc TestOld(t *testing.T) {\n\tif Old() != "sub" {\n\t\tt.Fatal(Old())\n\t}\n}\n' > __legacy__/packages/old/old_test.go
find . -type f | sort
echo "--- from the root module, no go.work"
run go list ./...
run go build ./...
run go vet ./...
run go list ./__legacy__/inroot
run go list ./__legacy__/...
echo "--- from inside the nested module under __legacy__/"
cd "$T/__legacy__/packages/old" || exit 9
run go list ./...
run go build ./...
run go vet ./...
run go test -count=1 ./...
echo "--- a go.work at the root naming only the nested module"
cd "$T" || exit 9
printf 'go 1.27\n\nuse ./__legacy__/packages/old\n' > go.work
run go list ./...
(cd __legacy__/packages/old && run go list ./... && run go build ./...)
echo "--- a go.work at the root naming both"
printf 'go 1.27\n\nuse (\n\t.\n\t./__legacy__/packages/old\n)\n' > go.work
run go list ./...
run go build ./...
run go list example.test/old/...
(cd __legacy__/packages/old && run go test -count=1 ./...)
echo "--- go work use -r . : the recursive walk and the underscore folder"
rm go.work; run go work init
run go work use -r .
cat go.work

echo
echo "=== trial 7, the Go half: a file named board.port.go, contract/ beside domain/ application/ infrastructure/"
bash "$HERE/go-brick.sh" "$W/brick" && cd "$W/brick" || exit 9
find . -type f | sort
run gofmt -l .
run go build ./...
run go vet ./...
run go test -count=1 ./...
run go list -f '{{.ImportPath}} {{.GoFiles}} {{.TestGoFiles}} {{.IgnoredGoFiles}}' ./...
for config in "$@"; do
  echo "--- golangci-lint with $config"
  run golangci-lint run --allow-parallel-runners -c "$config" ./...
done
