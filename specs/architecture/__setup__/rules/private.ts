import { createHash } from 'node:crypto';

import type { Files } from '../../../__setup__/files.ts';
import type { Rule } from '../rule.ts';

// value: the names no file of this public repository may hold, each by the SHA-256 of its words, lower case and joined
// by nothing: the machines, the roles and the fleet of its owner, and the one invented name the fixtures cross the rule
// with. In the order of the digests, which says nothing of the names.
// invariant: a digest keeps a name off the page and keeps no guess from being checked, so a name that was never public
// is never added here.
const refused: ReadonlySet<string> = new Set([
    '02213effde691c78a1ff744404a87f0a43fdc1615c12fbbc9766cbdc4cec410e',
    '0ad5ecd59defc4a95abab9e6865d274d2fdb6852f03c65954dfd847e97b01243',
    '12e10b6f3dd93047b0622de88992b9b6127462d96396b139377ae9d11d8c56b2',
    '1e86a5c16d668c328e1f49e38b31ad346921341fc58496601cf2c5cf5ccaa966',
    '1f857bba083ac2fc156122b49e318e8d40e5c5fea3bbc77ada8453391bebd7e9',
    '246a05c6da48fa582b59efdd802bef14e5420c342fac24278bb7a3e711345671',
    '28012a967999920959c20a1f969ee0802309cc277c4ef87d494dbbfad2bac146',
    '2b0962eff6b90b35b66646487b9629f86c5194941ba3d4814f705ab6d5d7e2bc',
    '42cee6b0b0c625045f8c6b1069f8f264aceaabe00fc58c48ac02bbe0668895c5',
    '44d18cb9cede240fbe0f327e3ba44afebb524cff91708c4119fc2a6465b11ff5',
    '53eb8d2106e0b324db77e4b3ef72a2380417cd9722c342300c387de706a5caaa',
    '5afc6b938d23c51eadf7b8bc56d207bd3f417c941dec5d1c2a2e5cc0ded10cd7',
    '5c08fe9077dfddf8470970066c2e23644e97d98f44cad4c6708807d91c9f6241',
    '706d38ed9f778eb29280930974ae2d5ca7c1ef3ffe2ad4ba2e5171934ad94a7c',
    '7be1f9eaaf3a22308d0dbc1d0d74a4c282a963351f3aafb9bf50f7c99957f5e8',
    '7d7198d9a5b7dd705f450af54f72235a013fffcf14bfe0049fd6875bb8732b6e',
    '8163817b6b634515397cb5e10577574a4d25c2d72498de4c31dcfb119a0ec45e',
    '81b10c359e19d087075a0531934811c3daa066b7670f97d5bf99b44bb3ec2247',
    '91d44ac462ba67ae9d75686daa16336bde3d534d68a9a1abf9b4c92d65fe4e6e',
    '953824f0859973f7b46dc35b68bc2ffce59ff37033ea74767bd3767765cb6871',
    'b492d621bbdfbebacb409b81e02bd5a75980e2ed4a57a69880ff04392f9ee638',
    'd600300529033efe380cf767a0d1bc0dc2ac1c64a4e58f3ef15fc823b2ffbe13',
    'dfd5306b03e0cdb8da6d7e53364e88ac71418804355f9e4bf584459d7c0746c2',
    'f2303fefe688701ca0a36cba2e2319315a3888f3bee2229ff3eba58109107290',
]);

// value: the invented name among them, written in pieces so that this file never holds it.
export const invented = ['no', 'such', 'fleet'].join('-');

// value: the invented names the fixtures, the demo and the references are written on, as a refusal offers them.
export const instead =
    'as domekitchen-linux, domekitchen-macos or domekitchen-tower for a machine, workshop or foundry for a role, ink-press for a plugin, harbour-fleet for a fleet';

// value: the most words a name is written in, camel case counted, and the lengths of the names, so few of the tree's
// words are digested.
const mostWords = 5;
const shortest = 8;
const longest = 20;

// value: what is no file of the repository: the folders a run or an install writes, at any depth, and the builds of the
// window and of the native doors, each at its own place.
const unread = new Set(['.artifacts', '.cache', '.git', 'node_modules']);
const built = new Set([
    'apps/desktop/dist',
    'apps/desktop/native/target',
    'packages/native/door/target',
]);

function filesUnder(files: Files, folder: string): readonly string[] {
    return files.list(folder).flatMap((entry) => {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (unread.has(entry.name) || built.has(path)) {
            return [];
        }
        return entry.folder ? filesUnder(files, path) : [path];
    });
}

const judged = new Map<string, boolean>();

function isRefused(name: string): boolean {
    if (name.length < shortest || name.length > longest) {
        return false;
    }
    const known = judged.get(name);
    if (known !== undefined) {
        return known;
    }
    const found = refused.has(createHash('sha256').update(name).digest('hex'));
    judged.set(name, found);
    return found;
}

// invariant: a name is found run into a longer one, at its head, its middle or its end, whatever joins its words: a dash,
// a dot, an underscore, a capital or nothing, and with a number after it. Words a space parts are ordinary words, and are
// no name. A name a program joins from two strings is not seen: a text is read as it is written, and never run.
function runHolds(run: string): boolean {
    const parts = run
        .split(/[-._]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/u)
        .map((part) => part.toLowerCase());
    return parts.some((_, at) =>
        parts.slice(at, at + mostWords).some((__, more) => {
            const name = parts.slice(at, at + more + 1).join('');
            return isRefused(name) || isRefused(name.replace(/\d+$/u, ''));
        }),
    );
}

const runs = new Map<string, boolean>();

function holdsName(run: string): boolean {
    const holds = runs.get(run) ?? runHolds(run);
    runs.set(run, holds);
    return holds;
}

const words = /[a-z0-9]+(?:[-._]+[a-z0-9]+)*/giu;

// value: how many times a text holds a refused name, in any case, an escaped line break before it read as one.
function countIn(text: string): number {
    const read = text.includes('\\') ? text.replaceAll(/\\[nrt]/gu, ' ') : text;
    return (read.match(words) ?? []).filter((word) => word.length >= shortest && holdsName(word))
        .length;
}

// value: the file and the first line that holds a name, a name in the path itself left out of it.
function placeOf(path: string, text: string): string {
    const shown = path.replaceAll(words, (word) => (holdsName(word) ? '[name]' : word));
    const line = text.split('\n').findIndex((one) => countIn(one) > 0) + 1;
    return line === 0 ? shown : `${shown}:${String(line)}`;
}

// invariant: no path and no text of the repository, the drafts among them, holds a name of the owner's machines, roles
// or fleet; the refusal says the file and the line and never the name, even one its path holds, since a run's log is as
// public as the tree.
export const unowned: Rule = {
    check: ({ files }) =>
        filesUnder(files, '').flatMap((path) => {
            const read = files.read(path) ?? '';
            const text = read.includes('\u0000') ? '' : read;
            const count = countIn(path) + countIn(text);
            return count === 0
                ? []
                : [
                      `${placeOf(path, text)}: holds a name of the owner's own machines, roles or fleet, ${String(count)} times: write an invented one, ${instead}`,
                  ];
        }),
    id: 'I-38',
    name: "no file holds a name of the owner's machines, roles or fleet",
    protects:
        'the repository is public: a proof is written on an invented fleet, and the real one is proved from a private path',
};
