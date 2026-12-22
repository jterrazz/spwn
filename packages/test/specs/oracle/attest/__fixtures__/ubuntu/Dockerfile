# value: the Ubuntu a real run is made on: the release the emulator models, pinned, with the programs its cases ask.
FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
		bat curl fd-find git iproute2 netcat-openbsd procps python3 >/dev/null \
	&& rm -rf /var/lib/apt/lists/* && userdel ubuntu && useradd -m -s /bin/bash -u 1000 guest
COPY listen.py /srv/listen.py
