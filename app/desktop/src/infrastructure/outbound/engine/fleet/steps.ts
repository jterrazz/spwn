import { lineAt, shell } from '../../../../application/fleet/commands.ts';
import type { Left } from '../../../../application/fleet/exposed.ts';
import type { Fleet, Marked } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../application/fleet/updated.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import { once } from '../deadline.ts';
import { unreadOf } from '../unread.ts';
import type { Failure, Link, Told } from '../watched.ts';
import { hostOf } from './aimed.ts';
import { answered, everyOf, heardAt, listOf, textOf, whenAvailable } from './asked.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';
import refusals from './refusals.generated.json' with { type: 'json' };
import { plannedInput } from './seated.ts';

const sentence = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

const stepsOf = (answer: unknown): readonly string[] | undefined =>
    everyOf(listOf(answer, 'steps'), (one) =>
        typeof one === 'string' ? sentence(one) : undefined,
    );

// value: why an act cannot be done, before it is asked: its cause, then what to do.
const whyOf = ({ repair, when }: Failure): string =>
    [when, repair]
        .filter((one) => one !== undefined)
        .map((one) => `${sentence(one.replaceAll('`', ''))}.`)
        .join(' ');

function readOf(told: Told): readonly string[] {
    const steps = told.kind === 'answer' ? stepsOf(told.answer) : undefined;
    if (steps === undefined) {
        throw new Error(
            told.kind === 'failure' ? whyOf(told.failure) : unreadOf(told, 'what it would do'),
        );
    }
    return steps;
}

// value: what an update says of an engine too old to mark its plan: the line that does it, on that machine.
function byHand(call: Call, known: Known): string {
    const seat = placedOf(known, text(call, 'on'));
    const on = seat?.machine === undefined ? '' : ' --on {place}';
    const line = lineAt(
        `plugins update ${shell(text(call, 'plugin'))}${on}`,
        seat?.names[1] ?? text(call, 'on'),
    );
    return `The Spwn on this device cannot show this update first. Update it in a terminal: ${line}`;
}

// invariant: a plan with no mark of what it was read from could not hold the act to it, so nothing is asked of it.
function foreseenIn(told: Told, call: Call, known: Known): Marked {
    const steps = readOf(told);
    const mark = told.kind === 'answer' ? textOf(told.answer, 'seen') : undefined;
    if (mark === undefined || mark === '') {
        if (call.name === UPDATE) {
            throw new Error(byHand(call, known));
        }
        throw new Error('What this would do could not be read whole. Nothing was done.');
    }
    const host = told.kind === 'answer' ? hostOf(told.answer) : undefined;
    return { ...(host === undefined ? {} : { host }), mark, steps };
}

// invariant: a plan is asked as one, so the engine answers what the act would do and does none of it.
export function planOf(link: Link, acting: () => Known): NonNullable<Fleet['plan']> {
    return async (call, attempt) => {
        const known = acting();
        const input = plannedInput(call, known);
        if (input === undefined) {
            throw new Error(
                call.name.startsWith('devices.')
                    ? 'Refresh the devices before acting on one.'
                    : 'Refresh the machines before acting on one.',
            );
        }
        return foreseenIn(
            await once(link, { call: call.name, input, word: { planned: true } }, attempt),
            call,
            known,
        );
    };
}

// value: the one plugin a move knows (extensions/storage/contract/acts.ts, `leaves`).
const PLUGIN = 'npm';
const COPIES = /^Copy (?<from>.+) to (?<to>.+) in the home of .+: (?<size>[^:]+)$/u;

function leftIn(told: Told): Left | undefined {
    if (told.kind === 'failure') {
        return told.failure.code === refusals.notLeft
            ? undefined
            : { plugin: PLUGIN, why: whyOf(told.failure) };
    }
    const [copies = ''] = readOf(told);
    return { plugin: PLUGIN, ...COPIES.exec(copies)?.groups };
}

// value: the folder a tool left behind on a place, read from the plan of its move.
export const leftOf =
    (link: Link, known: Known): NonNullable<Fleet['left']> =>
    (place): Follow<Served<Left | undefined>> =>
    (heard) => {
        const seat = placedOf(known, place);
        if (seat === undefined) {
            return answered<Served<Left | undefined>>(link, UNSERVED)(heard);
        }
        const input = { machine: seat.machine ?? 'This Mac', plugin: PLUGIN };
        return whenAvailable(
            link,
            { call: 'storage.move', input, word: { planned: true } },
            (told) => {
                try {
                    heard({ at: heardAt(link), kept: false, kind: 'read', value: leftIn(told) });
                } catch (error) {
                    const said = error instanceof Error ? error.message : String(error);
                    heard({ kind: 'unread', said });
                }
            },
            { report: heard },
        );
    };
