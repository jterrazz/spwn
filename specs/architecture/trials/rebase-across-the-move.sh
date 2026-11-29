#!/usr/bin/env bash
# value: trial 9: one real unmerged branch rebased across the scripted move under __legacy__/.
# usage: rebase-across-the-move.sh <clone of spwn holding origin/main and origin/<branch>> <legacy-move.sh> <log dir> [branch]
# It works in a clone of its own under $TMPDIR, writes one log per attempt in <log dir>, and prints the verdict lines.
# Two questions, each with its control:
#   A. the move ALONE: the move applied at the branch's own merge-base, the branch rebased onto it (its commits over
#      exact renames), under each value of merge.directoryRenames. A stop made only of the move's own conflict kinds
#      (file location, rename/delete) is resolved the way the branch meant it and the rebase continued, so the stops
#      are counted to the end; the final tree is compared with the branch tip moved by the same script.
#   B. the branch as it is against main: rebased onto main (control) and onto main moved, comparing what stops each.
set -u
SRC=$1; MOVE=$2; LOGS=$3; BR=${4:-feat/fleet-packages}
export GIT_AUTHOR_NAME=trial GIT_AUTHOR_EMAIL=trial@example.test GIT_COMMITTER_NAME=trial GIT_COMMITTER_EMAIL=trial@example.test
export GIT_EDITOR=true
W=${TMPDIR:-/tmp}/rebase-across-the-move; rm -rf "$W"
git clone -q "$SRC" "$W" 2> /dev/null && cd "$W" || exit 9
git fetch -q "$SRC" 'refs/remotes/origin/*:refs/remotes/origin/*'
MAIN=$(git rev-parse origin/main); TIP=$(git rev-parse "origin/$BR"); BASE=$(git merge-base "$MAIN" "$TIP")
echo "git $(git version | cut -d' ' -f3)  merge.directoryRenames=[$(git config --get merge.directoryRenames)] (unset means: conflict)"
echo "main $MAIN  $BR $TIP  merge-base $BASE"
echo "branch: $(git rev-list --count "$MAIN..$TIP") commits, $(git diff --name-only --diff-filter=A "$BASE" "$TIP" | wc -l) files added, $(git diff --name-only --diff-filter=M "$BASE" "$TIP" | wc -l) modified, $(git diff --name-only --diff-filter=D "$BASE" "$TIP" | wc -l) deleted; main is $(git rev-list --count "$TIP..$MAIN") commits ahead"

moved() { # moved <new branch> <start>: the move script applied on <start>
  git checkout -q -f -B "$1" "$2" && git clean -q -fd && bash "$MOVE" > /dev/null && git commit -q -m "the scripted move under __legacy__/" || echo "MOVE-FAILED $1"
}
attempt() { # attempt <label> <onto> <start> [expected tree-ish]
  local label=$1 onto=$2 start=$3 expected=${4:-} log="$LOGS/rebase-$1.log" stops=0 rc
  git checkout -q -f -B "try-$label" "$start"
  git "${CFG[@]}" rebase "$onto" > "$log.step" 2>&1; rc=$?
  cat "$log.step" > "$log"
  while [ $rc != 0 ] && [ $stops -lt 60 ]; do
    stops=$((stops + 1))
    echo "  stop $stops at commit $(cat .git/rebase-merge/msgnum)/$(cat .git/rebase-merge/end) ($(git log -1 --format=%s REBASE_HEAD | cut -c1-50)): $(grep -o 'CONFLICT ([^)]*)' "$log.step" | sort | uniq -c | tr -s ' ' | tr '\n' ';') unmerged $(git diff --name-only --diff-filter=U | wc -l)"
    if grep -q -E 'CONFLICT \((content|modify/delete|add/add)' "$log.step"; then break; fi
    for path in $(git diff --name-only --diff-filter=U); do
      if grep -q 'CONFLICT (rename/delete)' "$log.step"; then git rm -q -f -- "$path"; else git add -- "$path"; fi
    done
    git "${CFG[@]}" rebase --continue > "$log.step" 2>&1; rc=$?
    cat "$log.step" >> "$log"
  done
  rm -f "$log.step"
  if [ $rc != 0 ]; then
    git diff --name-only --diff-filter=U | sed 's#^__legacy__/##' | sort > "$LOGS/unmerged-$label.txt"
    echo "$label: STOPPED for a person, $(grep -c -i 'inexact rename detection was skipped' "$log") rename-limit warnings"
    git rebase --abort
    return
  fi
  echo "$label: finished, $stops stops, $(git rev-list --count "$onto..HEAD") commits replayed; added under __legacy__/ $(git diff --name-only --diff-filter=A "$onto" HEAD | grep -c '^__legacy__/'), added at an old path $(git diff --name-only --diff-filter=A "$onto" HEAD | grep -vc '^__legacy__/')"
  if [ -n "$expected" ]; then
    echo "  tree $(git rev-parse --short 'HEAD^{tree}'), expected $(git rev-parse --short "$expected^{tree}"): $(git diff --name-status --no-renames "$expected" HEAD | wc -l) paths differ"
    git diff --name-status --no-renames "$expected" HEAD | cut -c1-150 | sed 's#^#    #' | head -${SHOW:-6}
  fi
}

