#!/bin/bash
# invariant: says whether the real run on Ubuntu may be left out of a pull request: only when each file it changes is in
# a folder that run never reads. Anything else runs it: a push, a file of any other folder, no file, a git that fails.
set -uo pipefail

unread='apps docs packages/core packages/extensions packages/native packages/primitives packages/ui specs'

changed() {
    [[ ${GITHUB_EVENT_NAME:-} == pull_request ]] || return 1
    # value: the merge GitHub checks out, against the branch it goes to; a file moved is named at both its places.
    git rev-parse -q --verify 'HEAD^2' >/dev/null && git diff --no-renames --name-only 'HEAD^1' HEAD
}

answer=run
if files=$(changed) && [[ -n $files ]]; then
    answer=skip
    while IFS= read -r file; do
        folder=${file%/*}
        case $folder in
            packages/*/*) folder=packages/$(cut -d / -f 2 <<<"$folder") ;;
            packages/*) ;;
            *) folder=${folder%%/*} ;;
        esac
        [[ $file == */* && " $unread " == *" $folder "* ]] || answer=run
    done <<<"$files"
fi
echo "systems=$answer" | tee -a "${GITHUB_OUTPUT:-/dev/null}"
