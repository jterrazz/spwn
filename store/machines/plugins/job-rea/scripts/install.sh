set -eu
umask 077
# invariant: a command is the system's before it is one in the home, where only the job's own tools are looked for.
export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"
test "$(uname -m)" = aarch64
root=job-rea-7.2.0-cf759fc5
names='rea rea-check rea-source apktool kuna wasm-objdump wasm-validate wasm2wat wat2wasm'
fetch() {
    curl -q --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --connect-timeout 20 --speed-limit 1000 --speed-time 60 --max-time 1200 --max-filesize 1073741824 --retry 3 --retry-max-time 1200 "$1" -o "$3" ||
        stop "The download from $1 did not come whole: no answer, too slow or too large. Nothing was installed. Apply the job again later."
    echo "$2  $3" | sha512sum -c - > /dev/null 2>&1 || stop "The download from $1 is not the file this job expects. Nothing was installed. Apply the job again later."
}
build() {
    fetch https://registry.npmjs.org/rea-agents/-/rea-agents-7.2.0.tgz 708e6adcf84d1c886fa4ab58dedaa420371d7e8efd4b681c337c6dcf3924cf5618a84c9f93bbafbb6d2788b0aabccab24b811e974ddc11fc73837c63f0abb8a6 rea.tgz
    mkdir tools/rea
    tar -xzf rea.tgz --strip-components=1 -C tools/rea
    test -s tools/rea/scripts/rea.mjs
    # invariant: read the matching release sources offline. Only the packaged CLI is executed.
    fetch https://codeload.github.com/morluto/rea/tar.gz/b945c9c83362fc49e12082378d09f77b2a386544 48412c0538c63740a9ed84325202ed92ee12e17cd53045a9d65c1a963117a8a6fccdacddca262ec27ed93057541c34d528dff480393fd3f667ab7d8c283b9637 source.tgz
    mkdir tools/source
    tar -xzf source.tgz --strip-components=1 -C tools/source
    test -s tools/source/package.json
    test -s tools/source/docs/README.md
    cat > tools/bin/rea-source <<'SOURCE'
#!/bin/sh
set -eu
here="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$0")")")"
echo "$here/source"
SOURCE
    chmod 700 tools/bin/rea-source
    fetch https://github.com/Noelo-Lab/kuna/releases/download/v1.1000/kuna-v1.1000-linux-arm64.tar.gz e939301e5d3f495ed74463dba28edde98896c2f1f6d7908c9dd7dfacb72148093f17811fde6bbd2c9f7087dce1fcf6a424a38d968c954ddd34b74c1c9ce5d19f kuna.tgz
    mkdir tools/kuna
    tar -xzf kuna.tgz --strip-components=1 -C tools/kuna
    test -x tools/kuna/kuna
    test -s tools/kuna/LICENSE && test -s tools/kuna/NOTICE || stop 'Kuna is missing its license or notice.'
    ln -s ../kuna/kuna tools/bin/kuna
    fetch https://github.com/WebAssembly/wabt/releases/download/1.0.42/wabt-1.0.42-linux-arm64.tar.gz f4f910cb6d0f6877de657e7ab87658775e5879fdf6ea6d2795314b50c75467b17ce4d5d3d73d4203a045dd94c6d4a233394b8da3a05a2106fb5e1b003c5c6ada wabt.tgz
    mkdir tools/wabt
    tar -xzf wabt.tgz --strip-components=1 -C tools/wabt
    for cmd in wasm-objdump wasm-validate wasm2wat wat2wasm; do
        test -x "tools/wabt/bin/$cmd"
        ln -s "../wabt/bin/$cmd" "tools/bin/$cmd"
    done
    fetch https://github.com/iBotPeaches/Apktool/releases/download/v3.0.3/apktool_3.0.3.jar db981572137fe44f2de7315f8b016317ac5251343b79dbe9127f130cd49316ff4b70891e8264f62cb1b3d5c694de8e8f95f65ab0611533b61646fe03b3c39298 tools/apktool.jar
    fetch https://github.com/1013503897/jadx-headless-mcp/releases/download/v0.8.0/jadx-headless-mcp-0.8.0-all.jar fdbee2bb84caef8a784e727ff9eaa45e2b0d95f6a22a82e24fe698d615a7dd94194e47506da15690df94ecd657738a78ed44506bb26e637370b47c37e356461d tools/jadx-headless-mcp-0.8.0-all.jar
    cat > tools/bin/apktool <<'ANDROID'
