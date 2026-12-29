#!/usr/bin/env bash
# invariant: what `make guest-ssh` runs, in a marked throwaway guest, from the repository's root: throwaway keys in a
# temporary folder, the real sshd where the system has one to stand (Linux: a container; macOS: the system's sshd as
# this user on a loopback port), and the world they make written to the file the proofs read, which is removed however
# the run ends. Nothing reaches an ssh agent or a configuration of ssh, and the proofs reach no host beyond the
# loopback; the Linux path alone reaches the network and the guest's Docker: it builds an image from `ubuntu:24.04`,
# pinned by digest, and runs `apt-get update` and `apt-get install openssh-server` in it, so a guest with no network
# needs that image built beforehand. It first asks whether the guest is marked, and exits 2 before it starts a
# container or an sshd when it is not. Usage: run.sh <world file>, then the proofs' own arguments.
set -uo pipefail
bun "$(cd "$(dirname "$0")" && pwd)/__setup__/marked.ts" || exit 2
unset SSH_AUTH_SOCK SSH_AGENT_PID
world="$1"
shift
scratch="$(mktemp -d)"
pids=()
name=""
cleanup() {
	for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null; done
	if [ -n "$name" ]; then
		docker rm -f "$name" >/dev/null 2>&1
		docker rmi -f "$name" >/dev/null 2>&1
	fi
	rm -rf "$scratch" "$world"
}
trap cleanup EXIT
mkdir -p "$(dirname "$world")"

ssh-keygen -q -t ecdsa -b 256 -m PEM -N '' -C ts -f "$scratch/ts.pem"
ssh-keygen -q -t ed25519 -N '' -C story-host -f "$scratch/host"

pin="$(ssh-keygen -l -E sha256 -f "$scratch/host.pub" | awk '{print $2}')"
host_line="$(cut -d' ' -f1,2 "$scratch/host.pub")"
sshd_port=$((20000 + RANDOM % 20000))
if [ "$(uname -s)" = Linux ]; then
	name="t0-ssh-sshd-$$"
	cat >"$scratch/Dockerfile" <<'EOF'
FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends openssh-server git >/dev/null \
	&& rm -rf /var/lib/apt/lists/* && mkdir -p /run/sshd && useradd -m -s /bin/sh guest && rm -f /etc/ssh/ssh_host_*
COPY host /etc/ssh/ssh_host_ed25519_key
COPY ts.pem.pub /home/guest/.ssh/authorized_keys
RUN chmod 600 /etc/ssh/ssh_host_ed25519_key && chown -R guest:guest /home/guest/.ssh && chmod 700 /home/guest/.ssh \
	&& printf '%s\n' 'HostKey /etc/ssh/ssh_host_ed25519_key' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' \
		'PubkeyAuthentication yes' 'AllowUsers guest' >/etc/ssh/sshd_config.d/story.conf
CMD ["/usr/sbin/sshd", "-D", "-e"]
EOF
	docker build -q -t "$name" "$scratch" >/dev/null || exit 4
	docker run -d --name "$name" -p "127.0.0.1:$sshd_port:22" "$name" >/dev/null || exit 4
	for _ in $(seq 1 50); do docker logs "$name" 2>&1 | grep "Server listening" >/dev/null && break; sleep 0.1; done
	user=guest
	printf '[127.0.0.1]:%s %s\n' "$sshd_port" "$host_line" >"$scratch/known_hosts"
	export SPWN_TEST_SSH="$scratch" SPWN_TEST_PORT="$sshd_port"
else
	user="$(id -un)"
	cat >"$scratch/sshd_config" <<EOF
Port $sshd_port
ListenAddress 127.0.0.1
HostKey $scratch/host
AuthorizedKeysFile $scratch/ts.pem.pub
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
UsePAM no
StrictModes no
PidFile $scratch/sshd.pid
AllowUsers $user
EOF
	/usr/sbin/sshd -D -e -f "$scratch/sshd_config" >"$scratch/sshd.log" 2>&1 &
	pids+=($!)
	sleep 1
fi

cat >"$world" <<EOF
{
	"sshd": {
		"host": "127.0.0.1",
		"hostLine": "$host_line",
		"key": "$scratch/ts.pem",
		"pin": "$pin",
		"port": $sshd_port,
		"user": "$user"
	},
	"tsKey": "$scratch/ts.pem"
}
EOF
"$@"
