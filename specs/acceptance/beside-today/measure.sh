#!/bin/zsh -l
# value: the measured run of the story beside it, in a throwaway macOS guest where sudo asks nothing, never on a Mac
# a person uses: `zsh -l specs/acceptance/beside-today/measure.sh`, from a clone of the tree whose pnpm install ran.
# PROGRAM says which program is measured: `typescript` (the default), the engine and the command line `make darwin`
# builds, or `oracle`, the frozen Go program, which is its own engine. IDLE, LOOKING and PAGES set three phases in
# seconds (1800, 300 and 300); OUT the folder the run writes (~/beside-today); its summary is `summary.txt` there,
# written by `count.py`.
# invariant: the programs a read of This Mac may run by a bare name are stood in for by recorders that answer as a
# person signed in to nothing would and write their words down: `gh` and `npm` (the accounts read, the owner's ruling
# on `gh api user` and `npm whoami`), each in the fake home's `.local/bin`, the one folder of it a PATH may name, and
# `station` for the oracle alone, whose roster the port no longer reads (plan amendment 71); the port refuses to open
# in a home where `station` stands.
set -u
[ "$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 ] || { echo "measure.sh runs in a virtual Mac alone" >&2; exit 2; }
sudo -n true 2>/dev/null || { echo "measure.sh needs a sudo that asks nothing, for dtrace" >&2; exit 2; }
HERE=${0:A:h}
TREE=${HERE:h:h:h}
PROGRAM=${PROGRAM:-typescript}
IDLE=${IDLE:-1800}
LOOKING=${LOOKING:-300}
PAGES=${PAGES:-300}
R=${OUT:-$HOME/beside-today}
H=/private/tmp/beside-today-home
APP="$R/Applications/Spwn Next.app"
BIN="$APP/Contents/Resources/bin/spwn-engine"
CLI="$R/cli/spwn-next"
RUNS=/private/tmp/beside-today-stand-in-runs.log
FIFO=/private/tmp/beside-today-stdin
ENV=(env -i HOME=$H LANG=en_US.UTF-8 PATH=/usr/bin:/bin:/usr/sbin:/sbin)
rm -rf $R $H $RUNS $FIFO
mkdir -p $R "$APP/Contents/Resources/bin" "${CLI:h}"
mark() { print -r -- "$(date +%s) $*" >> $R/phases.txt }

case $PROGRAM in
typescript)
  (cd $TREE && make -s darwin && cp .artifacts/bun/darwin-arm64/engine "$BIN" && cp .artifacts/bun/darwin-arm64/spwn-supervise "${BIN:h}/spwn-supervise" && cp .artifacts/bun/darwin-arm64/spwn "$CLI") > $R/build.log 2>&1 || { echo "the program does not build: $R/build.log" >&2; exit 1 };;
oracle)
  (cd $TREE && make -s oracle-shared && cd __legacy__/go && GOWORK=off go build -o "$BIN" ./app/cli && cp "$BIN" "$CLI") > $R/build.log 2>&1 || { echo "the program does not build: $R/build.log" >&2; exit 1 };;
*) echo "PROGRAM is typescript or oracle, not $PROGRAM" >&2; exit 2;;
esac
git -C $TREE log -1 --format=%H > $R/commit.txt
shasum -a 256 "$BIN" "$CLI" > $R/binary.sha

mkdir -m 700 $H
mkdir -m 700 -p $H/.local/bin $H/.ssh
standin() {
  print -r -- '#!/bin/sh' > $H/.local/bin/$1
  print -r -- "echo \"$1 \$*\" >> $RUNS" >> $H/.local/bin/$1
  print -r -- "$2" >> $H/.local/bin/$1
  chmod 700 $H/.local/bin/$1
}
standin gh "echo 'You are not logged into any GitHub hosts. To log in, run: gh auth login' >&2; exit 4"
standin npm "echo 'npm error code ENEEDAUTH' >&2; exit 1"
[ $PROGRAM = oracle ] && standin station "printf '%s\\n' '{\"macs\":[{\"name\":\"this\",\"this_mac\":true,\"vms\":[{\"name\":\"dev\",\"state\":\"stopped\"}]}]}'"
: > $RUNS
print -r -- 'Host dev' > $H/.ssh/config
print -r -- '# >>> spwn >>>' > $H/.zshrc

