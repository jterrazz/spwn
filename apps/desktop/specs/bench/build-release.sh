#!/bin/sh
set -eu

# invariant: Spwn is the app of the channel `release`, the one the owner installs.
exec sh "$(dirname "$0")/build-app.sh" release
