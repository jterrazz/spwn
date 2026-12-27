import { background } from '@spwn/core/kernel/confirmation/context';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { refusedLast } from '../refusing.ts';
import { cleared, real, short } from './__setup__/ground.ts';

afterEach(() => {
    cleared();
});

const mark = `${JSON.stringify({
    pid: 41,
    refused: {
        code: 'memory.other-shape',
        repair: 'start fresh',
        subject: 'memory.db: shape 7',
        when: 'the memory holds a shape',
    },
})}\n`;

// value: a home whose folder of state holds what `lay` puts in it, and what is read there of the last start.
async function readIn(lay: (state: string, home: string) => void): Promise<unknown> {
    const home = short();
    const state = join(home, '.local', 'state', 'spwn-next');
    mkdirSync(state, { mode: 0o700, recursive: true });
    lay(state, home);
    return await refusedLast(background(), { home, state, system: real });
}

describe('refusing', () => {
    test('the refusal the last engine left in the lock is read whole, and its repair', async () => {
        // Given - a lock marked by an engine its memory refused
        const read = await readIn((state) => {
            writeFileSync(join(state, 'engine.lock'), `${mark}\n\n`, { mode: 0o600 });
        });

        // Then - what happened with its subject, and the repair
        expect(read).toStrictEqual({
            repair: 'start fresh',
            says: 'the memory holds a shape: memory.db: shape 7',
        });
    });

    test.each([
        { does: 'no lock', text: undefined },
        { does: 'a pid', text: '41\n' },
        { does: 'a blank mark', text: '\n' },
        { does: 'a refusal cut short', text: mark.slice(0, 40) },
        { does: 'a refusal with no repair', text: '{"pid":41,"refused":{"when":"x"}}\n' },
    ])('a lock that tells no whole refusal reads as none: $does', async ({ text }) => {
        // Given - the lock as another end left it
        const read = await readIn((state) => {
            if (text !== undefined) {
                writeFileSync(join(state, 'engine.lock'), text, { mode: 0o600 });
            }
        });

        // Then - no refusal is told
        expect(read).toBeUndefined();
    });

    test('a lock that is a link to a refusal elsewhere is never followed', async () => {
        // Given - a refusal written outside the folder of state, and a link to it at the lock's name
        const read = await readIn((state, home) => {
            writeFileSync(join(home, 'theirs'), mark, { mode: 0o600 });
            symlinkSync(join(home, 'theirs'), join(state, 'engine.lock'));
        });

        // Then - no refusal is told
        expect(read).toBeUndefined();
    });
});
