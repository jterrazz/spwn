import { realKernel } from '@spwn/core/engine/system';
import type { Meta } from '@spwn/core/kernel/call/call';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AT_TERMINAL } from '../../../apps/desktop/src/application/fleet/said.ts';
import { ACTIONS } from '../../../apps/desktop/src/infrastructure/inbound/window/parts/recorded.tsx';
import { declared } from '../../../apps/engine/declared.ts';
import { turned } from '../../../apps/engine/held.ts';
import { excused, lined } from '../../../apps/engine/lined.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

function calls(): readonly Meta[] {
    const kernel = realKernel(() => {
        throw new Error('a declaration of the program ends nothing');
    });
    return declared(kernel).map((handler) => handler.meta());
}

// value: the acts the window calls « an action » until it changes a file and opens a folder itself.
const owed = ['library.change', 'sources.open'];

describe('recorded', () => {
    test('every call that changes something leaves a line, or is excused with its reason', () => {
        // Given - each call the program declares that asks for its word, acts or plans
        const all = calls();
        const acts = all.filter((meta) => meta.confirms || meta.acts || meta.plans);

        // When - those with no line are gathered, with the acts the command line answers by itself
        const silent = acts.filter((meta) => !lined(meta)).map(({ name }) => name);
        const here = turned.filter((name) => all.every((meta) => meta.name !== name));

        // Then - they are the excused ones, one for one, each with its reason
        expect([...silent, ...here].toSorted()).toStrictEqual(Object.keys(excused).toSorted());
        expect(Object.values(excused).filter((reason) => reason.trim() === '')).toStrictEqual([]);
    });

    test('every call the journal keeps has its words in the window', () => {
        // Given - each call the program declares that leaves a line
        const kept = calls()
            .filter((meta) => lined(meta))
            .map(({ name }) => name);

        // Then - there are many, and none is an action without a name, but for the ones the window still owes
        expect(kept.length).toBeGreaterThan(30);
        expect(kept.filter((name) => ACTIONS[name] === undefined)).toStrictEqual(owed);
    });

    test('the sign-ins the window sends to a terminal are those that ask there', () => {
        // Given - each service of the store
        const folder = join(root, 'packages/extensions/machines/accounts/store/sign-in');
        const asking = readdirSync(folder)
            .filter((file) => /^terminal: true$/mu.test(readFileSync(join(folder, file), 'utf8')))
            .map((file) => file.replace('.yaml', ''));

        // Then - the same ones
        expect(asking).toStrictEqual([...AT_TERMINAL]);
    });
});
