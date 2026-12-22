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
# invariant: of the person's git configuration, the clone takes their proxy and certificates alone: any other key may
# name a program git would run, or change the files it writes.
kept() { git -C / config "$@" 2> /dev/null || :; }
proxy=$(kept --get http.proxy)
authority=$(kept --type=path --get http.sslCAInfo)
authorities=$(kept --type=path --get http.sslCAPath)
if [ -n "$proxy" ]; then export https_proxy="$proxy"; fi
if [ -n "$authority" ]; then export GIT_SSL_CAINFO="$authority"; fi
if [ -n "$authorities" ]; then export GIT_SSL_CAPATH="$authorities"; fi
unset GIT_DIR GIT_WORK_TREE GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS GIT_TEMPLATE_DIR
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0
# invariant: a clone that stalls for a minute stops, and no clone lasts more than ten: git has no such limit of its own.
git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 clone --depth 1 https://github.com/ohmyzsh/ohmyzsh.git "$dir" &
clone=$!
(
    left=600
    while [ "$left" -gt 0 ]; do
        sleep 1
        left=$((left - 1))
    done
    kill "$clone"
) > /dev/null 2>&1 &
watch=$!
got=0
wait "$clone" 2> /dev/null || got=$?
{ kill "$watch" && wait "$watch"; } 2> /dev/null || :
if [ "$got" -ne 0 ]; then
    echo "ohmyzsh: its clone from github.com did not end well, or took more than 10 minutes. Nothing was installed. Plan again later" >&2
fi
exit "$got"
