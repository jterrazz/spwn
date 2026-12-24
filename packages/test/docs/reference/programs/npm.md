# npm

Npm, as far as a case has said what it answers: `whoami --logs-max=0`, the account the registry takes the token of the home's `.npmrc` as, with no file of logs written, so nothing it prints names a moment, and with no notice of a newer npm, which a real one adds the days it finds one. With no token it needs a sign-in, a token the registry refuses is a 401, each exiting 1; a token the state says the registry takes prints its account. And `config get cache`, the whole path of the folder it keeps its cache in.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `npm whoami --logs-max=0`: unattested on ubuntu-24.04, attested on macos
- `npm config get cache`: attested on ubuntu-24.04, attested on macos

## Cases

### cache-elsewhere

a cache the home's .npmrc sets as a whole path, spaces around its =, is that path made clean

Case file: `programs/npm/cases/cache-elsewhere.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/elsewhere/`, which lays `.npmrc` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `npm config get cache`, which answers exit 0.

Standard output:

```text
/var/tmp/npm
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:52:39Z
- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### cache-moved

a cache the home's .npmrc sets below the home, by ~/, is that path under the home

Case file: `programs/npm/cases/cache-moved.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/moved/`, which lays `.npmrc` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `npm config get cache`, which answers exit 0.

Standard output:

```text
$WORKDIR/.cache/npm
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:52:39Z
- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### cache-of-none

with no cache set, npm keeps its cache in .npm under the home

Case file: `programs/npm/cases/cache-of-none.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `npm config get cache`, which answers exit 0.

Standard output:

```text
$WORKDIR/.npm
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:52:38Z
- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### refused

a token the registry no longer takes is a 401, and npm exits 1

Case file: `programs/npm/cases/refused.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/refused/`, which lays `.npmrc` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `npm whoami --logs-max=0`, which answers exit 1.

Standard error:

```text
npm error code E401
npm error 401 Unauthorized - GET https://registry.npmjs.org/-/whoami
npm error Log files were not written due to the config logs-max=0
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: attested by runner `45d75526` on macOS 26.6.2, at 2026-12-24T12:16:04Z

### signed-out

with no token for its registry, npm needs a sign-in, and exits 1

Case file: `programs/npm/cases/signed-out.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `npm whoami --logs-max=0`, which answers exit 1.

Standard error:

```text
npm error code ENEEDAUTH
npm error need auth This command requires you to be logged in.
npm error need auth You need to authorize this machine using `npm adduser`
npm error Log files were not written due to the config logs-max=0
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: attested by runner `45d75526` on macOS 26.6.2, at 2026-12-24T12:16:04Z
