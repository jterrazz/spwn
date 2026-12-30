import type { Standing } from '../../../../application/fleet/exposed.ts';
import { everyOf, isObject, listOf, textOf } from './asked.ts';
import { movedIn } from './unlisted.ts';

const STATES = ['absent', 'off', 'on', 'unread'] as const;
const DECIDERS = ['all', 'default', 'file', 'switch'] as const;

// value: how one extension stands on a machine, as extensions.state answers it (packages/core/engine/engine/contract/state.ts).
export function standingOf(answer: unknown): Standing | undefined {
    const [one] =
        everyOf(listOf(answer, 'extensions'), (each) => (isObject(each) ? each : undefined)) ?? [];
    const state = STATES.find((word) => word === textOf(one, 'state'));
    if (state === undefined) {
        return undefined;
    }
    const from = DECIDERS.find((word) => word === textOf(one, 'from'));
    const choices = listOf(one, 'choices');
    const says = textOf(one, 'says');
    const moved = movedIn(says);
    const held = {
        all: textOf(choices, 'all'),
        default: textOf(choices, 'default'),
        file: from === 'file' ? textOf(answer, 'file') : undefined,
        moved,
        own: textOf(choices, 'switch'),
        says: moved === undefined ? says : undefined,
    };
    const said: Partial<Standing> = Object.fromEntries(
        Object.entries(held).filter(([, value]) => value !== undefined && value !== ''),
    );
    return { ...said, ...(from === undefined ? {} : { from }), state };
}
