set -eu
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
profile=/etc/apparmor.d/spwn-browser-shell
loaded=/sys/kernel/security/apparmor/profiles
# invariant: the right leaves the kernel before the file that names it, so a removal that stops can run again.
if [ -e "$profile" ]; then
    if [ -r "$loaded" ] && grep -q '^spwn-browser-shell ' "$loaded"; then
        apparmor_parser -R "$profile" || { echo 'browser-sandbox: AppArmor did not unload the profile, so nothing was removed' >&2; exit 1; }
    fi
    rm -f -- "$profile"
fi
rm -rf -- /opt/spwn/browser-shell-* /opt/spwn/.browser-shell.*
rmdir /opt/spwn 2> /dev/null || true
