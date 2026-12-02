#!/usr/bin/env bash
# value: the story of `__legacy__/go/specs/adapters/sshd/main.go`, run from the root, against a real sshd of a current OpenSSH, in a throwaway container on a Linux bench:
# an image of Ubuntu pinned by digest, with openssh-server fetched by apt at the run, an ed25519 host key and a P-256 device key made for the run alone, the user
# `guest` trusting that key alone, its port on the loopback alone. The container, its image and the keys are removed
# pass or fail; nothing reaches an ssh agent, a configuration of ssh, or a host of the network.
set -euo pipefail

if [ "$(uname -s)" != Linux ]; then
	echo "refused: the sshd story runs on a Linux bench, never on a Mac" >&2
	exit 2
fi
unset SSH_AUTH_SOCK SSH_AGENT_PID

name="spwn-sshd-story-$$"
scratch="$(mktemp -d)"
cleanup() {
	docker rm -f "$name" >/dev/null 2>&1 || true
	docker rmi -f "$name" >/dev/null 2>&1 || true
	rm -rf "$scratch"
}
trap cleanup EXIT

ssh-keygen -q -t ed25519 -N '' -C story-host -f "$scratch/host"
ssh-keygen -q -t ecdsa -b 256 -m PEM -N '' -C story-device -f "$scratch/device"
pin="$(ssh-keygen -l -E sha256 -f "$scratch/host.pub" | awk '{print $2}')"

cat >"$scratch/Dockerfile" <<'EOF'
FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends openssh-server >/dev/null \
	&& rm -rf /var/lib/apt/lists/* && mkdir -p /run/sshd && useradd -m -s /bin/sh guest && rm -f /etc/ssh/ssh_host_*
COPY host /etc/ssh/ssh_host_ed25519_key
COPY device.pub /home/guest/.ssh/authorized_keys
RUN chmod 600 /etc/ssh/ssh_host_ed25519_key && chown -R guest:guest /home/guest/.ssh && chmod 700 /home/guest/.ssh \
	&& printf '%s\n' 'HostKey /etc/ssh/ssh_host_ed25519_key' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' \
		'PubkeyAuthentication yes' 'AllowUsers guest' >/etc/ssh/sshd_config.d/story.conf
CMD ["/usr/sbin/sshd", "-D", "-e"]
EOF
docker build -q -t "$name" "$scratch" >/dev/null
docker run -d --name "$name" -p 127.0.0.1::22 "$name" >/dev/null
address="$(docker port "$name" 22/tcp | grep -m 1 '^127\.0\.0\.1:')"
for _ in $(seq 1 50); do
	docker logs "$name" 2>&1 | grep -q "Server listening" && break
	sleep 0.1
done
docker exec "$name" /usr/sbin/sshd -V 2>&1 || true

status=0
(cd __legacy__/go && GOWORK=off go run ./specs/adapters/sshd -address "$address" -user guest -pin "$pin" -host "$(cat "$scratch/host.pub")" -key "$scratch/device") || status=$?
echo "--- sshd"
docker logs "$name" 2>&1 | grep -E "Accepted publickey|Failed|refused|Connection closed|error" | cut -c1-200 | head -20 || true
exit "$status"
