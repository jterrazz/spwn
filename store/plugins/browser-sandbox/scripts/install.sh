set -eu
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
# invariant: this runs as an administrator, whose home is not the one the browser is in: that one is of the person who asked.
home=$(getent passwd "${SUDO_USER:-$(id -un)}" | cut -d: -f6)
home=$(readlink -f "$home")
case "$home" in
    /*[!A-Za-z0-9/._-]* | / | '') echo "browser-sandbox: the home $home has a character an AppArmor profile reads as a pattern, so nothing was allowed" >&2; exit 1 ;;
esac
profile=/etc/apparmor.d/spwn-browser-shell
limit=/proc/sys/kernel/apparmor_restrict_unprivileged_userns
d=$(mktemp -d)
trap 'rm -rf -- "$d"' EXIT
# invariant: the profile allows one thing, a user namespace, to one program, the browser of @spwn/browser-shell in this home.
# The limit of Ubuntu stays on for every other program of the machine.
cat > "$d/profile" <<PROFILE
# Written by Spwn for the plugin @spwn/browser-sandbox: the browser of the job may make its own sandbox.
abi <abi/4.0>,
include <tunables/global>

profile spwn-browser-shell $home/.local/share/browser-shell-[0-9]*/chrome-linux/headless_shell flags=(unconfined) {
  userns,
}
PROFILE
# invariant: a kernel with no such limit has no profile to load, and one that has it keeps no file that did not load: the
# file is what says that this is done.
if [ -r "$limit" ] && [ "$(cat "$limit")" != 0 ]; then
    apparmor_parser -r "$d/profile" || { echo "browser-sandbox: AppArmor did not take the profile, so the browser still opens no page" >&2; exit 1; }
fi
mkdir -p "${profile%/*}"
install -m 644 "$d/profile" "$profile"
