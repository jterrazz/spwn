#!/bin/sh
set -eu

# invariant: this builds the app of the channel `next`, the one the work goes on in beside the release.
exec sh "$(dirname "$0")/build-app.sh" next
