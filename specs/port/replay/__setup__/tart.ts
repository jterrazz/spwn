// invariant: the engine's own `tart` of the recording answers as the oracle's `app/specs/replaced/tart` does: a machine
// is a folder of `vms` under its TART_HOME, running while a pipe named `running` stands in it, which a run waits on
// until a stop or a poweroff removes it, or the process that ran it ends, so no run outlives it; a run inside a running machine is the script of its name under `programs`, and
// the host key and the address are fixed. With no TART_HOME, no word, or another verb, it ends 9. The program built is
// the shell that runs these words, the environment it was handed passed through as it was.
const answered = String.raw`vms="$TART_HOME/vms"
[ -n "$TART_HOME" ] && [ $# -gt 0 ] || exit 9
refuse() { echo "$1" >&2; exit 1; }
halt() { if [ -p "$1/running" ]; then exec 3<>"$1/running"; exec 3>&-; fi; rm -f "$1/running"; }
verb="$1"
shift
for last in "$@"; do :; done
case "$verb" in
list)
    listed=""
    for at in "$vms"/*; do
        [ -d "$at" ] || continue
        name="$(basename "$at")"
        if [ -e "$at/running" ]; then up=true; else up=false; fi
        listed="$listed$([ -n "$listed" ] && echo ,){\"Name\":\"$name\",\"Source\":\"local\",\"Running\":$up,\"Disk\":50}"
    done
    echo "[$listed]" ;;
clone)
    [ -d "$vms/$1" ] || refuse "VM \"$1\" does not exist"
    [ -d "$vms/$2" ] && refuse "VM \"$2\" already exists"
    mkdir -p -m 700 "$vms/$2"
    (umask 077; cat "$vms/$1/config.json" > "$vms/$2/config.json" && cat "$vms/$1/disk.img" > "$vms/$2/disk.img") ;;
rename)
    [ -d "$vms/$1" ] && [ ! -e "$vms/$1/running" ] && [ ! -e "$vms/$2" ] || refuse "Cannot rename guest"
    mv "$vms/$1" "$vms/$2" ;;
run)
    [ -d "$vms/$last" ] || refuse "VM \"$last\" does not exist"
    /usr/bin/mkfifo -m 600 "$vms/$last/running" || exit 1
    parent="$(ps -o ppid= -p "$PPID" | tr -d ' ')"
    while [ -e "$vms/$last/running" ] && [ "$(ps -o ppid= -p "$PPID" | tr -d ' ')" = "$parent" ]; do sleep 0.1; done
    rm -f "$vms/$last/running" ;;
stop)
    halt "$vms/$last" ;;
delete)
    [ -e "$vms/$1/running" ] && refuse "VM \"$1\" is running"
    rm -rf "$vms/$1" ;;
exec)
    name="$1"
    shift
    [ -d "$vms/$name" ] || refuse "VM \"$name\" does not exist"
    [ -e "$vms/$name/running" ] || refuse "VM \"$name\" is not running"
    case "$*" in *poweroff*|*shutdown*) halt "$vms/$name" ;; esac
    if [ "$*" = "/bin/cat /etc/ssh/ssh_host_ed25519_key.pub" ]; then
        echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@guest"
        exit 0
    fi
    if [ $# -gt 0 ]; then
        script="$TART_HOME/programs/$(basename "$1")"
        shift
        if [ -f "$script" ]; then exec /bin/sh "$script" "$@"; fi
    fi ;;
set) ;;
ip) echo 192.0.2.1 ;;
*) exit 9 ;;
esac
`;

const ran = Bun.spawnSync(['/bin/sh', '-c', answered, 'tart', ...process.argv.slice(2)], {
    stdio: ['inherit', 'inherit', 'inherit'],
});
process.exitCode = ran.exitCode;
