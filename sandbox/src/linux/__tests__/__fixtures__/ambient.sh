#!/bin/sh
# value: what a process is handed by whoever starts it, one line per fact, said in words that hold from one run to the
# next on one guest: its place among processes, its user, mask, limits, signals and capabilities, the file systems
# under the places a test reads, the host's name, and its network.
set -eu
read -r pid _ _ parent group session _ </proc/$$/stat
yes_no() { if "$@"; then echo yes; else echo no; fi; }
status() { awk -v key="$1:" '$1 == key { print $2 }' /proc/$$/status; }
echo "first process: $(yes_no test "$pid" = 1)"
echo "parent is the first process: $(yes_no test "$parent" = 1)"
echo "leads its session: $(yes_no test "$session" = "$pid")"
echo "leads its group: $(yes_no test "$group" = "$pid")"
echo "user: $(id -un)"
echo "groups: $(id -Gn)"
echo "umask: $(umask)"
prlimit --pid $$ --raw --noheadings --output=RESOURCE,SOFT,HARD | while read -r resource soft hard; do
	echo "limit $resource: $soft $hard"
done
for key in SigIgn SigBlk CapBnd CapEff NoNewPrivs; do
	echo "$key: $(status "$key")"
done
echo "terminal: $(yes_no test -t 0)"
for place in / /tmp /proc /proc/sys /run /dev /dev/shm /dev/pts /etc/sudoers.d /sys; do
	options=$(findmnt -no OPTIONS -T "$place" | head -1 | tr ',' '\n' | grep -xE 'ro|rw|nosuid|nodev|noexec' | paste -sd' ')
	echo "file system of $place: $(findmnt -no FSTYPE -T "$place" | head -1) $options"
done
echo "hostname: $(hostname)"
echo "loopback up: $(yes_no ip -o link show up dev lo)"
echo "other interfaces: $(ip -o link show | awk -F': ' '$2 != "lo" { n++ } END { print (n > 0) ? "some" : "none" }')"
echo "SUDO variables: $(env | grep -c '^SUDO_' || true)"
echo "sudo cannot resolve the host: $(sudo -n true 2>&1 | grep -c 'unable to resolve host' || true)"
