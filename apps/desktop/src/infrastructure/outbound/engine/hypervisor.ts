import type { Hypervisor, HypervisorRead } from '../../../application/gateway/engine.ts';
import { request } from './deadline.ts';
import type { Line } from './deadline.ts';
import { windowTimer } from './tauri.ts';
import type { Timer, Told } from './watched.ts';

// value: the words a hypervisor's trust is said in, as the engine says them.
const TRUSTS = ['not-placed', 'not-read', 'trusted', 'untrusted'] as const;

// value: a version as the engine says one: one to four numbers joined by dots.
const VERSION = /^\d{1,6}(?:\.\d{1,6}){0,3}$/u;

function trustOf(value: unknown): Hypervisor['trust'] | undefined {
    return TRUSTS.find((one) => one === value);
}

function fieldOf(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
}

// invariant: a hypervisor is drawn only from an answer whose name is a text, whose trust is one of its words and whose
// version, when it says one, is a version; anything else is none, never a guess.
function hypervisorIn(told: Told): Hypervisor | undefined {
    if (told.kind !== 'answer') {
        return undefined;
    }
    const name = fieldOf(told.answer, 'name');
    const read = trustOf(fieldOf(told.answer, 'trust'));
    const version = fieldOf(told.answer, 'version');
    if (typeof name !== 'string' || name === '' || read === undefined) {
        return undefined;
    }
    if (version === undefined) {
        return { name, trust: read };
    }
    return typeof version === 'string' && VERSION.test(version)
        ? { name, trust: read, version }
        : undefined;
}

/**
 * The hypervisor in use, asked of the engine of this tree once each time it is read, by `hypervisor.show`, a read with
 * no input and no word; none while the engine is absent, refuses, or answers what this desktop cannot read.
 */
export function hypervisorOf(transport: Line, timer: Timer = windowTimer): HypervisorRead {
    return (heard) =>
        request(
            { timer, transport },
            { call: 'hypervisor.show', input: {}, word: {} },
            (told) => {
                heard(hypervisorIn(told));
            },
            {
                expired: () => {
                    heard(undefined);
                },
            },
        );
}
