#!/bin/bash
set -eu
who=${SUDO_USER:?guest-login: the user the engine runs it for is not named}
case "$who" in root|-*|*[!a-z0-9_-]*) echo "guest-login: $who is no user it sets a shell for" >&2; exit 1 ;; esac
home=$(getent passwd "$who" | cut -d: -f6)
case "$home" in /*) ;; *) echo "guest-login: $who has no home" >&2; exit 1 ;; esac
case "$home" in *[!A-Za-z0-9/._-]*) echo "guest-login: the home of $who is no plain path" >&2; exit 1 ;; esac
getent group docker >/dev/null || { echo 'guest-login: no group docker, which @spwn/docker makes' >&2; exit 1; }
new=$(mktemp /etc/profile.d/.harbour-paths.XXXXXX)
cat > "$new" <<PATHS
if [ "\$(id -un)" = '$who' ]; then
  for harbour_path in '$home/.local/share/mise/shims' '$home/.bun/bin'; do
    case ":\$PATH:" in *":\$harbour_path:"*) ;; *) PATH="\$harbour_path:\$PATH" ;; esac
  done
  unset harbour_path
  export PATH
fi
PATHS
chmod 0644 "$new"
mv -f "$new" /etc/profile.d/harbour-paths.sh
id -nG "$who" | tr ' ' '\n' | grep -qx docker || usermod -aG docker "$who"
echo "guest-login: /etc/profile.d/harbour-paths.sh for $who, $who in docker"
