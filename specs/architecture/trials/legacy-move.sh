#!/usr/bin/env bash
# value: the scripted move of trial 9: every code tree of today's top level goes under __legacy__/ by `git mv`, and
# value: the `use` lines of go.work follow. Run at the root of a clone, on a clean tree; it stages the move and
# value: commits nothing. It prints the number of paths now under __legacy__/.
set -eu
TREES="apps catalog docker machines packages scripts specs"
mkdir -p __legacy__
for tree in $TREES; do
  git mv "$tree" "__legacy__/$tree"
done
sed -i -E 's#^(\t)\./#\1./__legacy__/#' go.work
git add go.work
git ls-files __legacy__ | wc -l
