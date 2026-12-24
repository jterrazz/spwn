set -eu
# invariant: it writes one folder, ~/.local/share/qmd-2.9.0-2026-12-21, and the link ~/.local/bin/qmd to its program. What mise
# downloads on the way stays under ~/.cache.
umask 022
export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"
version=2.9.0
# invariant: qmd lets any 4.x of stdout-update in. Its makers published 4.1.1 on 2026-12-22 through their trusted
# publisher, with its provenance, then 4.1.2 the same day at 22:02 UTC by hand, with neither: mise refuses it, a trust
# downgrade. That check stays whole: every package is taken as it stood on this day, and none newer.
# invariant: the day, with this script, goes once the newest 4.x of stdout-update is published through the trusted
# publisher again, or 4.1.2 is withdrawn: `mise install npm:@tobilu/qmd` then passes alone, and `prefer` says mise.
day=2026-12-21
# invariant: the day is part of the folder's name, since another day is another copy.
root="$HOME/.local/share/qmd-$version-$day"
bin="$HOME/.local/bin"
program="$root/node_modules/.bin/qmd"
mise="$bin/mise"
test -x "$mise" || mise=$(command -v mise) || { echo 'qmd: mise installs it on Linux and is not there. Add @spwn/mise to the machine, then try again' >&2; exit 1; }
if [ -e "$bin/qmd" ] || [ -L "$bin/qmd" ]; then
    case "$(readlink "$bin/qmd" || true)" in
        "$HOME/.local/share/qmd-"*) ;;
        *) echo "qmd: $bin/qmd is another file, which Spwn leaves. Move it, then try again" >&2; exit 1 ;;
    esac
fi
mkdir -p "$HOME/.local/share" "$bin"
if [ ! -x "$program" ]; then
    d=$(mktemp -d "$HOME/.local/share/.qmd-new.XXXXXX")
    trap 'rm -rf -- "$d"' EXIT
    "$mise" -C / --yes install-into "npm:@tobilu/qmd[minimum_release_age=$day]@$version" "$d/qmd"
    test -x "$d/qmd/node_modules/.bin/qmd" || { echo "qmd: mise left no program at node_modules/.bin/qmd, as it does when its setting npm.package_manager names another tool than npm. Run 'mise settings unset npm.package_manager', then try again" >&2; exit 1; }
    "$d/qmd/node_modules/.bin/qmd" --version
    # invariant: a folder of that name with no program in it is of an install that was cut.
    rm -rf -- "$root"
    mv "$d/qmd" "$root"
fi
ln -sfn "$program" "$bin/qmd"
"$bin/qmd" --version