#!/bin/sh
set -eu
here="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$0")")")"
bin="$(/usr/bin/dirname "$(/usr/bin/dirname "$here")")/bin"
exec "$bin/java" -Djava.awt.headless=true -jar "$here/apktool.jar" "$@"
ANDROID
    chmod 700 tools/bin/apktool
    cat > tools/bin/rea <<'LAUNCH'
#!/bin/sh
set -eu
here="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$0")")")"
bin="$(/usr/bin/dirname "$(/usr/bin/dirname "$here")")/bin"
unset NODE_OPTIONS NODE_PATH
export REA_KUNA_COMMAND="${REA_KUNA_COMMAND:-$here/bin/kuna}"
export REA_WABT_BIN_DIRECTORY="${REA_WABT_BIN_DIRECTORY:-$here/wabt/bin}"
export REA_APKTOOL_COMMAND="${REA_APKTOOL_COMMAND:-$here/bin/apktool}"
export REA_JADX_MCP_JAR="${REA_JADX_MCP_JAR:-$here/jadx-headless-mcp-0.8.0-all.jar}"
export REA_SIGROK_COMMAND="${REA_SIGROK_COMMAND:-/usr/bin/sigrok-cli}"
export REA_YARA_COMMAND="${REA_YARA_COMMAND:-/usr/bin/yara}"
export REA_TSHARK_COMMAND="${REA_TSHARK_COMMAND:-/usr/bin/tshark}"
export REA_CAPINFOS_COMMAND="${REA_CAPINFOS_COMMAND:-/usr/bin/capinfos}"
if [ -x "$bin/ghidra-headless" ]; then
    provider="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$bin/ghidra-headless")")")"
    export JAVA_HOME="${JAVA_HOME:-$provider/jdk}"
    export GHIDRA_INSTALL_DIR="${GHIDRA_INSTALL_DIR:-$provider/ghidra}"
fi
# invariant: run the sample away from packages and settings in the person's home.
if [ -n "${JOB_ROOM-}" ]; then
    /usr/bin/ln -sfnT "$here" "$JOB_ROOM/tools"
    here="$JOB_ROOM/tools"
    export NODE_OPTIONS='--preserve-symlinks --preserve-symlinks-main'
fi
exec "$bin/node" --no-global-search-paths "$here/rea/scripts/rea.mjs" "$@"
LAUNCH
    cat > tools/bin/rea-check <<'CHECK'
#!/bin/sh
set -u
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin
bin="$HOME/.local/bin"
room=$(mktemp -d /tmp/rea-check.XXXXXX) || exit 1
trap 'rm -rf -- "$room"' EXIT
trap 'exit 1' HUP INT TERM
cd "$room" || exit 1

