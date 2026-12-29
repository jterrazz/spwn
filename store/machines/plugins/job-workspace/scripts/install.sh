set -eu
umask 077
# invariant: a command is the system's before it is one in the home, where only the job's own tools are looked for.
export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"
test "$(uname -m)" = aarch64
root=job-workspace-2.1.352-1.4.0-11f5a20e
names='claude rtk job-check job-sample'
fetch() {
    curl -q --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --connect-timeout 20 --speed-limit 1000 --speed-time 60 --max-time 1200 --max-filesize 1073741824 --retry 3 --retry-max-time 1200 "$1" -o "$3" ||
        stop "The download from $1 did not come whole: no answer, too slow or too large. Nothing was installed. Apply the job again later."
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
here="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$0")")")"
export RTK_TELEMETRY_DISABLED=1
exec "$here/rtk" "$@"
LAUNCH
    chmod 700 tools/bin/rtk
    cat > tools/bin/claude <<'LAUNCH'
#!/bin/sh
set -eu
here="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$0")")")"
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1
export DISABLE_TELEMETRY=1 DISABLE_ERROR_REPORTING=1 DO_NOT_TRACK=1
export CLAUDE_CODE_ENABLE_TELEMETRY=0 OTEL_SDK_DISABLED=true
exec "$here/claude" "$@"
LAUNCH
    chmod 700 tools/bin/claude
    cat > tools/bin/job-check <<'LAUNCH'
#!/bin/sh
# invariant: each test gives one tool a real task in an empty folder that is also its home, and says whether it did it:
# no file of the person's is run, and Claude alone is shown the home, for its sign-in.
set -u
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin
bin="$HOME/.local/bin"
room=$(mktemp -d /tmp/job-check.XXXXXX) || exit 1
aside=
trap 'rm -rf -- "$room" ${aside:+"$aside"}' EXIT
trap 'exit 1' HUP INT TERM
cd "$room" || exit 1
under() {
    home="$1"
    shift
    env -i HOME="$home" JOB_ROOM="$room" TMPDIR="$room" PATH="$PATH" LANG=C.UTF-8 DO_NOT_TRACK=1 \
        OTEL_SDK_DISABLED=true PYTHONNOUSERSITE=1 PYTHONSAFEPATH=1 \
        timeout -k 2 40 "$@" < /dev/null 2> /dev/null
}
alone() { under "$room" "$@"; }
says() {
    want="$1"
    shift
    said=$(alone "$@") && [ "$said" = "$want" ]
}
works() {
    case "$1" in
        browser-ready)
            # invariant: the page is opened as a person opens it, by the browser with its sandbox, which no word here turns
            # off, then by agent-browser where the machine has it.
            page='data:text/html,<body><script>document.body.textContent=6*7</script>'
            said=$(alone "$bin/chromium" --disable-gpu --dump-dom "$page") || return 1
            case "$said" in *'<body>42</body>'*) ;; *) return 1 ;; esac
            test -x "$bin/agent-browser" || return 0
            mkdir -p .local/bin && ln -s "$bin/chromium" .local/bin/chromium || return 1
            alone "$bin/agent-browser" open "$page" > /dev/null && said=$(alone "$bin/agent-browser" get text body)
            opened=$?
            alone "$bin/agent-browser" close > /dev/null
            test "$opened" = 0 && test "$said" = 42
            ;;
        compiler-ready)
            cat > answer.c <<'CODE'
#include <stdio.h>
int main(void) { return puts("42") < 0; }
CODE
            alone gcc answer.c -o answer || return 1
            says 42 ./answer && return 0
            # invariant: a machine may forbid programs in /tmp. The build then runs beside the tools of the job, where
            # programs do run, so only a compiler that builds wrong is said broken.
            aside=$(mktemp -d "$HOME/.local/share/.job-check.XXXXXX") || return 1
            cp answer "$aside/answer" && says 42 "$aside/answer"
            ;;
        docker-daemon)
            said=$(alone docker version --format '{{.Server.Version}}') || return 1
            case "$said" in [0-9]*) ;; *) return 1 ;; esac
            ;;
        duckdb-answers) says 42 "$bin/duckdb" -init /dev/null -csv -noheader :memory: -c 'SELECT 6 * 7' ;;
        encoder-ready)
            alone ffmpeg -v error -f lavfi -i testsrc=duration=1:rate=5 -c:v libx264 film.mp4 &&
                test -s film.mp4 &&
                says 5 ffprobe -v error -count_frames -show_entries stream=nb_read_frames -of csv=p=0 film.mp4
            ;;
        fonts-ready) said=$(alone fc-list --format=.) && test -n "$said" ;;
        hyperframes-doctor)
            alone "$bin/hyperframes" doctor --json > doctor.json && test -s doctor.json &&
                alone jq -e '.ok == true' doctor.json > /dev/null
            ;;
        hyperframes-telemetry) alone jq -e '.telemetryEnabled == false' "$HOME/.hyperframes/config.json" > /dev/null ;;
        jupyter-kernel)
            lab=$(readlink -f "$bin/jupyter-lab") || return 1
            alone "$(dirname "$lab")/python" -I -c 'from nbclient import NotebookClient
from nbformat.v4 import new_code_cell, new_notebook
cell = new_code_cell("""import matplotlib
matplotlib.use("agg")
from matplotlib import pyplot
pyplot.bar(["a", "b"], [6, 7])
pyplot.savefig("chart.png")
6 * 7""")
book = new_notebook(cells=[cell])
NotebookClient(book, kernel_name="python3").execute()
answer = book.cells[0].outputs[-1].data["text/plain"]
raise SystemExit(answer != "42" or not open("chart.png", "rb").read())' > /dev/null
            ;;
        ocr-ready)
            # value: the number 42 drawn in dots, which the reader has to read back.
            awk 'BEGIN {
                print "P1\n180 150"
                split("0001001110 0011010001 0101000001 1001000010 1111100100 0001001000 0001011111", row, " ")
                for (y = 0; y < 150; y++) {
                    line = ""
                    for (x = 0; x < 180; x++) line = line (substr("0000" row[int(y / 10) - 3], int(x / 10) + 1, 1) == "1" ? "1 " : "0 ")
                    print line
                }
            }' > number.pbm
            says 42 tesseract number.pbm - --psm 7
            ;;
        spreadsheet-ready)
            echo '6,7' > a.csv
            alone soffice --headless --convert-to pdf --outdir . a.csv > /dev/null && test -s a.pdf
            ;;
        *) exit 2 ;;
    esac
}
if [ "${1-}" = claude-auth ]; then
    said=$(under "$HOME" "$bin/claude" auth status)
    case "$?$said" in
        0*'"loggedIn": true'*) echo "$1: signed in" ;;
        *'"loggedIn": false'*) echo "$1: signed out" ;;
        *) echo "$1: broken" ;;
    esac
elif works "${1-}"; then
    echo "$1: works"
else
    echo "$1: broken"
fi
LAUNCH
    cat > tools/bin/job-sample <<'LAUNCH'
#!/bin/sh
set -eu
exec /usr/bin/env -i HOME="$HOME" LANG=C.UTF-8 PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"     sh "$HOME/.local/share/job-sample/run.sh"
LAUNCH
    chmod 700 tools/bin/job-check tools/bin/job-sample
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
