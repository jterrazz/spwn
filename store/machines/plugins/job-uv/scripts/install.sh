set -eu
umask 077
# invariant: a command is the system's before it is one in the home, where only the job's own tools are looked for.
export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"
test "$(uname -m)" = aarch64
root=job-uv-0.14.0-edc875e1
names='uv uvx'
fetch() {
    curl -q --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --connect-timeout 20 --speed-limit 1000 --speed-time 60 --max-time 1200 --max-filesize 1073741824 --retry 3 --retry-max-time 1200 "$1" -o "$3" ||
        stop "The download from $1 did not come whole: no answer, too slow or too large. Nothing was installed. Apply the job again later."
    echo "$2  $3" | sha256sum -c - > /dev/null 2>&1 || stop "The download from $1 is not the file this job expects. Nothing was installed. Apply the job again later."
}
build() {
    fetch https://github.com/astral-sh/uv/releases/download/0.14.0/uv-aarch64-unknown-linux-gnu.tar.gz 8c02faed8eca1fba99194a9ee56c4795ff78d894bb28559cc2898257d7a88fef archive
    tar -xzf archive --strip-components=1 -C tools/bin
}
# invariant: a folder is placed whole or not at all, and nothing on the way that is not of this job is touched.
cd "$HOME"
share="$HOME/.local/share"
family="${root%%-[0-9]*}"
stage="$share/.$family.part"
shown_home='~'
stop() { echo "$1" >&2; exit 1; }
whole() {
    test -f "$1/.whole" || return 1
    for name in $names; do test -x "$1/bin/$name" || return 1; done
}
mkdir -p "$share" "$HOME/.local/bin"
ours() {
    link="$HOME/.local/bin/$1"
    if [ -L "$link" ]; then
        case "$(readlink "$link")" in
            "$share/$family-"[0-9]*"/bin/$1") ;;
            *) stop "$shown_home/.local/bin/$1 leads somewhere else. Move it, then apply the job again." ;;
        esac
    elif [ -e "$link" ]; then
        stop "$shown_home/.local/bin/$1 is not from this job. Move it, then apply the job again."
    fi
}
# invariant: a move lands at the name given and never inside a folder there, on Linux and on a Mac alike.
place() {
    if [ -e "$2" ] || [ -L "$2" ]; then
        stop "$2 appeared while the job was installing. Move it, then apply the job again."
    fi
    mv "$1" "$2"
}
for name in $names; do ours "$name"; done
if [ -L "$share/$root" ] || { [ -e "$share/$root" ] && [ ! -f "$share/$root/.whole" ]; }; then
    stop "$shown_home/.local/share/$root is not from this job. Move it, then apply the job again."
fi
# invariant: the scratch folder is removed only while nothing is mounted in it, as the system lists it: a folder of the
# person mounted there would lose its files. A list that cannot be read is a doubt, and the folder stays.
free() {
    if [ -L "$stage" ] || [ ! -d "$stage" ]; then return 0; fi
    HERE=$(cd -P -- "$stage" && pwd -P) awk '
        BEGIN { here = ENVIRON["HERE"]; gsub(/\\/, "\\134", here); gsub(/ /, "\\040", here) }
        $5 !~ "^/" || $5 == here || index($5, here "/") == 1 { held = 1 }
        END { exit held || NR == 0 }' /proc/self/mountinfo
}
free || stop "Something is mounted in ~/.local/share/.$family.part. Unmount it, then apply the job again."
trap 'if free; then rm -rf -- "$stage"; fi' EXIT
rm -rf -- "$stage"
if ! whole "$share/$root"; then
    mkdir -p "$stage/tools/bin" "$stage/home"
    cd "$stage"
    # invariant: the package managers read no setting of the person's: their home is the scratch folder while they build.
    person="$HOME"
    unset BASH_ENV CURL_HOME ENV NODE_OPTIONS NODE_PATH PYTHONHOME PYTHONPATH XDG_CONFIG_HOME
    export HOME="$stage/home"
    build
    export HOME="$person"
    : > tools/.whole
    whole tools || stop "The downloaded tools are incomplete. Apply the job again."
    sync -f .
    if [ -e "$share/$root" ]; then
        n=1
        while [ -e "$share/$root.aside-$n" ]; do n=$((n + 1)); done
        place "$share/$root" "$share/$root.aside-$n"
    fi
    place tools "$share/$root"
    cd "$HOME"
fi
for name in $names; do
    ours "$name"
    if [ "$(readlink "$link" || true)" != "$share/$root/bin/$name" ]; then
        ln -sfn "$share/$root/bin/$name" "$link"
    fi
done
