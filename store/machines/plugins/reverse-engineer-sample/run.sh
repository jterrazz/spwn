set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
rm -f -- report.md changes.json before.json after.json

# invariant: build only these two examples, away from the person's files and settings.
room=$(mktemp -d /tmp/job-sample.XXXXXX)
trap 'rm -rf -- "$room"' EXIT
export HOME="$room" LC_ALL=C
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. This sample runs offline.'

(
    cd "$room"
    cat > before.c <<'SOURCE'
int palette_version(void) { return 1; }
unsigned palette_rgb(unsigned rgb) { return rgb; }
SOURCE
    cat > after.c <<'SOURCE'
int palette_version(void) { return 2; }
unsigned palette_rgba(unsigned rgb, unsigned alpha) { return (rgb << 8) | (alpha & 255); }
SOURCE

    for build in before after; do
        clang -g -Wall -Werror -fPIC -nostdlib -shared -Wl,-soname,libpalette.so.1 "$build.c" -o "$build.so"
        JOB_ROOM="$room" rea inspect-artifact "$room/$build.so" --json > inspection
        jq -e '.subject.identity | select(.format == "elf" and .architecture == "arm64") | {format, architecture}' inspection > "$build.json"
        llvm-nm --dynamic --extern-only --defined-only --format=just-symbols "$build.so" > symbols
        sort -u symbols > "$build.txt"
    done
    comm -23 before.txt after.txt > removed
    comm -13 before.txt after.txt > added
    comm -12 before.txt after.txt > retained

    removed=$(cat removed)
    added=$(cat added)
    retained=$(cat retained)
    test "$removed" = palette_rgb
    test "$added" = palette_rgba
    test "$retained" = palette_version

    printf '{"removed":["%s"],"added":["%s"],"retained":["%s"]}\n' "$removed" "$added" "$retained" > changes.json
    {
        printf '%s\n\n' '# Why the old plug-in no longer loads'
        printf '%s\n\n' 'REA identified both libraries as ARM64 ELF files. LLVM read their public names.'
        printf 'Removed `%s`. Added `%s`. Both builds export `%s`.\n\n' "$removed" "$added" "$retained"
        printf '%s\n\n' 'A plug-in that needs the old name cannot find it in the new library. Restore the old function or update the caller to supply an alpha value.'
        printf '%s\n' 'Compare `before.txt` and `after.txt` for the names, then the two C files for the changed arguments. An unchanged name alone says nothing about behavior.'
    } > report.md
)

for output in before.c after.c before.so after.so before.txt after.txt before.json after.json changes.json report.md; do
    mv -f -- "$room/$output" "$output"
done
cat report.md