listing() {
  find $H -exec stat -f '%N|%Sp|%z|%m' {} + 2>/dev/null | sort > $R/home-$1.txt
  find /private/tmp -maxdepth 2 -not -name 'beside-today*' -not -path "$H/*" -exec stat -f '%N|%Sp|%m' {} + 2>/dev/null | sort > $R/tmp-$1.txt
  for p in ~/Library/Keychains ~/Library/Preferences/com.apple.security.plist ~/.ssh ~/.local ~/.config ~/.cache ~/.zshrc ~/Library/LaunchAgents "$HOME/Library/Application Support/com.apple.TCC"; do
    [ -e "$p" ] && find "$p" -exec stat -f '%N|%Sp|%z|%m' {} + 2>/dev/null
  done | sort > $R/real-$1.txt
  sudo -n ls -la /var/db/sudo/ts > $R/sudo-$1.txt 2>&1
}
listing before

sudo -n sh -c "echo \$\$ > $R/dtrace.pid; exec dtrace -s $HERE/measure.d -o $R/trace.txt" > $R/dtrace.log 2>&1 &
WAITED=$!
sleep 8
DTRACE=$(< $R/dtrace.pid)
mark dtrace $DTRACE

mkfifo $FIFO
opened() {
  exec 3<>$FIFO
  ( cd / && exec $ENV "$BIN" internal engine < $FIFO > /dev/null 2>&1 3>&- ) &
  ENGINE=$!
  mark $1 $ENGINE
  sleep 3
}
tell() {
  ( cd / && $ENV "$CLI" "$@" ) > $R/told.txt 2>&1
  local code=$?
  print -r -- "$(date +%s) $code $*" >> $R/calls.txt
  [ $code = 0 ] || print -r -- "$code $* : $(head -c 200 $R/told.txt | tr '\n' ' ')" >> $R/refusals.txt
}

opened engine
lsof -nP -a -p $ENGINE -iTCP > $R/tcp-start.txt 2>&1

mark idle-start
end=$(( $(date +%s) + IDLE ))
while [ $(date +%s) -lt $end ]; do
  tell engine beat 'This Mac'
  tell engine beat dev
  sleep 30
done
mark idle-end

mark looking-start
end=$(( $(date +%s) + LOOKING ))
while [ $(date +%s) -lt $end ]; do
  tell status
  tell needs list
  tell permissions list
  for on in dev 'This Mac'; do
    tell overview read --on $on
    tell storage show --on $on
    tell accounts list --on $on
  done
  tell activity show --on 'This Mac'
  tell automations list --on 'This Mac' --all
  tell awake show --on 'This Mac'
  tell ports list --on 'This Mac'
  tell servers list --on 'This Mac'
  tell engine beat 'This Mac'
  tell engine beat dev
  sleep 30
done
mark looking-end

mark pages-start
end=$(( $(date +%s) + PAGES ))
while [ $(date +%s) -lt $end ]; do
  tell pages read machine/overview
  sleep 2
done
mark pages-end

lsof -nP -a -p $ENGINE -iTCP > $R/tcp-end.txt 2>&1
mark restart-start
tell pages read machine/overview &
TOLD=$!
sleep 0.2
kill -9 $ENGINE
mark killed $ENGINE
wait $TOLD
exec 3>&-
opened engine-again
tell status
tell pages read machine/overview
exec 3>&-
for i in {1..50}; do kill -0 $ENGINE 2>/dev/null || break; sleep 0.1; done
kill -0 $ENGINE 2>/dev/null && mark engine-still-alive || mark engine-ended
mark restart-end
sleep 3
sudo -n kill -TERM $DTRACE
wait $WAITED
listing after
cp $RUNS $R/stand-in-runs.txt
for part in home tmp real sudo; do diff $R/$part-before.txt $R/$part-after.txt > $R/$part.diff; done
mark done
{
  print "program $PROGRAM"
  print "commit $(< $R/commit.txt)"
  print "binary $(< $R/binary.sha)"
  python3 -I $HERE/count.py $R $H $RUNS
  print "== what each call that did not exit 0 said"
  [ -f $R/refusals.txt ] && sort $R/refusals.txt | uniq -c
  print "== the stand-ins' runs, by their words"
  sort $R/stand-in-runs.txt | uniq -c
  print "== TCP of the engine, start and end"
  cat $R/tcp-start.txt $R/tcp-end.txt
  print "== the fake home, /tmp, the account's own folders and sudo's tickets: before against after"
  cat $R/home.diff $R/tmp.diff $R/real.diff $R/sudo.diff
} > $R/summary.txt 2>&1
print -r -- "$R/summary.txt"
