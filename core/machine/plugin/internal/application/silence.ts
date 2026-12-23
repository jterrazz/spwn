import { nowhere, unreached } from '../domain/unrefreshed.ts';

// value: the server of an address, by the way to it and its name; empty for an address that is none.
const server = [
    String.raw`function server(at, p, h) { split(at, p, "/"); h = p[3]; sub(/^.*@/, "", h); sub(/:[0-9]+$/, "", h)`,
    'if (p[1] !~ /^https?:$/ || h !~ /^[A-Za-z0-9.-]+$/) return ""; sub(/:/, "", p[1]); return p[1] " " h }',
];

// value: what keeps, by the way to it and its name, the second each server was found silent: apt waited for it in
// vain, for all of its lists, at every try. A server that answered is asked each time, whatever it said, and so is one
// that is known at once not to be there: its port refused, no network leads to it, or its name was not found. One that
// connected and went quiet is marked `?`: apt says only that the connection failed or timed out, never whether a byte
// came. One passed over keeps the second it had. Nothing is kept of a refresh that reached no server, whose machine was
// off the network.
export const silent = [
    ...server,
    'FILENAME == "over" { was[$2 " " $3] = $1; next }',
    '/^(Hit|Get):/ { live[server($2)] = 1; reached = 1 }',
    '/^(Err|Ign):/ { lost = server($2); next }',
    `lost != "" && index($0, "${nowhere}") { dead[lost] = 1; lost = "" }`,
    'lost != "" && /Connection refused|Network is unreachable/ && !/timed out|No route to host/ { live[lost] = 1; lost = "" }',
    `lost != "" && /^  / { if ($0 ~ /^ *(${unreached.join('|')})([^A-Za-z0-9]|$)/) dead[lost] = 1; else if (/^ *Connection (failed|timed out)/) mute[lost] = 1; else live[lost] = 1 }`,
    '{ lost = "" }',
    'END { if (!reached) exit; for (one in dead) if (!(one in live) && !(one in mute)) print (one in was ? was[one] : now), one',
    'for (one in mute) if (!(one in live)) print "?", one }',
].join('\n');

// value: one address to ask of each server listed that a source names: its root, with no user, password or path, since a
// path can hold a token and every program of the machine can read the words another is started with.
export const addressed = [
    ...server,
    'FNR == NR { asked[$2 " " $3] = 1; next }',
    String.raw`{ one = server($0) } one != "" && one in asked { sub(/[^\/]*@/, ""); split($0, at, "/"); print one, at[1] "//" at[3] "/"; delete asked[one] }`,
].join('\n');

// value: the seconds a server that was silent has for its first byte.
const firstByte = 5;

// invariant: a server is silent only when it sent nothing for all that time, or its machine is not there: with one byte
// of an answer, a port that refuses, a name not found or a certificate refused, apt asks it under its own limits. It is
// asked by apt's own helper, so through the proxy and with the certificates apt has, and what it prints, which can hold
// a password, is kept nowhere. Servers are asked at once, so many cost no more than one. Without the helper none is
// called silent.
export const hearing = [
    `unheard() { said=$(timeout -k 1 ${String(firstByte)} /usr/lib/apt/apt-helper -o Acquire::Retries=0 -o "Debug::Acquire::$1=true" download-file "$3" "$PWD/heard.$1.$2" 2>&1); end=$?`,
    'rm -f "heard.$1.$2"; case "$said" in *"Answer for:"*) return 1 ;; esac',
    '[ "$end" = 124 ] || echo "$said" | grep -q "No route to host"; }',
    'hear() { [ -s "$1" ] || return 0',
    'apt-get indextargets --no-release-info --format "$uri" 2>/dev/null | awk "$addressed" "$1" - >asking',
    'while read -r how name at; do { unheard "$how" "$name" "$at" && echo "$(date +%s) $how $name" >>"$2"; } & done <asking',
    'wait; rm -f asking; }',
].join('\n');

// invariant: the file of silent servers is trusted for nothing. A line of it counts only when it is a second, `http` or
// `https` and a name, with nothing else, its second neither after now nor older than what is kept. Any other line is
// dropped, and its source is asked: that costs time and loses nothing.
export const trusted = [
    '$0 == $1 " " $2 " " $3 && $1 ~ /^[0-9]+$/ && length($1) < 12',
    '$1 + 0 <= now + 0 && $1 + 0 > now - keep',
    '$2 ~ /^https?$/ && $3 ~ /^[A-Za-z0-9.-]+$/',
].join(' && ');

// value: the words that give apt, for each server passed over, an address where nothing listens; no pause between tries.
export const skipping = [
    'NR == 1 { print "-oAcquire::Retries::Delay=false" }',
    `{ print "-oAcquire::" $2 "::Proxy::" $3 "=http://${nowhere}" }`,
].join('\n');

// value: how long ago each server passed over was found silent, of those a source still names.
export const passed = [
    'FILENAME == "silent" { still[$2 " " $3] = 1; next }',
    '($2 " " $3) in still { print "Over:" (now - $1) " " $2 "://" $3 }',
].join('\n');
