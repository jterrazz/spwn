#!/bin/bash
# The guards of the trial, each taken out in turn on a copy, its test seen red. Run from spike-bun/ on a bench.
set -u
red() {
  local name=$1 file=$2 from=$3 to=$4
  cp "$file" "$file.kept"
  sed -i.bak "s|$from|$to|" "$file" && rm -f "$file.bak"
  if cmp -s "$file" "$file.kept"; then echo "NOT MUTATED: $name"; else
    bun test specs >/tmp/spike-red.log 2>&1
    echo "$name: exit $? ($(grep -c '^(fail)' /tmp/spike-red.log) failing: $(grep '^(fail)' /tmp/spike-red.log | head -3 | tr '\n' ';'))"
  fi
  mv "$file.kept" "$file"
}
red "the peer's user is not held against the engine's" app/engine/engine.ts 'if (user !== door.user)' 'if (user === undefined \&\& door.user < 0)'
red "the word typed is not held against the call's" core/kernel/command.ts 'if (said.typed !== on)' 'if (said.typed === "")'
red "a yes gives the word of a call that names one" core/kernel/call.ts 'if (asksWord \&\& asked.named === undefined)' 'if (asksWord \&\& !asked.given)'
red "an act on a held machine is not refused" core/engine/host/host.ts '!worded.planning \&\& holds(opened.released())' '!worded.planning \&\& false'
red "the child keeps the engine's variables" core/engine/system/child.ts "env: { HOME: room.home, PATH: '/usr/bin:/bin' }," ''
red "the markup letters are written as they are" core/kernel/call.ts 'return JSON.stringify(value).replaceAll(marked' 'return JSON.stringify(value).replaceAll("\\\\u0000"'
bun test specs >/tmp/spike-red.log 2>&1; echo "restored: exit $?"
