set -eu
umask 077
# invariant: a command is the system's before it is one in the home, where only the job's own tools are looked for.
export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"
test "$(uname -m)" = aarch64
root=job-ghidra-12.2-d4870d16
names='ghidra-headless java javac javap jar'
fetch() {
    curl -q --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --connect-timeout 20 --speed-limit 1000 --speed-time 60 --max-time 1200 --max-filesize 1073741824 --retry 3 --retry-max-time 1200 "$1" -o "$3" ||
        stop "The download from $1 did not come whole: no answer, too slow or too large. Nothing was installed. Apply the job again later."
    echo "$2  $3" | sha512sum -c - > /dev/null 2>&1 || stop "The download from $1 is not the file this job expects. Nothing was installed. Apply the job again later."
}
build() {
    fetch https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_aarch64_linux_hotspot_25.0.5.1_2.tar.gz 9d6f6f94cf40d56751cde261f87d80b0ea840fae30192bda4192266d138397d357c9c0746f8cde7a25d35c48ceba72cd1be628ddd05a38c86b9ae2a31b5cb176 jdk.tgz
    mkdir tools/jdk
    tar -xzf jdk.tgz --strip-components=1 -C tools/jdk
    for cmd in java javac javap jar; do
        test -x "tools/jdk/bin/$cmd"
        ln -s "../jdk/bin/$cmd" "tools/bin/$cmd"
    done
    fetch https://github.com/NationalSecurityAgency/ghidra/releases/download/Ghidra_12.2_build/ghidra_12.2_PUBLIC_20261016.zip 229b78c0a51fe705872eefc9bab5c4143c20a4806a4a906ba5fb4e8b3abe0ca61809b70b4a624b3c6221103908f9ad3071586a9c73cfb2edc4d9a0994bf81b59 ghidra.zip
    unzip -q ghidra.zip -d tools
    mv tools/ghidra_12.2_PUBLIC tools/ghidra
    # invariant: the release includes the source but its Linux executable is for x86. Build the matching ARM64 component here.
    component=tools/ghidra/Ghidra/Features/Decompiler
    cpp="$component/src/decompile/cpp"
    echo 'Building the Ghidra reader for Linux on ARM64. The first build can take several minutes.'
    env -i HOME="$HOME" PATH=/usr/bin:/bin LANG=C \
        make -s -j2 -C "$cpp" ARCH_TYPE= OSDIR=linux_arm_64 ghidra_opt > tools/ghidra-build.log 2>&1 || {
        tail -n 12 tools/ghidra-build.log >&2
        stop 'Ghidra could not be built. Check the compiler output and available disk space, then apply the job again.'
    }
    mkdir -p "$component/os/linux_arm_64"
    chmod 700 "$cpp/ghidra_opt"
    mv "$cpp/ghidra_opt" "$component/os/linux_arm_64/decompile"
    rm -rf -- "$cpp/ghi_opt"
    cat > tools/bin/ghidra-headless <<'LAUNCH'
#!/bin/sh
set -eu
here="$(/usr/bin/dirname "$(/usr/bin/dirname "$(/usr/bin/readlink -f "$0")")")"
export JAVA_HOME="$here/jdk" PATH="$here/jdk/bin:$PATH"
exec "$here/ghidra/support/analyzeHeadless" "$@"
LAUNCH
    chmod 700 tools/bin/ghidra-headless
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
