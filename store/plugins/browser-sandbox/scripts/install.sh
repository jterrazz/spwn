set -eu
umask 022
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
# invariant: it writes two things: the folder below, of root, which no other account can change, and the profile that
# names the program in it by its exact path. A program a person can replace, or a path a person can invent, would hand
# the right to any other program of theirs.
root=/opt/spwn/browser-shell-1208-86688626
profile=/etc/apparmor.d/spwn-browser-shell
limit=/proc/sys/kernel/apparmor_restrict_unprivileged_userns
stop() { echo "browser-sandbox: $1" >&2; exit 1; }
test "$(uname -m)" = aarch64 || stop 'this browser is built for arm64 alone, so nothing was installed'
mkdir -p /opt/spwn
d=$(mktemp -d /opt/spwn/.browser-shell.XXXXXX)
trap 'rm -rf -- "$d"' EXIT
from=https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1208/chromium-headless-shell-linux-arm64.zip
curl -q --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --connect-timeout 20 --speed-limit 1000 --speed-time 60 --max-time 1200 --max-filesize 1073741824 --retry 3 --retry-max-time 1200 "$from" -o "$d/archive" ||
    stop "the download from $from did not come whole, so nothing was installed. Apply again later"
echo "6bdb4349429ec33e7c0267e0eaa039c2131fa0b3b2997dec0ec96b0d40f579fd  $d/archive" | sha256sum -c - > /dev/null 2>&1 ||
    stop "the download from $from is not the file this plugin expects, so nothing was installed"
unzip -q "$d/archive" -d "$d/browser"
test -x "$d/browser/chrome-linux/headless_shell" || stop 'the archive holds no browser, so nothing was installed'
chown -R 0:0 "$d/browser"
chmod -R u+rwX,go+rX,go-w "$d/browser"
cat > "$d/profile" <<PROFILE
# Written by Spwn for the plugin @spwn/browser-sandbox: the browser of the job may make its own sandbox.
abi <abi/4.0>,
include <tunables/global>

profile spwn-browser-shell $root/chrome-linux/headless_shell flags=(unconfined) {
  userns,
}
PROFILE
rm -rf -- "$root"
mv "$d/browser" "$root"
# invariant: a system with no such limit gets no profile: its AppArmor may not even read one that speaks of it. The limit
# stays on for every other program, and a profile that does not load is not kept.
if [ -r "$limit" ] && [ "$(cat "$limit")" != 0 ]; then
    apparmor_parser -r "$d/profile" || stop 'AppArmor did not take the profile, so the browser still opens no page'
    cp "$d/profile" "$profile"
    chmod 644 "$profile"
fi
# invariant: the mark comes last, and says that all of this is done. Only then do the browsers of older pins go.
: > "$root/.whole"
for old in /opt/spwn/browser-shell-*; do
    test "$old" = "$root" || rm -rf -- "$old"
done
