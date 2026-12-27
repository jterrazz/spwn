import { realKernel } from '@spwn/core/engine/system';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { declared } from '../../../apps/engine/declared.ts';

const root = resolve(import.meta.dir, '../../..');
const command = /name: (?<family>[a-z]+) (?<verb>[a-z-]+), group: (?:agent|os)\b/gu;

// value: the calls the commands of the later spaces would ask, by the names the command line lists them under.
function later(): readonly string[] {
    const listed = readFileSync(join(root, 'apps/cli/commands.yaml'), 'utf8');
    return [...listed.matchAll(command)].map(
        ({ groups }) => `${groups?.family ?? ''}.${groups?.verb ?? ''}`,
    );
}

describe('parked', () => {
    test('a story is parked while the program declares no call of its space', () => {
        // Given - the calls the program declares, and the ones the parked stories wait for
        const kernel = realKernel(() => {
            throw new Error('a declaration of the program ends nothing');
        });
        const calls = new Set(declared(kernel).map((handler) => handler.meta().name));
        const awaited = later();

        // Then - none of them is declared, and a command of the Machine space would be seen
        expect(awaited.length).toBeGreaterThan(0);
        expect(awaited.filter((name) => calls.has(name))).toStrictEqual([]);
        expect(calls.has('machines.list')).toBe(true);
    });
});
