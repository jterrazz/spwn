set -eu
dir="$HOME/.oh-my-zsh"
entry="$dir/oh-my-zsh.sh"
if [ -f "$entry" ] && [ -s "$entry" ]; then
    exit 0
fi
if { [ -e "$dir" ] || [ -L "$dir" ]; } && { [ ! -d "$dir" ] || [ -n "$(ls -A "$dir")" ]; }; then
    echo "ohmyzsh: $dir is there without oh-my-zsh.sh: move it aside, then plan again" >&2
    exit 1
fi
# invariant: of the person's git configuration, the clone keeps what brings it to this address: `http.*`, their proxy and
# certificates, for every address or for one; `url.*.insteadOf`, the address they read instead; `credential.*`, which signs
# them in there; and the ssh they name, for an address read by SSH. Any other key may name a program git would run, or
# change the files it writes. The keys go into a private file that goes with the script, so git itself applies them. The
# limits of a stalled clone stay those of this script.
unset GIT_DIR GIT_WORK_TREE GIT_TEMPLATE_DIR
clone='' watch=''
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
echo "$$" > "$tmp/.spwn-ohmyzsh"
# invariant: no trap runs when the system kills this script, so the next run takes the private files the last one left: only
# in a folder of this person that holds the name above, whose shell is gone, and only the files this script writes there.
for old in "${tmp%/*}"/*/.spwn-ohmyzsh; do
    at=${old%/*}
    if [ ! -f "$old" ] || [ -L "$old" ] || [ -L "$at" ]; then continue; fi
    [ "$(find "$at" -prune -type d -user "$(id -un)" -print)" = "$at" ] || continue
    read -r by < "$old" || continue
    case $by in '' | *[!0-9]*) continue ;; esac
    if kill -0 "$by"; then continue; fi
    rm -f "$at/gitconfig" "$at/credentials" "$at/over" "$old"
    rmdir "$at" || :
done 2> /dev/null
# invariant: the watch is ended by KILL: a shell just forked may still hold the trap of this one, and would lose a TERM, so
# the script would wait for it as long as its limit.
trap 'kill $clone 2> /dev/null; kill -KILL $watch 2> /dev/null; exit 1' HUP INT TERM
person() { git -C / config "$@" 2> /dev/null; }
# invariant: no name and no value of a key is ever a word of a command, for either may hold a token: they go from git to the
# file by a pipe. Git gives the address read instead to a program of its own as a word, so a name and a password in one go
# into a file of credentials in its place. A line break in a value is kept as git writes it, and a key with no value at
# all, which is true, stays without one, since an empty one is false.
(
    umask 077
    : > "$tmp/gitconfig"
    person -z --get-regexp '^(credential|http)[.]|^url[.].*[.]insteadof$|^ssh[.]variant$' | tr '\000\n' '\n\001' | LC_ALL=C awk -v folder="$tmp" '
        function quoted(text) { gsub(/["\\]/, "\\\\&", text); gsub(/\001/, "\\n", text); return "\"" text "\"" }
        function ours() { if (signed != "") print "\thelper = " quoted("store --file=\047" folder "/credentials\047") }
        {
            cut = index($0, "\001"); key[NR] = cut ? substr($0, 1, cut - 1) : $0
            valued[NR] = cut; value[NR] = cut ? substr($0, cut + 1) : ""
            if (key[NR] !~ /^url[.]/ || index("https://github.com/ohmyzsh/ohmyzsh.git", value[NR]) != 1 || length(value[NR]) <= longest) next
            longest = length(value[NR]); signed = ""
            if (match(key[NR], /^url[.]https?:\/\/[^\/@]*@/)) {
                base = substr(key[NR], 5, RLENGTH - 5); host = substr(key[NR], RLENGTH + 1); sub(/[\/].*|[.]insteadof$/, "", host)
                signed = base (base ~ /:\/\/.*:/ ? "" : ":") "@" host
            }
        }
        END {
            if (signed != "") { print signed > (folder "/credentials"); print "[credential]"; ours() }
            for (at = 1; at <= NR; at++) {
                name = key[at]
                if (name ~ /[.]lowspeed(limit|time)$/) continue
                if (name ~ /^url[.]https?:\/\/[^\/@]*@/) { scheme = name ~ /^url[.]https/ ? "https://" : "http://"; sub(/^url[.]https?:\/\/[^\/@]*@/, "", name); name = "url." scheme name }
                match(name, /[^.]*$/); last = substr(name, RSTART); dot = index(name, ".")
                part = substr(name, dot + 1, RSTART - dot - 2)
                print "[" substr(name, 1, dot - 1) (part == "" ? "" : " " quoted(part)) "]"
                print "\t" last (valued[at] ? " = " quoted(value[at]) : "")
                if (last == "helper" && valued[at] && value[at] == "") ours()
            }
        }' >> "$tmp/gitconfig"
)
ssh=$(person --get core.sshCommand) || ssh=
if [ -z "${GIT_SSH_COMMAND:-}" ] && [ -z "$ssh" ] && [ -z "${GIT_SSH:-}" ]; then ssh='ssh -o BatchMode=yes'; fi
if [ -z "${GIT_SSH_COMMAND:-}" ] && [ -n "$ssh" ]; then export GIT_SSH_COMMAND="$ssh"; fi
unset GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$tmp/gitconfig" GIT_TERMINAL_PROMPT=0
# invariant: a clone that stalls for a minute stops, and no clone lasts more than ten: git has no such limit of its own.
# What git says of a failure may name the person's proxy or the address they read instead, so it is not shown.
git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 clone --depth 1 https://github.com/ohmyzsh/ohmyzsh.git "$dir" 2> /dev/null &
clone=$!
(
    left=600
    while [ "$left" -gt 0 ]; do
        sleep 1
        left=$((left - 1))
    done
    : > "$tmp/over"
    kill "$clone"
) > /dev/null 2>&1 &
watch=$!
got=0
wait "$clone" 2> /dev/null || got=$?
{ kill -KILL "$watch" && wait "$watch"; } 2> /dev/null || :
if [ -e "$tmp/over" ]; then
    echo "ohmyzsh: its clone from github.com took more than 10 minutes and was stopped. Nothing was installed. Plan again when the network is faster" >&2
    exit 1
fi
if [ "$got" -ne 0 ]; then
    echo "ohmyzsh: git could not clone it from github.com. Nothing was installed. Run \`git ls-remote https://github.com/ohmyzsh/ohmyzsh.git\` to see why: the network, or the proxy, certificates, insteadOf address or ssh of your git configuration. Then plan again" >&2
fi
exit "$got"
