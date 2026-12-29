set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
# invariant: the tools of a sample are given a home of their own, so no setting or startup file of the person's is read.
room=$(mktemp -d /tmp/job-sample.XXXXXX)
trap 'rm -rf -- "$room"' EXIT
export HOME="$room"
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. The browser archive uses a locally pinned hash.'
cat > tickets.json <<'DATA'
[
  {"id":31,"customer":"Alex","issue":"Where is my invoice?","affected":1},
  {"id":32,"customer":"Robin","issue":"Our whole team cannot sign in.","affected":20},
  {"id":33,"customer":"Jo","issue":"The export stalls.","affected":3}
]
DATA
jq 'sort_by(-.affected) | map(. + {priority: (if .affected >= 10 then "urgent" elif .affected > 1 then "high" else "normal" end)})' tickets.json > queue.json
jq -e 'map(.id) == [32,33,31]' queue.json
jq -r '.[] | [.priority,.customer,.issue] | @tsv' queue.json
jq -r '.[0] | "Draft for #\(.id)\nHi \(.customer), I\u2019m sorry your team is locked out. I\u2019ll flag this for our access team. When did the problem start? Please leave passwords out of your reply."' queue.json > draft.txt
cat draft.txt
