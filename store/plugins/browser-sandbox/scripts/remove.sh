set -eu
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
profile=/etc/apparmor.d/spwn-browser-shell
loaded=/sys/kernel/security/apparmor/profiles
enabled=/sys/module/apparmor/parameters/enabled
stop() { echo "browser-sandbox: $1" >&2; exit 1; }
# invariant: the right leaves the kernel before the file that names it, so a removal that stops can run again.
# It is unloaded by its name, so one loaded by an install that was cut before its file goes too.
if list=$(cat "$loaded" 2> /dev/null); then
    case "$list" in
        *'spwn-browser-shell ('*) echo 'profile spwn-browser-shell {}' | apparmor_parser -R || stop 'AppArmor did not unload the profile, so nothing was removed' ;;
    esac
elif [ -e "$profile" ] && [ "$(cat "$enabled" 2> /dev/null)" = Y ]; then
    stop "$loaded cannot be read, so nothing says whether the profile is still loaded, and nothing was removed"
fi
rm -f -- "$profile"
rm -rf -- /opt/spwn/browser-shell-* /opt/spwn/.browser-shell.*
rmdir /opt/spwn 2> /dev/null || true
