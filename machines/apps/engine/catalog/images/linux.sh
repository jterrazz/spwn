#!/bin/bash
# invariant: The linux image's base plumbing: run as root (sudo bash -s) over the build
# VM's NAT session, as the base's own account, by its published default password. Its
# inputs are the environment variables station sets: LOGIN_USER (that account), IMAGE_KEY
# (the host's image public key), APT_LOCK_WAIT (the seconds an apt run waits for another's
# lock, catalog.AptLockWait) and the station binary already copied to /tmp/station. It
# makes no user: the base's account is the image's, and it is locked here: station's sudo
# rule read before the base's is removed, its keys replaced by the image key, its password
# locked (no password is set: none opens it, and none is ever on a command line), sshd's
# password login closed, checked as sshd reads it, and sshd told to read it again; the
# lock's marker, /var/lib/station/locked, is written last, and the cleanup refuses an
# image without it. A base without
# that account is refused before anything is touched. What the image carries is its
# Machinefile's image phase, which the build runs after it.
set -euo pipefail

marker=/var/lib/station/locked
rm -f "$marker"
id "$LOGIN_USER" >/dev/null 2>&1 || { echo "the base has no account $LOGIN_USER: an image is its base's own account" >&2; exit 1; }
home=$(getent passwd "$LOGIN_USER" | cut -d: -f6)
[ "$home" = "/home/$LOGIN_USER" ] && [ -d "$home" ] || { echo "$LOGIN_USER's home is '$home', not /home/$LOGIN_USER" >&2; exit 1; }
group=$(id -gn "$LOGIN_USER")

export DEBIAN_FRONTEND=noninteractive

# outside: apt-get waits for the lock another package operation holds only when told, and the upstream tells apt alone; an install script inside a VM (docker's) runs apt-get itself.
printf 'DPkg::Lock::Timeout "%s";\n' "$APT_LOCK_WAIT" > /etc/apt/apt.conf.d/60-station-lock-wait
# outside: the upstream's daily apt timers are overdue at every boot of a clone, and the unattended upgrade they start holds dpkg's lock for minutes. The build stops them for its own boot only, so the image keeps them enabled and a VM made from it its security updates; a run already started is waited for, never killed, since a killed upgrade leaves dpkg half configured.
systemctl stop apt-daily.timer apt-daily-upgrade.timer
for _ in $(seq 1 "$APT_LOCK_WAIT"); do
    case " $(systemctl show --property=ActiveState --value apt-daily.service apt-daily-upgrade.service | tr '\n' ' ')" in
        *" active "* | *" activating "* | *" deactivating "*) sleep 1 ;;
        *) break ;;
    esac
done

cat > /etc/ssh/sshd_config.d/000-station.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AuthorizedKeysFile .ssh/authorized_keys
AllowTcpForwarding local
ClientAliveInterval 15
ClientAliveCountMax 4
CONF
rule=$(mktemp /etc/sudoers.d/.60-station-user.XXXXXXXX)
echo "$LOGIN_USER ALL=(ALL) NOPASSWD:ALL" > "$rule"
chmod 0440 "$rule"
visudo -cf "$rule" >/dev/null || { rm -f "$rule"; echo "visudo refuses station's sudo rule" >&2; exit 1; }
mv -f "$rule" /etc/sudoers.d/60-station-user
sed -i "/^$LOGIN_USER /d" /etc/sudoers.d/90-cloud-init-users 2>/dev/null || true
sudo -u "$LOGIN_USER" sudo -k -n true || { echo "sudo asks $LOGIN_USER a password: /etc/sudoers.d/60-station-user is not read" >&2; exit 1; }
passwd -l "$LOGIN_USER" >/dev/null
install -d -m 0700 -o "$LOGIN_USER" -g "$group" "$home/.ssh"
printf '%s\n' "$IMAGE_KEY" > "$home/.ssh/authorized_keys"
chown "$LOGIN_USER:$group" "$home/.ssh/authorized_keys"
chmod 0600 "$home/.ssh/authorized_keys"
rm -f "$home/.ssh/authorized_keys2" /root/.ssh/authorized_keys /root/.ssh/authorized_keys2
install -d -m 0700 -o "$LOGIN_USER" -g "$group" "$home/.config" "$home/.config/station" "$home/.config/station/machinefiles"
install -d -m 0755 /run/sshd
sshd=$(sshd -T)
for want in 'passwordauthentication no' 'kbdinteractiveauthentication no' 'permitrootlogin no' 'authorizedkeysfile .ssh/authorized_keys'; do
    printf '%s\n' "$sshd" | grep -qx "$want" || { echo "sshd does not read '$want': /etc/ssh/sshd_config.d/000-station.conf is not read first" >&2; exit 1; }
