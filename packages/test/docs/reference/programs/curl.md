# curl

`curl -fsS -o /dev/null --max-time 5 -- <url>`: a loopback port over HTTP, silent for 2xx and exit 22 from 400, exit 28 for one that never answers; a host of `.invalid` unresolved, exit 6; anything else is refused.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `curl -fsS -o /dev/null --max-time 5 -- <url>`: attested on ubuntu-24.04, attested on macos

## Cases

### failing-status

a URL of the loopback whose process answers 503 is a failure of -f, exit 22

Case file: `programs/curl/cases/failing-status.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=50503`, `STATUS=503`.

Run 1: `curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50503/health`, which answers exit 22.

Standard error:

```text
curl: (22) The requested URL returned error: 503
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:53:15Z
- macos: attested by runner `45d75526` on macOS 26.6.2, at 2026-12-24T12:16:04Z

### healthy

a URL of the loopback whose process answers 200 is asked silently, exit 0

Case file: `programs/curl/cases/healthy.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=50080`, `STATUS=200`.

Run 1: `curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50080/health`, which answers exit 0.

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:53:15Z
- macos: attested by runner `45d75526` on macOS 26.6.2, at 2026-12-24T12:16:04Z

### unanswered

a URL of the loopback whose process takes the request and never answers is given up after five seconds, exit 28

Case file: `programs/curl/cases/unanswered.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=50081`.

Run 1: `curl -fsS -o /dev/null --max-time 5 -- http://127.0.0.1:50081/health`, which answers exit 28.

Standard error:

```text
curl: (28) Operation timed out after 5{{integer:3}} milliseconds with 0 bytes received
```

Status:

- ubuntu-24.04: attested by runner `af5fdb16` on Ubuntu 24.04.5 LTS, at 2026-12-25T02:51:38Z
- macos: attested by runner `af5fdb16` on macOS 27.2.1, at 2026-12-25T02:50:36Z

### unresolved

a host of the reserved .invalid domain resolves to nothing, exit 6

Case file: `programs/curl/cases/unresolved.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `curl -fsS -o /dev/null --max-time 5 -- https://web.invalid/health`, which answers exit 6.

Standard error:

```text
curl: (6) Could not resolve host: web.invalid
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, curl 8.5.0 (aarch64-unknown-linux-gnu) libcurl/8.5.0 OpenSSL/3.0.13 zlib/1.3 brotli/1.1.0 zstd/1.5.5 libidn2/2.3.7 libpsl/0.21.2 (+libidn2/2.3.7) libssh/0.10.6/openssl/zlib nghttp2/1.59.0 librtmp/2.3 OpenLDAP/2.6.10, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, curl 8.7.1 (x86_64-apple-darwin25.0) libcurl/8.7.1 (SecureTransport) LibreSSL/3.3.6 zlib/1.2.12 nghttp2/1.68.1, at 2026-12-02T10:31:09Z
