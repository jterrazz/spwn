#!/bin/bash
# outside: run by hand in a Linux VM whose account has passwordless sudo, from
# machines/; no gate and no suite runs it, since it needs root and makes an account.
# invariant: it proves the spwn skill at euid 0 on the real files adapter. It makes
# the scratch account station-skill-scratch (a member of station-skill-scratch-sg),
# its scratch home under /tmp and a sudoers rule for that account alone, runs
# TestAtEuidZero... twice, handing it the account's passwd uid, gid and home, then
# the sudo variables (once under `sudo env -i`, once as the account under
# `sg station-skill-scratch-sg -c 'sudo ...'`, with the variables sudo set), prints
# the owner and mode of every name in the scratch home and of the skill in root's,
# and removes the account, its group, its rule and its home on every exit. Never a
# real account, never this account's own home; it refuses outside a VM and when any
# of its names already exists.
# usage: bash specs/machine/linux/skill-as-root.sh; exit 0 when both runs pass.
set -uo pipefail

user=station-skill-scratch
group=station-skill-scratch-sg
home=/tmp/station-skill-scratch-home
rule=/etc/sudoers.d/station-skill-scratch

[ "$(uname -s)" = Linux ] || { echo "REFUSED: Linux only"; exit 2; }
systemd-detect-virt --vm --quiet || { echo "REFUSED: not inside a VM"; exit 2; }
sudo -n true || { echo "REFUSED: no passwordless sudo"; exit 2; }
for taken in "$(getent passwd $user)" "$(getent group $group)" "$(sudo -n ls -d $rule $home 2>/dev/null)"; do
  [ -z "$taken" ] || { echo "REFUSED: already there: $taken"; exit 2; }
done

bin=$(mktemp -d /tmp/station-skill-root.XXXXXX) || exit 3
cleanup() {
  sudo -n rm -f $rule
  sudo -n userdel $user 2>/dev/null
  sudo -n groupdel $group 2>/dev/null
  sudo -n groupdel $user 2>/dev/null
  sudo -n rm -rf $home "$bin"
  getent passwd $user >/dev/null || echo "SCRATCH-DELETED"
}
trap cleanup EXIT

(cd apps/engine && go test -c -o "$bin/files.test" ./machinefile/adapter/files/) || { echo "BUILD-FAILED"; exit 3; }
cat > "$bin/as-sudo-set.sh" << 'EOF'
#!/bin/sh
echo "SUDO-SET user=$SUDO_USER uid=$SUDO_UID gid=$SUDO_GID home=$HOME"
account="account=$(id -u "$SUDO_USER"):$(id -g "$SUDO_USER"):$(getent passwd "$SUDO_USER" | cut -d: -f6)"
exec "$(dirname "$0")/files.test" -test.run TestAtEuidZero -test.v -test.count=1 "$account" "SUDO_USER=$SUDO_USER" "SUDO_UID=$SUDO_UID" "SUDO_GID=$SUDO_GID"
EOF
chmod 0755 "$bin" "$bin/as-sudo-set.sh"

sudo -n groupadd $group || exit 4
sudo -n useradd --user-group --groups $group --no-create-home --home-dir $home --shell /usr/sbin/nologin $user || exit 4
printf '%s ALL=(root) NOPASSWD: %s\n' $user "$bin/as-sudo-set.sh" | sudo -n tee $rule > /dev/null
sudo -n chmod 0440 $rule
sudo -n visudo -cqf $rule || { echo "RULE-INVALID"; exit 4; }
echo "SCRATCH=$(id -u $user):$(id -g $user) SG=$(getent group $group | cut -d: -f3) HOME=$home"

names() {
  for at in .claude .claude/skills .claude/skills/spwn .claude/skills/spwn/SKILL.md .agents .agents/skills .agents/skills/spwn .agents/skills/spwn/SKILL.md; do
    sudo -n stat -c '%n %u:%g:%a' "$1/$at" 2>&1
  done
}

verdict=0
for run in env-i sg; do
  sudo -n rm -rf $home
  sudo -n install -d -o $user -g $user -m 0750 $home
  root_before=$(names /root | md5sum)
  if [ $run = env-i ]; then
    sudo -n env -i PATH=/usr/bin:/bin "$bin/files.test" -test.run TestAtEuidZero -test.v -test.count=1 \
      "account=$(id -u $user):$(id -g $user):$home" "SUDO_USER=$user" "SUDO_UID=$(id -u $user)" 2>&1 | cut -c1-240
  else
    sudo -n -u $user sg $group -c "sudo -n $bin/as-sudo-set.sh" 2>&1 | cut -c1-240
  fi
  rc=${PIPESTATUS[0]}
  echo "RUN=$run RC=$rc"
  names $home
  echo "OTHER-OWNERS-IN-HOME=$(sudo -n find $home -not -uid "$(id -u $user)" -not -path "$home/linked*" -not -path "$home/hard*" | wc -l)"
  echo "OTHER-GROUPS-IN-HOME=$(sudo -n find $home -not -gid "$(id -g $user)" -not -path "$home/linked*" -not -path "$home/hard*" | wc -l)"
  [ "$(names /root | md5sum)" = "$root_before" ] && echo "ROOT-HOME-UNCHANGED" || { echo "ROOT-HOME-CHANGED"; names /root; rc=1; }
  [ "$rc" = 0 ] || verdict=1
done
echo "VERDICT=$verdict"
exit $verdict