done
[ "$(passwd -S "$LOGIN_USER" | cut -d' ' -f2)" = L ] || { echo "$LOGIN_USER still holds a password: the base's default one is not refused" >&2; exit 1; }
systemctl reload ssh.service 2>/dev/null || systemctl reload sshd.service 2>/dev/null || true
install -d -m 0755 /var/lib/station
: > "$marker"

apt-get update
# outside: zsh is the user's login shell, growpart (cloud-guest-utils) grows the disk at each boot, and node's linux builds link libatomic, which the base lacks.
apt-get install -y zsh curl ca-certificates cloud-guest-utils libatomic1
usermod --shell /bin/zsh "$LOGIN_USER"
# outside: the docker group exists before the docker package installs, so the user is in it from the image's first session.
groupadd -f docker
usermod -aG docker "$LOGIN_USER"

install -m 0755 /tmp/station /usr/local/bin/station
sudo -u "$LOGIN_USER" -H /usr/local/bin/station init

cat > /etc/systemd/system/station-hostkeys.service <<'UNIT'
[Unit]
Description=Generate the ssh host keys a clone was built without
DefaultDependencies=no
After=local-fs.target
Before=ssh.service ssh.socket
ConditionPathExists=!/etc/ssh/ssh_host_ed25519_key

[Service]
Type=oneshot
ExecStart=/usr/bin/ssh-keygen -A

[Install]
WantedBy=multi-user.target
UNIT

cat > /etc/systemd/system/station-intent.service <<'UNIT'
[Unit]
Description=Tell the host this stop is a poweroff, never a reboot
DefaultDependencies=no
Before=shutdown.target

[Service]
Type=oneshot
ExecStart=/bin/sh -c 'printf "\\nstation-intent=poweroff\\n" >/dev/hvc0'

[Install]
WantedBy=poweroff.target halt.target
UNIT

cat > /etc/systemd/system/station-growroot.service <<'UNIT'
[Unit]
Description=Grow the root partition and its filesystem to the disk the VM was given
After=local-fs.target

[Service]
Type=oneshot
ExecStart=-/usr/bin/growpart /dev/vda 1
ExecStart=-/usr/sbin/resize2fs /dev/vda1

[Install]
WantedBy=multi-user.target
UNIT

systemctl enable station-hostkeys.service station-intent.service station-growroot.service

# outside: a VM is a clone of a disk baked behind its Mac's NAT, never a cloud instance; cloud-init would only render again, at every boot, the network it wrote at the build's (every `en*` link by DHCP, whatever its MAC), which a clone keeps without it.
[ ! -d /etc/cloud ] || touch /etc/cloud/cloud-init.disabled
# outside: the engine waits on sshd, which answers once the address exists; waiting for every link online held docker and the boot's end, never ssh.
systemctl mask systemd-networkd-wait-online.service
# outside: each serves what a VM has not: ModemManager a modem, multipathd a SAN's paths, udisks2 a desktop's disk mounts, fwupd a device's firmware, motd-news Canonical's news for a login banner.
systemctl mask ModemManager.service multipathd.service multipathd.socket udisks2.service fwupd.service fwupd-refresh.timer motd-news.timer

# outside: a guest kernel line reaches the host's console file only when hvc0 is the kernel's console.
install -d /etc/default/grub.d
cat > /etc/default/grub.d/60-station-console.cfg <<'CFG'
GRUB_CMDLINE_LINUX_DEFAULT="$GRUB_CMDLINE_LINUX_DEFAULT console=hvc0"
CFG
update-grub
grep -q 'console=hvc0' /boot/grub/grub.cfg || { echo "the kernel's console is not hvc0" >&2; exit 1; }
# outside: the console is a host file tart reads back as input, so a getty on it answers its own prompts.
systemctl mask --now serial-getty@hvc0.service
