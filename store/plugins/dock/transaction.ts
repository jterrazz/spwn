// invariant: the pending directory excludes another writer through preparation,
// publication, key writes and compensation. Only a final rename commits the change.
// An uncertain write or failed rollback leaves the directory in place for recovery.
export const transaction = String.raw`read_hide() {
  if plutil -insert autohide -bool true -o "$tmp/probe" "$1" 2>/dev/null; then
    now=none
  else
    now=$(plutil -extract autohide raw -expect bool -o - "$1")
    case $now in true) now=1 ;; false) now=0 ;; *) exit 1 ;; esac
  fi
}

prepare_hide() {
  read_hide "$t"
  preference=$now
  echo "$preference" > "$pending/live-hide"
  if [ -e "$hb" ] || [ -e "$hw" ]; then
    test -s "$hb" && test -s "$hw" || exit 1
    previous=$(sed -n 1p "$hb")
    value=$(sed -n 2p "$hb")
    case "$previous:$value" in none:) value=none ;; bool:1|bool:0) ;; *) exit 1 ;; esac
    last=$(cat "$hw")
    case $last in 1|0) ;; *) exit 1 ;; esac
    if [ "$hide" = none ]; then
      if [ "$last" = "$preference" ]; then target=$value; fi
      return 0
    fi
    cp "$hb" "$next/autohide.before"
  elif [ "$preference" = none ]; then
    echo none > "$next/autohide.before"
  else
    printf 'bool\n%s\n' "$preference" > "$next/autohide.before"
  fi
  if [ "$hide" = true ]; then target=1; else target=0; fi
  echo "$target" > "$next/autohide.sum"
}

write_hide() {
  case "$1" in
    none) defaults delete com.apple.dock autohide ;;
    1) defaults write com.apple.dock autohide -bool true ;;
    0) defaults write com.apple.dock autohide -bool false ;;
    *) exit 1 ;;
  esac
}

same_apps() {
  plutil -extract persistent-apps xml1 -expect array -o "$tmp/live" "$tmp/check.plist"
  cmp -s "$tmp/current" "$tmp/live"
}

check_live() {
  defaults export com.apple.dock "$tmp/check.plist"
  if [ "$preference" != skip ]; then
    read_hide "$tmp/check.plist"
    [ "$now" = "$1" ] || exit 1
  fi
  if [ -f "$tmp/current" ]; then same_apps; fi
}

publish() {
  for file in $files; do
    if [ -f "$dir/$file" ]; then
      mv "$dir/$file" "$pending/previous/$file"
    else
      : > "$pending/absent/$file"
    fi
    if [ -f "$next/$file" ]; then mv "$next/$file" "$dir/$file"; fi
  done
}

rollback() {
  if [ "$phase" = hide ]; then
    defaults export com.apple.dock "$tmp/check.plist"
    read_hide "$tmp/check.plist"
    [ "$now" = "$target" ] || exit 1
    write_hide "$preference"
  fi
  for file in $files; do
    if [ -f "$pending/previous/$file" ]; then
      mv "$pending/previous/$file" "$dir/$file"
    elif [ -f "$pending/absent/$file" ]; then
      rm -f "$dir/$file"
    fi
  done
  mv "$pending" "$tmp/discarded"
}

finish() {
  result=$?
  trap - EXIT
  case $phase in
    prepare|publish|hide) rollback ;;
    uncertain) echo "Dock write outcome unknown. Keep $pending for recovery." >&2 ;;
  esac
  rm -rf "$tmp"
  exit "$result"
}

apply_keys() {
  set --
  if [ "$pins" = write ]; then
    count=$(plutil -extract persistent-apps raw -expect array -o - "$t")
    case $count in ""|*[!0-9]*) exit 1 ;; esac
    i=0
    while [ "$i" -lt "$count" ]; do
      item=$(plutil -extract "persistent-apps.$i" xml1 -o - "$t")
      [ -n "$item" ] || exit 1
      set -- "$@" "$item"
      i=$((i + 1))
    done
  fi
  check_live "$preference"
  phase=publish
  publish
  check_live "$preference"
  if [ "$target" != skip ]; then
    phase=uncertain
    if ! write_hide "$target"; then
      defaults export com.apple.dock "$tmp/check.plist"
      read_hide "$tmp/check.plist"
      if [ "$now" = "$preference" ]; then phase=publish; fi
      exit 1
    fi
    phase=hide
    if [ -f "$tmp/current" ]; then check_live "$target"; fi
  fi
  if [ "$pins" != skip ]; then
    prior=$phase
    phase=uncertain
    if [ "$pins" = delete ]; then
      set -- delete com.apple.dock persistent-apps
    else
      set -- write com.apple.dock persistent-apps -array "$@"
    fi
    if ! defaults "$@"; then
      defaults export com.apple.dock "$tmp/check.plist"
      same_apps
      phase=$prior
      exit 1
    fi
  fi
  phase=uncertain
  mv "$pending" "$tmp/committed"
  phase=done
}

change() {
  apps=$1 hide=$2 pins=skip preference=skip target=skip; shift 2
  command -v defaults >/dev/null 2>&1 || { echo "the machine has no defaults: it is no Mac" >&2; exit 1; }

  umask 077
  dir=.config/dock-spwn
  files="persistent-apps.plist persistent-apps.sum autohide.before autohide.sum"
  pending="$dir/pending"
  next="$pending/next"
  [ ! -L "$dir" ] || exit 1
  mkdir -p "$dir"
  mkdir "$pending" || { echo "Dock change pending. Preserve $pending for recovery." >&2; exit 1; }

  tmp=$(mktemp -d "$dir/.stage.XXXXXX") || { rmdir "$pending"; exit 1; }
  phase=prepare
  trap finish EXIT
  mkdir "$pending/previous" "$pending/absent" "$next"
  for file in $files; do
    [ ! -L "$dir/$file" ] || exit 1
    if [ -e "$dir/$file" ]; then test -f "$dir/$file"; fi
  done
  if [ "$apps" = none ] && [ "$hide" = none ] && [ ! -e "$b" ] && [ ! -e "$w" ] && [ ! -e "$hb" ] && [ ! -e "$hw" ]; then return 0; fi
  t="$tmp/dock.plist"
  defaults export com.apple.dock "$t"
  if [ "$apps" = apps ] || [ -e "$b" ] || [ -e "$w" ]; then prepare_apps "$@"; fi
  if [ "$hide" != none ] || [ -e "$hb" ] || [ -e "$hw" ]; then prepare_hide; fi
  plutil -lint "$t" >/dev/null
  apply_keys
}`;
