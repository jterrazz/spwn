import { nowhere, unreached } from '../domain/unrefreshed.ts';

// value: what keeps, by the way to it and its name, the second each server was found silent: apt could not connect to
// it, for any of its lists, at any try. A server that sent anything, even an error or too slowly, is asked each time,
// and so is one whose name could not be looked up for now. One passed over keeps the second it had. Nothing is kept of
// a refresh that reached no server, whose machine was off the network.
export const silent = [
    String.raw`function server(at, p, h) { split(at, p, "/"); h = p[3]; sub(/^.*@/, "", h); sub(/:[0-9]+$/, "", h)`,
    'if (p[1] !~ /^https?:$/ || h !~ /^[A-Za-z0-9.-]+$/) return ""; sub(/:/, "", p[1]); return p[1] " " h }',
    'FILENAME == "over" { was[$2 " " $3] = $1; next }',
    '/^(Hit|Get):/ { live[server($2)] = 1; reached = 1 }',
    '/^(Err|Ign):/ { lost = server($2); next }',
    `lost != "" && /^  / { if ($0 ~ /^ *(${unreached.join('|')})([^A-Za-z0-9]|$)/) dead[lost] = 1; else live[lost] = 1 }`,
    '{ lost = "" }',
    'END { if (reached) for (one in dead) if (!(one in live)) print (one in was ? was[one] : now), one }',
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
