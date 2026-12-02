# tailscale

`tailscale status`, `serve status` and `funnel status`, the reads a share of a port starts from, and the six runs that set a share and take it back, each to the tailnet alone (`serve`), over https or plain http, or to the internet too (`funnel`), over https alone, as far as a case has said what they answer. A node signed in to no tailnet says it is logged out, exiting 1, and a tailnet served nothing is an empty JSON object: a real run attested both. A node signed in, which a case starts by `signed-in`, and what it answers once signed in, are a HYPOTHESIS of 2026-11-30 written from Tailscale's own words: no proof signs in to a tailnet, so no real run can attest them. What it reads of a machine is each port served, its target, and whether the internet reaches it.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `tailscale status`: unattested on ubuntu-24.04, unattested on macos
- `tailscale serve status --json`: unattested on ubuntu-24.04, unattested on macos
- `tailscale funnel status --json`: unattested on ubuntu-24.04, unattested on macos
- `tailscale serve --bg --https <port> <target>`: unattested on ubuntu-24.04, unattested on macos
- `tailscale serve --bg --http <port> <target>`: unattested on ubuntu-24.04, unattested on macos
- `tailscale funnel --bg --https <port> <target>`: unattested on ubuntu-24.04, unattested on macos
- `tailscale serve --https <port> off`: unattested on ubuntu-24.04, unattested on macos
- `tailscale serve --http <port> off`: unattested on ubuntu-24.04, unattested on macos
- `tailscale funnel --https <port> off`: unattested on ubuntu-24.04, unattested on macos

## Cases

### logged-out

a node signed in to no tailnet says it is logged out

Case file: `programs/tailscale/cases/logged-out.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `tailscale status`, which answers exit 1.

Standard output:

```text
Logged out.
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, 1.104.7, at 2026-12-01T01:23:40Z
- macos: pending, no real run attested it

### nothing-served

a tailnet served nothing reads as an empty object, for serve and for funnel alike

Case file: `programs/tailscale/cases/nothing-served.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `tailscale serve status --json`, which answers exit 0.

Standard output:

```text
{}
```

Run 2: `tailscale funnel status --json`, which answers exit 0.

Standard output:

```text
{}
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, 1.104.7, at 2026-12-01T01:23:40Z
- macos: pending, no real run attested it

### signed-in-funnel

a node signed in funnels a port to the internet on 443, then takes it back

Case file: `programs/tailscale/cases/signed-in-funnel.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.
- Starts `signed-in` with `NAME=box.tail0.ts.net`.

Run 1: `tailscale funnel --bg --https 443 http://127.0.0.1:8080`, which answers exit 0.

Standard output:

```text
Available on the internet:

https://box.tail0.ts.net/
|-- proxy http://127.0.0.1:8080

Funnel started and running in the background.
To disable the proxy, run: tailscale funnel --https=443 off
```

Run 2: `tailscale funnel status --json`, which answers exit 0.

Standard output:

```text
{
  "TCP": {
    "443": {
      "HTTPS": true
    }
  },
  "Web": {
    "box.tail0.ts.net:443": {
      "Handlers": {
        "/": {
          "Proxy": "http://127.0.0.1:8080"
        }
      }
    }
  },
```

Standard output, continued:

```text
  "AllowFunnel": {
    "box.tail0.ts.net:443": true
  }
}
```

Run 3: `tailscale funnel --https 443 off`, which answers exit 0.

Run 4: `tailscale funnel status --json`, which answers exit 0.

Standard output:

```text
{}
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: pending, no real run attested it

### signed-in-serve-http

a node signed in serves a port to its tailnet over plain http, then takes it back by that scheme

Case file: `programs/tailscale/cases/signed-in-serve-http.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.
- Starts `signed-in` with `NAME=box.tail0.ts.net`.

Run 1: `tailscale serve --bg --http 3000 http://127.0.0.1:3000`, which answers exit 0.

Standard output:

```text
Available within your tailnet:

http://box.tail0.ts.net:3000/
|-- proxy http://127.0.0.1:3000

Serve started and running in the background.
To disable the proxy, run: tailscale serve --http=3000 off
```

Run 2: `tailscale serve status --json`, which answers exit 0.

Standard output:

```text
{
  "TCP": {
    "3000": {
      "HTTP": true
    }
  },
  "Web": {
    "box.tail0.ts.net:3000": {
      "Handlers": {
        "/": {
          "Proxy": "http://127.0.0.1:3000"
        }
      }
    }
  }
```

Standard output, continued:

```text
}
```

Run 3: `tailscale serve --http 3000 off`, which answers exit 0.

Run 4: `tailscale serve status --json`, which answers exit 0.

Standard output:

```text
{}
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: pending, no real run attested it

### signed-in-serve

a node signed in serves a port to its tailnet, then takes it back

Case file: `programs/tailscale/cases/signed-in-serve.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.
- Starts `signed-in` with `NAME=box.tail0.ts.net`.

Run 1: `tailscale status`, which answers exit 0.

Standard output:

```text
100.64.0.1  box  admin@  linux  -
```

Run 2: `tailscale serve --bg --https 3000 http://127.0.0.1:3000`, which answers exit 0.

Standard output:

```text
Available within your tailnet:

https://box.tail0.ts.net:3000/
|-- proxy http://127.0.0.1:3000

Serve started and running in the background.
To disable the proxy, run: tailscale serve --https=3000 off
```

Run 3: `tailscale serve status --json`, which answers exit 0.

Standard output:

```text
{
  "TCP": {
    "3000": {
      "HTTPS": true
    }
  },
  "Web": {
    "box.tail0.ts.net:3000": {
      "Handlers": {
        "/": {
          "Proxy": "http://127.0.0.1:3000"
        }
      }
    }
  }
```

Standard output, continued:

```text
}
```

Run 4: `tailscale serve --https 3000 off`, which answers exit 0.

Run 5: `tailscale serve status --json`, which answers exit 0.

Standard output:

```text
{}
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: pending, no real run attested it
