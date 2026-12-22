set -eu
umask 077
test "$(uname -m)" = aarch64
root=job-workspace-2.1.352-1.4.0-093ef7a2
names='claude rtk job-check job-sample'
fetch() {
    curl --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --retry 3 "$1" -o "$3"
    echo "$2  $3" | sha256sum -c - > /dev/null 2>&1 || stop "The download from $1 is not the file this job expects. Nothing was installed. Apply the job again later."
}
build() {
    fetch https://downloads.claude.ai/claude-code-releases/2.1.352/linux-arm64/claude c8cb45c2b0d99c8ff8c8d5c82bee3164a367da500de74635afb656278edf8588 tools/claude
    chmod 700 tools/claude
    fetch https://github.com/rtk-ai/rtk/releases/download/v1.4.0/rtk-aarch64-unknown-linux-gnu.tar.gz cc57c1abe7d087bbcc161143d77551f1040ca07012d94d934d13f9db4f5c09f6 archive
    tar -xzf archive -C tools rtk
    cat > tools/bin/rtk <<'LAUNCH'
#!/bin/sh
set -eu
here="$(dirname "$(dirname "$(readlink -f "$0")")")"
export RTK_TELEMETRY_DISABLED=1
exec "$here/rtk" "$@"
LAUNCH
    chmod 700 tools/bin/rtk
    cat > tools/bin/claude <<'LAUNCH'
#!/bin/sh
set -eu
here="$(dirname "$(dirname "$(readlink -f "$0")")")"
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1
export DISABLE_TELEMETRY=1 DISABLE_ERROR_REPORTING=1 DO_NOT_TRACK=1
export CLAUDE_CODE_ENABLE_TELEMETRY=0 OTEL_SDK_DISABLED=true
exec "$here/claude" "$@"
LAUNCH
    chmod 700 tools/bin/claude
    cat > tools/bin/job-check <<'LAUNCH'
#!/bin/sh
# invariant: runs one named test of the tools, says whether it works and runs nothing else.
set -u
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
quiet() { timeout -k 2 40 "$@" > /dev/null 2>&1 < /dev/null; }
works() {
    case "$1" in
        browser-ready) quiet chromium --version ;;
        compiler-ready) quiet gcc --version ;;
        docker-daemon)
            timeout -k 2 40 docker version --format '{{if .Server}}{{.Server.Version}}{{end}}' | grep -q '[0-9]'
            ;;
        duckdb-answers)
            test "$(timeout -k 2 40 duckdb -init /dev/null -csv -noheader :memory: -c 'SELECT 6 * 7')" = 42
            ;;
        encoder-ready) quiet ffmpeg -version && quiet ffprobe -version ;;
        fonts-ready) test "$(timeout -k 2 40 fc-list --format=. | wc -c)" -gt 0 ;;
        hyperframes-doctor) timeout -k 2 40 hyperframes doctor --json | jq -e '.ok == true' > /dev/null ;;
        hyperframes-telemetry) quiet jq -e '.telemetryEnabled == false' "$HOME/.hyperframes/config.json" ;;
        jupyter-kernel)
            lab=$(readlink -f "$HOME/.local/bin/jupyter-lab") || return 1
            quiet "$(dirname "$lab")/python" -c 'from nbclient import NotebookClient
from nbformat.v4 import new_code_cell, new_notebook
book = new_notebook(cells=[new_code_cell("6 * 7")])
NotebookClient(book, kernel_name="python3").execute()
raise SystemExit(book.cells[0].outputs[0].data["text/plain"] != "42")'
            ;;
        ocr-ready) quiet tesseract --version ;;
        spreadsheet-ready) quiet soffice --headless --version ;;
        *) exit 2 ;;
    esac
}
if [ "${1-}" = claude-auth ]; then
    said=$(timeout -k 2 40 claude auth status 2> /dev/null)
    case "$said" in
        *'"loggedIn": true'*) echo "$1: signed in" ;;
        *'"loggedIn": false'*) echo "$1: signed out" ;;
        *) echo "$1: broken" ;;
    esac
elif works "${1-}" 2> /dev/null; then
    echo "$1: works"
else
    echo "$1: broken"
fi
LAUNCH
    cat > tools/bin/job-sample <<'LAUNCH'
#!/bin/sh
set -eu
export PATH="$HOME/.local/bin:$PATH"
exec sh "$HOME/.local/share/job-sample/run.sh"
LAUNCH
    chmod 700 tools/bin/job-check tools/bin/job-sample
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
