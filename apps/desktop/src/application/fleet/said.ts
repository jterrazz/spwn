import type { LibraryEntry, MachineChecks, Need } from './model.ts';
import { servedOf } from './read.ts';
import type { Read, Served } from './read.ts';
import { failing, TITLES } from './titled.ts';

// value: the narrow no-break space between a number and its unit.
export const NB = ' ';

// value: words with a capital first, except a name spelled its own way, as macOS is.
export function capital(said: string): string {
    return /^[a-z]+[A-Z]/u.test(said) ? said : `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
}

// value: a share as every page writes it.
export const percent = (value: number): string => `${String(Math.round(value))}%`;

// value: a check by its title in the Library, the one the plugin that ships it gives, or the one of the plugin named as
// value: it, by the one it is known by here, or by its own short name without any. Two plugins that share a title keep
// value: their short names beside it.
export function checkNamed(name: string, library: readonly LibraryEntry[]): string {
    const given = library.find(
        (one) => one.checks !== undefined && Object.hasOwn(one.checks, name),
    );
    if (given?.checks?.[name] !== undefined) {
        return given.checks[name];
    }
    const { id, kind, title } = library.find((one) => one.id === `@spwn/${name}`) ?? {};
    if (title === undefined) {
        return TITLES.get(name) ?? name;
    }
    const shared = library.some((one) => one.id !== id && one.kind === kind && one.title === title);
    return shared ? `${title} (${name})` : title;
}

// value: how the engine says a check that needs its owner: its short name, what it reads and what is expected of it.
const CHECKED = /^(?<name>[a-z0-9][a-z0-9-]*) is .*, and its Machinefile expects .*$/su;

// value: the services that ask their questions in a terminal, which no sheet can answer: their needs keep the command
// value: (packages/extensions/machines/accounts/store/sign-in, `terminal: true`).
export const AT_TERMINAL: ReadonlySet<string> = new Set(['claude']);

type Health = Served<readonly MachineChecks[]> | undefined;

// value: the account whose sign-in makes the check of a need pass, when that check fails and says one.
function accountOf({ machine, text }: Need, health: Health): string | undefined {
    const name = CHECKED.exec(text)?.groups?.name;
    const checks = servedOf(health ?? [])?.find((one) => one.machine === machine)?.checks;
    const fix = checks?.find((one) => one.id === name && one.state === 'fail')?.fix;
    return fix !== undefined && 'account' in fix ? fix.account : undefined;
}

// invariant: a need carries no sign-in, and the check it is about says which one meets it. Such a need is met by that
// invariant: sign-in, and what the engine says to do by hand stays behind it.
function signing(need: Need, health: Health): Need['resolution'] {
    const { machine, resolution } = need;
    const account = accountOf(need, health);
    if (
        resolution.kind !== 'place' ||
        machine === undefined ||
        account === undefined ||
        AT_TERMINAL.has(account)
    ) {
        return resolution;
    }
    return {
        call: { inputs: { account, on: machine }, name: 'accounts.sign-in' },
        kind: 'act',
        otherwise: resolution.where,
        verb: 'Sign in…',
    };
}

// value: the needs as a person reads them: a check that fails, by its title. What it reads and what is expected of it
// value: are in its Machinefile. Every other sentence is the engine's own.
export const needsNamed = (
    needs: readonly Need[],
    library: readonly LibraryEntry[],
    health?: Health,
): readonly Need[] =>
    needs.map((need) => ({
        ...need,
        resolution: signing(need, health),
        text: need.text.replace(CHECKED, (_, name: string) =>
            failing(checkNamed(name, library), (need.machine ?? need.from) !== undefined),
        ),
    }));

// value: a name as a pattern takes it, letter for letter.
const literal = (name: string): string => name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

// value: what a need is about, by the name a person reads, then as its own sentence may say it: none for the fleet. One
// value: of another Mac says that Mac too, for a machine here may have its name.
export function aboutOf(
    { from, machine }: Need,
    named: (id: string) => string,
): readonly [string, ...string[]] | undefined {
    if (from !== undefined) {
        return from.machine === undefined
            ? [from.mac]
            : [`${from.machine} on ${from.mac}`, from.machine];
    }
    return machine === undefined ? undefined : [named(machine), machine];
}

type Around = { readonly after: string; readonly before: string };

// invariant: a need names its machine once: where its sentence has the name, or else before it. A place said only to
// invariant: name the machine (« on dev ») goes, for the name stands first. `names` is what a person reads, then the id.
export function needAround(names: readonly [string, ...string[]], text: string): Around {
    const own = String.raw`(?<![\w.-])(?:${names.map(literal).join('|')})(?![\w-]|\.\w)`;
    const said = text.replace(new RegExp(` (?:from|in|of|on) ${own}`, 'u'), '');
    const found = new RegExp(own, 'u').exec(said);
    return found === null
        ? { after: `: ${said}`, before: '' }
        : { after: said.slice(found.index + found[0].length), before: said.slice(0, found.index) };
}

// value: the same need in one line, for a list or a voice.
export function needLine(names: readonly [string, ...string[]], text: string): string {
    const { after, before } = needAround(names, text);
    return `${before}${names[0]}${after}`;
}

export function plural(count: number, word: string, many?: string): string {
    return `${count} ${count === 1 ? word : (many ?? `${word}s`)}`;
}

const pad = (value: number): string => String(value).padStart(2, '0');

export function hm(at: number): string {
    const date = new Date(at);
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function day(at: number): string {
    return new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short' });
}

// invariant: a number is said with no trailing ".0", a unit after a narrow no-break space, and terabytes past 999 GB.
const num = (value: number): string => String(Number(value.toFixed(1)));

export function gb(value: number): string {
    return value > 999 ? `${num(value / 1000)}${NB}TB` : `${num(value)}${NB}GB`;
}

// value: the GB in use, whole from one on and to a tenth under it: what runs never reads as 0.
export function usedGb(value: number): string {
    return value >= 1 ? String(Math.round(value)) : num(value > 0 ? Math.max(value, 0.1) : 0);
}

// value: how long an act took, as its live line says it: tenths of a second under 10 s, then seconds, then minutes.
export function dur(ms: number): string {
    if (ms < 10_000) {
        return `${num(Math.round(ms / 100) / 10)}${NB}s`;
    }
    if (ms < 60_000) {
        return `${Math.round(ms / 1000)}${NB}s`;
    }
    return `${Math.floor(ms / 60_000)}${NB}min ${Math.round((ms % 60_000) / 1000)}${NB}s`;
}

// value: how long a whole act usually takes, rounded as far as such a time can be trusted. One nobody waits for has none.
export function usually(ms: number | undefined): string | undefined {
    if (ms === undefined || ms < 5000) {
        return undefined;
    }
    const about =
        ms < 55_000
            ? `${Math.round(ms / 5000) * 5}${NB}s`
            : `${Math.max(1, Math.round(ms / 60_000))}${NB}min`;
    return `Usually takes about ${about}`;
}

// value: how long an operation has run, on the engine's clock, in mono.
export function elapsed(ms: number): string {
    if (ms < 60_000) {
        return `${Math.floor(ms / 1000)}${NB}s`;
    }
    return `${Math.floor(ms / 60_000)}${NB}min ${pad(Math.floor((ms % 60_000) / 1000))}${NB}s`;
}

const HOUR = 3_600_000;

// invariant: the time words of the window have one owner, this file, one function a meaning, each said as the demo
// invariant: says it (util.js `ago`, `stamp`): no page keeps a copy.
// value: how long ago, from an age in milliseconds: "now" under 5 s, then seconds, minutes and hours, and past a day
// value: the day it was.
export function ago(ms: number, now: number): string {
    if (ms < 5000) {
        return 'now';
    }
    if (ms < 60_000) {
        return `${Math.round(ms / 1000)}${NB}s ago`;
    }
    if (ms < HOUR) {
        return `${Math.round(ms / 60_000)}${NB}min ago`;
    }
    return ms < 24 * HOUR ? `${Math.round(ms / HOUR)}${NB}h ago` : day(now - ms);
}

// value: an instant as a row or a tooltip says it: its hour, and its day too once it is more than 20 hours old.
export function stamp(at: number, now: number): string {
    return now - at > 20 * HOUR ? `${day(at)}, ${hm(at)}` : hm(at);
}

// value: the scale a stamp is said at: a block of a page, or a device's whole card, which says the day alone.
export type Scale = 'block' | 'device';

// invariant: a stamp is always the engine's read time: "as of HH:MM" the same day, and the day before that, with its
// hour at the scale of a block.
export function asOf(at: number, now: number, scale: Scale): string {
    if (new Date(at).toDateString() === new Date(now).toDateString()) {
        return `as of ${hm(at)}`;
    }
    return scale === 'device' ? `as of ${day(at)}` : `as of ${day(at)}, ${hm(at)}`;
}

// value: the stamp a read carries: none while it is live or was never read.
export function stampOf<T>(read: Read<T>, now: number, scale: Scale = 'block'): string | undefined {
    return read.kind === 'read' && read.kept ? asOf(read.at, now, scale) : undefined;
}

// value: a service one signs in to, by the name the engine gives it, or else by the store's id, but for GitHub.
export function serviceName(id: string, label?: string): string {
    if (label !== undefined) {
        return label;
    }
    return id === 'gh' || id === 'github' ? 'GitHub' : id;
}
