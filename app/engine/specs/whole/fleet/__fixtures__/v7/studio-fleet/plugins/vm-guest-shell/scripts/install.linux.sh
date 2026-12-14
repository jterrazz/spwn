#!/bin/bash
set -eu
U=${SUDO_USER:?vm-guest-shell: the user the engine runs it for is not named}
case "$U" in root|-*|*[!a-z0-9_-]*) echo "vm-guest-shell: $U is no user it sets a shell for" >&2; exit 1 ;; esac
H=$(getent passwd "$U" | cut -d: -f6)
case "$H" in /*) ;; *) echo "vm-guest-shell: $U has no home" >&2; exit 1 ;; esac
case "$H" in *[!A-Za-z0-9/._-]*) echo "vm-guest-shell: the home of $U is no plain path" >&2; exit 1 ;; esac
getent group docker >/dev/null || { echo 'vm-guest-shell: no group docker, which @spwn/docker makes' >&2; exit 1; }
t=$(mktemp /etc/profile.d/.spwn-paths.XXXXXX)
cat > "$t" <<PATHS
if [ "\$(id -un)" = '$U' ]; then
  for spwn_path in '$H/.bun/bin' '$H/.local/share/mise/shims'; do
    case ":\$PATH:" in *":\$spwn_path:"*) ;; *) PATH="\$spwn_path:\$PATH" ;; esac
  done
  unset spwn_path
  export PATH
fi
PATHS
chmod 0644 "$t"
mv -f "$t" /etc/profile.d/spwn-paths.sh
id -nG "$U" | tr ' ' '\n' | grep -qx docker || usermod -aG docker "$U"
echo "vm-guest-shell: /etc/profile.d/spwn-paths.sh for $U, $U in docker"
