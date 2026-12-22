# value: the Ubuntu a real run is made on: the release the emulator models, pinned, with the programs its cases ask.
FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
# value: the day the archive is read at, so another version of a program is a change of this file.
ARG DAY=20261220T000000Z
# invariant: the archive's own signature proves each package; the bare image holds no certificate to check the server's.
RUN sed -i -e "s|^URIs: .*|URIs: https://snapshot.ubuntu.com/ubuntu/$DAY/|" -e "s|^Components: .*|Components: main universe|" -e "s| noble-backports||" /etc/apt/sources.list.d/ubuntu.sources \
	&& printf 'Acquire::Retries "5";\nAcquire::https::Verify-Peer "false";\nAPT::Update::Error-Mode "any";\n' >/etc/apt/apt.conf.d/99snapshot \
	&& apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
		bat curl fd-find git iproute2 netcat-openbsd procps python3 >/dev/null \
	&& rm -rf /var/lib/apt/lists/* && userdel ubuntu && useradd -m -s /bin/bash -u 1000 guest
COPY listen.py /srv/listen.py
