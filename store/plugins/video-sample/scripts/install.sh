set -eu
umask 077
test "$(uname -m)" = aarch64
root=job-hyperframes-0.10.41-2b5451b6
names='hyperframes'
fetch() {
    curl --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --retry 3 "$1" -o "$3"
    echo "$2  $3" | sha512sum -c - > /dev/null 2>&1 || stop "The download from $1 is not the file this job expects. Nothing was installed. Apply the job again later."
}
build() {
    export HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_SKIP_SKILLS=1
    fetch https://registry.npmjs.org/hyperframes/-/hyperframes-0.10.41.tgz 900c1683c42f4deaf6770c520ead051e6f5640fa2f2ac8d30c75a7ec889381e36b7b7e0566cfa0949da09f24b488e88c23c86655f93eb7bf7233c2da1dc02f80 hyperframes.tgz
    npm install --prefix tools --ignore-scripts --no-audit --no-fund ./hyperframes.tgz
    tools/node_modules/.bin/hyperframes telemetry disable
    cat > tools/bin/hyperframes <<'LAUNCH'
#!/bin/sh
set -eu
here="$(dirname "$(dirname "$(readlink -f "$0")")")"
export HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_SKIP_SKILLS=1
export HYPERFRAMES_BROWSER_PATH="$HOME/.local/bin/chromium"
exec "$here/node_modules/.bin/hyperframes" "$@"
LAUNCH
    chmod 700 tools/bin/hyperframes
}
# invariant: a folder is placed whole or not at all, and nothing on the way that is not of this job is touched.
cd "$HOME"
share="$HOME/.local/share"
family="${root%%-[0-9]*}"
stage="$share/.$family.part"
stop() { echo "$1" >&2; exit 1; }
whole() {
    test -f "$1/.whole" || return 1
    for name in $names; do test -x "$1/bin/$name" || return 1; done
}
mkdir -p "$share" "$HOME/.local/bin"
for name in $names; do
    link="$HOME/.local/bin/$name"
    if [ -L "$link" ]; then
        case "$(readlink "$link")" in
            "$share/$family-"[0-9]*"/bin/$name") ;;
            *) stop "~/.local/bin/$name leads somewhere else. Move it, then apply the job again." ;;
        esac
    elif [ -e "$link" ]; then
        stop "~/.local/bin/$name is not from this job. Move it, then apply the job again."
    fi
done
if [ -L "$share/$root" ] || { [ -e "$share/$root" ] && [ ! -f "$share/$root/.whole" ]; }; then
    stop "~/.local/share/$root is not from this job. Move it, then apply the job again."
fi
trap 'rm -rf -- "$stage"' EXIT
rm -rf -- "$stage"
if ! whole "$share/$root"; then
    mkdir -p "$stage/tools/bin"
    cd "$stage"
    build
    : > tools/.whole
    whole tools || stop "The downloaded tools are incomplete. Apply the job again."
    sync -f .
    if [ -e "$share/$root" ]; then
        n=1
        while [ -e "$share/$root.aside-$n" ]; do n=$((n + 1)); done
        mv -T "$share/$root" "$share/$root.aside-$n"
    fi
    mv -T tools "$share/$root"
    cd "$HOME"
fi
for name in $names; do
    link="$HOME/.local/bin/$name"
    if [ "$(readlink "$link" || true)" != "$share/$root/bin/$name" ]; then
        ln -sfnT "$share/$root/bin/$name" "$link"
    fi
done