# invariant: a check reads its own inputs in an empty home, even when the person has brought other tools and settings.
alone() {
    env -i HOME="$room" JOB_ROOM="$room" TMPDIR="$room" PATH="$PATH" LANG=C.UTF-8 \
        timeout -k 2 40 "$@" < /dev/null 2>/dev/null
}
readers() {
    for name; do
        if ! command -v "$name" >/dev/null; then
            reason="missing $name"
            return 1
        fi
    done
}
installed() {
    for name; do
        if [ ! -x "$bin/$name" ]; then
            reason="missing $name"
            return 1
        fi
    done
}
skill() {
    reason='REA skill'
    source=$(alone "$bin/rea-source") || return 1
    original="$source/.agents/skills/reverse-engineer-anything"
    copy="$HOME/.claude/skills/reverse-engineer-anything"
    [ -d "$copy" ] && [ ! -L "$copy" ] && [ -f "$copy/SKILL.md" ] && [ ! -L "$copy/SKILL.md" ] || return 1
    alone cmp -s "$original/SKILL.md" "$copy/SKILL.md" || return 1
    reason='REA skill reference'
    [ -d "$copy/references" ] && [ ! -L "$copy/references" ] || return 1
    for page in "$original"/references/*.md; do
        file="$copy/references/${page##*/}"
        [ -f "$page" ] && [ -f "$file" ] && [ ! -L "$file" ] || return 1
        alone cmp -s "$page" "$file" || return 1
    done
}
native() {
    readers abidiff clang cmake file gdb llvm-nm llvm-objdump llvm-readobj ninja nm objdump pahole pkg-config readelf strings || return 1
    printf '%s\n' 'int palette_version(void) { return 1; }' > color.c || return 1
    reason='Clang could not build the test library'
    alone clang -fPIC -nostdlib -shared color.c -o color.so || return 1
    reason='REA could not identify the test library'
    alone "$bin/rea" inspect-artifact "$room/color.so" --json > identity.json || {
        if [ "$?" = 124 ]; then reason='REA timed out'; fi
        return 1
    }
    alone jq -e '.subject.identity | .format == "elf" and .architecture == "arm64"' identity.json >/dev/null || return 1
    reason='LLVM could not read the public name'
    names=$(alone llvm-nm --dynamic --extern-only --defined-only --format=just-symbols color.so) &&
        [ "$names" = palette_version ]
}
formats() {
    readers aapt bsdtar capinfos exiftool plistutil prlimit protoc ps python3 sigrok-cli sqlite3 tshark unzip xmllint xxd yara zip zstd || return 1
    installed jar java javac javap wasm-objdump wasm-validate wasm2wat wat2wasm || return 1
    reason='Python file readers'
    alone python3 -IB -c 'import elftools, macholib, magic, pefile' || return 1
    reason='SQLite query'
    value=$(alone sqlite3 -batch -init /dev/null :memory: 'SELECT 6 * 7') && [ "$value" = 42 ] || return 1
    printf '%s\n' 'public class Color { public static int shade() { return 42; } }' > Color.java || return 1
    reason='Java archive'
    alone "$bin/javac" -proc:none Color.java || return 1
    alone "$bin/jar" --create --file color.jar Color.class || return 1
    alone "$bin/javap" -classpath color.jar -public Color > methods || return 1
    grep -Fq 'public static int shade();' methods || return 1
    printf '%s\n' '(module)' > color.wat || return 1
    reason='WebAssembly module'
    alone "$bin/wat2wasm" color.wat -o color.wasm || return 1
    alone "$bin/wasm-validate" color.wasm || return 1
    alone "$bin/wasm-objdump" -h color.wasm > headers || return 1
    alone "$bin/wasm2wat" color.wasm > result.wat && grep -Fq '(module' result.wat
}
probe() {
    alone "$bin/rea" "$@" > provider.json || {
        if [ "$?" = 124 ]; then reason="$reason timed out"; fi
        return 1
    }
}
providers() {
    installed wat2wasm apktool ghidra-headless kuna || return 1
    reason='WABT module'
    printf '%s\n' '(module (func (export "shade") (result i32) i32.const 42))' > sample.wat || return 1
    alone "$bin/wat2wasm" sample.wat -o sample.wasm || return 1
    probe inspect-wasm-artifact "$room/sample.wasm" --format json || return 1
    alone jq -e '.normalized_result | .tool_profile.release == "1.0.42" and any(.interface.entries[]; .name == "shade")' provider.json >/dev/null || return 1
    reason='Apktool version'
    probe inspect-apktool-client --json || return 1
    alone jq -e '.normalized_result.client.apktool_version == "3.0.3"' provider.json >/dev/null || return 1
    reason='JADX and JDK'
    probe doctor --provider jadx --json || return 1
    alone jq -e '.healthy == true and any(.scope_checks[]; .name == "jadx" and .ok == true)' provider.json >/dev/null || return 1
    reason='Kuna'
    probe doctor --provider kuna --json || return 1
    alone jq -e '.healthy == true and any(.scope_checks[]; .name == "kuna-installation" and .ok == true) and all(.scope_checks[]; .ok == true)' provider.json >/dev/null || return 1
    reason='Ghidra and JDK'
    probe doctor --provider ghidra --json || return 1
    alone jq -e '.healthy == true and any(.scope_checks[]; .name == "ghidra" and .ok == true)' provider.json >/dev/null
}
check() {
    reason=
    case "$1" in
        rea-ready)
            reason='REA version'
            version=$(alone "$bin/rea" --version) && [ "$version" = 7.2.0 ] || return 1
            reason='REA source or manual'
            source=$(alone "$bin/rea-source") && [ -s "$source/package.json" ] && [ -s "$source/docs/README.md" ]
            ;;
        rea-skill-ready) skill ;;
        analysis-ready) native ;;
        formats-ready) formats ;;
        providers-ready) providers ;;
        *) exit 2 ;;
    esac
}
if [ "$#" = 0 ]; then set -- rea-ready rea-skill-ready analysis-ready formats-ready providers-ready; fi
status=0
for item; do
    if check "$item"; then
        printf '%s: ok\n' "$item"
    else
        printf '%s: broken%s\n' "$item" "${reason:+ ($reason)}"
        status=1
    fi
done
exit "$status"
CHECK
    chmod 700 tools/bin/rea tools/bin/rea-check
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