echo; echo "== A. the move alone, applied at the branch's merge-base"
moved base-moved "$BASE"
git checkout -q -f -B tip-moved "$TIP" && bash "$MOVE" > /dev/null && git commit -q -m "the branch tip, moved"
for value in unset conflict true false; do
  CFG=(-c "merge.directoryRenames=$value"); [ $value = unset ] && CFG=(-c core.abbrev=12)
  SHOW=34 attempt "A-$value" base-moved "$TIP" tip-moved
done

echo; echo "== B. the branch as it is, against main and against main moved"
moved main-moved "$MAIN"
echo "move commit on main: $(git diff -M100% --name-status HEAD~1 HEAD | grep -c '^R100') exact renames, $(git diff -M100% --name-status HEAD~1 HEAD | grep -vc '^R100') other change ($(git diff -M100% --name-status HEAD~1 HEAD | grep -v '^R100' | tr '\t\n' '  '))"
CFG=(-c merge.directoryRenames=true)
attempt B-control "$MAIN" "$TIP"
attempt B-moved main-moved "$TIP"
echo "unmerged paths at the first stop, the prefix removed: only in control $(comm -23 "$LOGS/unmerged-B-control.txt" "$LOGS/unmerged-B-moved.txt" | wc -l), only across the move $(comm -13 "$LOGS/unmerged-B-control.txt" "$LOGS/unmerged-B-moved.txt" | wc -l), in both $(comm -12 "$LOGS/unmerged-B-control.txt" "$LOGS/unmerged-B-moved.txt" | wc -l)"
echo "the modify/delete paths across the move, by what main did to each since the merge-base:"
grep -o 'CONFLICT (modify/delete): [^ ]*' "$LOGS/rebase-B-moved.log" | cut -d' ' -f3 | while read -r path; do
  git diff --numstat "$BASE" "$MAIN" -- "$path" | cut -f1,2 | tr '\t' ' '
done | sort | uniq -c | sort -rn | head -5
grep -o 'CONFLICT (modify/delete): [^ ]*' "$LOGS/rebase-B-moved.log" | cut -d' ' -f3 | head -3 | while read -r path; do
  echo "  $path: $(git show "$BASE:$path" | wc -l) lines at the merge-base, $(git diff --numstat "$BASE" "$MAIN" -- "$path" | cut -f1,2 | tr '\t' '/') added/removed by main, similarity $(git diff -M01% --name-status "$BASE" main-moved -- "$path" "__legacy__/$path" | cut -f1)"
done
cd /; rm -rf "$W"
