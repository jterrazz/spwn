#!/bin/zsh -l
# value: the measured run of the story beside it, in a throwaway macOS guest where sudo asks nothing, never on a Mac
# a person uses: `zsh -l specs/acceptance/beside-today/measure.sh`, from a clone of the tree whose pnpm install ran.
# IDLE and PAGES set the two phases in seconds (1800 and 300); OUT the folder the run writes (~/beside-today).
set -u
[ "$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 ] || { echo "measure.sh runs in a virtual Mac alone" >&2; exit 2; }
sudo -n true 2>/dev/null || { echo "measure.sh needs a sudo that asks nothing, for dtrace" >&2; exit 2; }
HERE=${0:A:h}
TREE=${HERE:h:h:h}
IDLE=${IDLE:-1800}
PAGES=${PAGES:-300}
R=${OUT:-$HOME/beside-today}
H=/private/tmp/beside-today-home
APP="$R/Applications/Spwn Next.app"
BIN="$APP/Contents/Resources/bin/spwn-next"
RUNS=/private/tmp/beside-today-station-runs.log
FIFO=/private/tmp/beside-today-stdin
ENV=(env -i HOME=$H LANG=en_US.UTF-8 PATH=/usr/bin:/bin:/usr/sbin:/sbin)
rm -rf $R $H $RUNS $FIFO
mkdir -p $R "$APP/Contents/Resources/bin"
mark() { print -r -- "$(date +%s) $*" >> $R/phases.txt }

(cd $TREE && go build -o "$BIN" ./app/cli) > $R/build.log 2>&1 || { echo "the program does not build: $R/build.log" >&2; exit 1 }
git -C $TREE log -1 --format=%H > $R/commit.txt

mkdir -m 700 $H
mkdir -m 700 -p $H/.local/bin $H/.ssh
print -r -- '#!/bin/sh' > $H/.local/bin/station
print -r -- "echo \"\$*\" >> $RUNS" >> $H/.local/bin/station
print -r -- "printf '%s\\n' '{\"macs\":[{\"name\":\"this\",\"this_mac\":true,\"vms\":[{\"name\":\"dev\",\"state\":\"stopped\"}]}]}'" >> $H/.local/bin/station
chmod 700 $H/.local/bin/station
print -r -- 'Host dev' > $H/.ssh/config
print -r -- '# >>> spwn >>>' > $H/.zshrc

listing() {
  find $H -exec stat -f '%N|%Sp|%z|%m' {} + 2>/dev/null | sort > $R/home-$1.txt
  find /private/tmp -maxdepth 2 -not -name 'beside-today*' -not -path "$H/*" -exec stat -f '%N|%Sp|%m' {} + 2>/dev/null | sort > $R/tmp-$1.txt
  for p in ~/Library/Keychains ~/Library/Preferences/com.apple.security.plist ~/.ssh ~/.local ~/.config ~/.cache ~/.zshrc ~/Library/LaunchAgents "$HOME/Library/Application Support/com.apple.TCC"; do
    [ -e "$p" ] && find "$p" -exec stat -f '%N|%Sp|%z|%m' {} + 2>/dev/null
  done | sort > $R/real-$1.txt
}
listing before

sudo -n sh -c "echo \$\$ > $R/dtrace.pid; exec dtrace -s $HERE/measure.d -o $R/trace.txt" > $R/dtrace.log 2>&1 &
WAITED=$!
sleep 8
DTRACE=$(< $R/dtrace.pid)
mark dtrace $DTRACE

mkfifo $FIFO
exec 3<>$FIFO
( cd / && exec $ENV "$BIN" internal engine < $FIFO > /dev/null 2>&1 3>&- ) &
ENGINE=$!
mark engine $ENGINE
sleep 3
lsof -nP -a -p $ENGINE -iTCP > $R/tcp-start.txt 2>&1

tell() { ( cd / && $ENV "$BIN" "$@" ) > /dev/null 2>&1; print -r -- "$(date +%s) $? $*" >> $R/calls.txt }

mark idle-start
end=$(( $(date +%s) + IDLE ))
while [ $(date +%s) -lt $end ]; do
  tell engine beat 'This Mac'
  tell engine beat dev
  sleep 30
done
mark idle-end

mark pages-start
end=$(( $(date +%s) + PAGES ))
while [ $(date +%s) -lt $end ]; do
  tell pages read machine/overview
  sleep 2
done
mark pages-end

lsof -nP -a -p $ENGINE -iTCP > $R/tcp-end.txt 2>&1
exec 3>&-
for i in {1..50}; do kill -0 $ENGINE 2>/dev/null || break; sleep 0.1; done
kill -0 $ENGINE 2>/dev/null && mark engine-still-alive || mark engine-ended
sleep 3
sudo -n kill -TERM $DTRACE
wait $WAITED
listing after
cp $RUNS $R/station-runs.txt
for part in home tmp real; do diff $R/$part-before.txt $R/$part-after.txt > $R/$part.diff; done

{
  print "commit $(< $R/commit.txt)"
  awk '$2=="idle-start"{s=$1} $2=="idle-end"{e=$1} $2=="pages-start"{ps=$1} $2=="pages-end"{pe=$1} END{print "idle", e-s, "s; pages", pe-ps, "s"}' $R/phases.txt
  print "== programs the engine and its children ran, by phase: count"
  awk -v p="$R/phases.txt" 'BEGIN{while((getline l < p)>0){split(l,f," "); t[f[2]]=f[1]}} $2=="argv"{ph=($1>=t["idle-start"]&&$1<t["idle-end"])?"idle":($1>=t["pages-start"]&&$1<t["pages-end"])?"pages":"edge"; n[ph" "$4]++} END{for(k in n) print n[k], k}' $R/trace.txt | sort -k2,2 -k3
  print "== the released command line's runs, by its words"
  sort $R/station-runs.txt | uniq -c
  print "== the calls of the run, by exit"
  awk '{$1=""; c[$0]++} END{for(k in c) print c[k], "exit" k}' $R/calls.txt | sort -k3
  print "== every write, removal, folder made, change of mode (all processes followed)"
  awk 'NF>3 && $2!="fork" && $2!="argv" && $0 !~ /dtracehelper/ {$1=""; $3=""; print}' $R/trace.txt | sort | uniq -c
  print "== binds, listens and connects of the engine and its clients"
  awk '$2=="bind" || $2=="listen" || $2=="connect" {print $2}' $R/trace.txt | sort | uniq -c
  print "== TCP of the engine, start and end"
  cat $R/tcp-start.txt $R/tcp-end.txt
  print "== the fake home, /tmp and the account's own folders: before against after"
  cat $R/home.diff $R/tmp.diff $R/real.diff
} > $R/summary.txt
mark done
print -r -- "$R/summary.txt"
