#!/usr/bin/env bash
# value: the harness of lot T0-SSH, run on a bench from the repository's root: throwaway keys in a temporary folder,
# the Go oracle built from this tree, the TypeScript end run by the pinned Bun as it is and built by
# `bun build --compile`, and the real sshd story where the system has one to stand (Linux: a container; macOS: the
# system's sshd as this user on a loopback port). Nothing reaches an ssh agent, a configuration of ssh, or a host
# beyond the loopback. Usage: run.sh <out folder> [darwin-program], the second when the compiled program was built
# elsewhere.
set -uo pipefail
unset SSH_AUTH_SOCK SSH_AGENT_PID
out="$1"
mkdir -p "$out"
folder="$(cd "$(dirname "$0")" && pwd)"
here="$folder/__setup__"
scratch="$(mktemp -d)"
pids=()
cleanup() {
	for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null; done
	rm -rf "$scratch"
}
trap cleanup EXIT

oracle="${ORACLE:-$out/oracle}"
if [ ! -x "$oracle" ]; then
	(cd "$folder/oracle" && go build -o "$oracle" .) || exit 3
fi
"$oracle" keygen "$scratch/go.pem" || exit 3
ssh-keygen -q -t ecdsa -b 256 -m PEM -N '' -C ts -f "$scratch/ts.pem"
ssh-keygen -q -t ed25519 -N '' -C guest -f "$scratch/guest"
ts_line="$(ssh-keygen -y -f "$scratch/ts.pem" | cut -d' ' -f1,2)"
port=$((20000 + RANDOM % 20000))
"$oracle" door -address "127.0.0.1:$port" -key "$scratch/go.pem" -trust "$ts_line" >"$out/go-door.log" 2>&1 &
pids+=($!)
sleep 1

program="${2:-}"
status=0
args=(link --oracle "$oracle" --door "$port" --go-key "$scratch/go.pem" --ts-key "$scratch/ts.pem" --guest "$scratch/guest")
if [ -z "$program" ]; then
	bun "$here/settle.ts" capabilities >"$out/capabilities.md" 2>&1 || status=$((status + 1))
	bun "$here/settle.ts" "${args[@]}" >"$out/link.md" 2>&1 || status=$((status + 1))
	bun build --compile "$here/settle.ts" --outfile "$out/settle-unflagged" >"$out/compile-unflagged.log" 2>&1
	echo "exit=$?" >>"$out/compile-unflagged.log"
	bun build --compile --external cpu-features "$here/settle.ts" --outfile "$out/settle" >"$out/compile.log" 2>&1 || status=$((status + 1))
	bun build --compile --external cpu-features --target=bun-darwin-arm64 "$here/settle.ts" --outfile "$out/settle-darwin" >>"$out/compile.log" 2>&1 || status=$((status + 1))
	program="$out/settle"
fi
"$program" capabilities >"$out/capabilities-compiled.md" 2>&1 || status=$((status + 1))
"$program" "${args[@]}" >"$out/link-compiled.md" 2>&1 || status=$((status + 1))

ssh-keygen -q -t ed25519 -N '' -C story-host -f "$scratch/host"
pin="$(ssh-keygen -l -E sha256 -f "$scratch/host.pub" | awk '{print $2}')"
sshd_port=$((20000 + RANDOM % 20000))
if [ "$(uname -s)" = Linux ]; then
	name="t0-ssh-sshd-$$"
	cat >"$scratch/Dockerfile" <<'EOF'
FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends openssh-server >/dev/null \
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
	trap 'docker rm -f "$name" >/dev/null 2>&1; docker rmi -f "$name" >/dev/null 2>&1; cleanup' EXIT
	for _ in $(seq 1 50); do docker logs "$name" 2>&1 | grep -q "Server listening" && break; sleep 0.1; done
	docker exec "$name" /usr/sbin/sshd -V >"$out/sshd-version.txt" 2>&1
	user=guest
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
	/usr/sbin/sshd -V >"$out/sshd-version.txt" 2>&1
	/usr/sbin/sshd -D -e -f "$scratch/sshd_config" >"$out/sshd.log" 2>&1 &
	pids+=($!)
	sleep 1
fi
for runner in "bun $here/settle.ts" "$program"; do
	[ "$runner" = "bun $here/settle.ts" ] && [ -n "${2:-}" ] && continue
	tag="$( [ "$runner" = "$program" ] && echo compiled || echo bun)"
	$runner story --host 127.0.0.1 --port "$sshd_port" --user "$user" --pin "$pin" --host-line "$scratch/host.pub" \
		--key "$scratch/ts.pem" >"$out/story-$tag.md" 2>&1 || status=$((status + 1))
done
echo "status=$status" >"$out/status"
exit "$status"
