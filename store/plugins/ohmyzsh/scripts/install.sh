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
# certificates, for every address or for one; `url.*.insteadOf`, the address they read instead; and `credential.*`, which
# signs them in there. Any other key may name a program git would run, or change the files it writes. The keys go into a
# private file that goes with the script, so git itself applies them, and no value is a word of a command. The limits of a
# stalled clone stay those of this script.
unset GIT_DIR GIT_WORK_TREE GIT_TEMPLATE_DIR
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP INT TERM
(umask 077; : > "$tmp/gitconfig")
person() { git -C / config "$@" 2> /dev/null; }
quoted() { sed 's/[\\]/&&/g; s/"/\\"/g'; }
person --name-only --get-regexp '^(credential|http)[.]|^url[.].*[.]insteadof$' | awk '!/[.]lowspeed(limit|time)$/ && !seen[$0]++' | while IFS= read -r key; do
    section=${key%%.*} last=${key##*.}
    sub=${key#"$section."}
    sub=${sub%"$last"}
    sub=${sub%.}
    if [ -n "$sub" ]; then printf '[%s "%s"]\n' "$section" "$(printf '%s' "$sub" | quoted)"; else printf '[%s]\n' "$section"; fi
    # value: a key with no value at all is true, where an empty one is false.
    if [ -z "$(person --get "$key")" ] && [ "$(person --type=bool --get "$key")" = true ]; then
        printf '    %s\n' "$last"
    else
        person --get-all "$key" | quoted | sed "s/^/    $last = \"/; s/\$/\"/"
    fi
done >> "$tmp/gitconfig"
unset GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$tmp/gitconfig" GIT_TERMINAL_PROMPT=0
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes}"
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
{ kill "$watch" && wait "$watch"; } 2> /dev/null || :
if [ -e "$tmp/over" ]; then
    echo "ohmyzsh: its clone from github.com took more than 10 minutes and was stopped. Nothing was installed. Plan again when the network is faster" >&2
    exit 1
fi
if [ "$got" -ne 0 ]; then
    echo "ohmyzsh: git could not clone it from github.com. Nothing was installed. Run \`git ls-remote https://github.com/ohmyzsh/ohmyzsh.git\` to see why: the network, or the proxy, certificates or insteadOf address of your git configuration. Then plan again" >&2
fi
exit "$got"
