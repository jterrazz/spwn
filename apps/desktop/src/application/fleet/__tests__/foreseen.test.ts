import { describe, expect, test } from 'vitest';

import { aheadOf, foldedOf } from '../foreseen.ts';
import type { Foreseen } from '../foreseen.ts';

const seen: Foreseen = {
    coverable: true,
    digest: 'sha256:1',
    gives: { protection: false, scopes: [] },
    notices: [],
    plugins: [],
    steps: [],
    unknown: [],
};
const fetched = {
    does: 'run the install script of @spwn/rtk, fetched from https://tools.example/install.sh as the install runs, of the plugin sha256:1',
    run: 'sh',
    root: false,
};
const script = { kind: 'script', says: 'what the script https://tools.example/install.sh serves' };

describe('foreseen', () => {
    test('a script from an address is always said, once, by its address', () => {
        // Given - a script the engine fetches, which it also says nobody can read yet
        const both = aheadOf({ ...seen, steps: [fetched], unknown: [script] });
        const step = aheadOf({ ...seen, steps: [fetched] });
        const nameless = aheadOf({
            ...seen,
            unknown: [{ kind: 'script', says: 'what it serves' }],
        });

        // Then - one plain line, even where no address is given
        expect(both).toStrictEqual(['Runs a script from tools.example.']);
        expect(step).toStrictEqual(both);
        expect(nameless).toStrictEqual([
            'Runs a script that can be read only once the computer exists.',
        ]);
    });

    test('two scripts of one host are counted', () => {
        // Given - two addresses of the same host
        const other = { ...fetched, does: fetched.does.replaceAll('install.sh', 'other.sh') };
        const lines = aheadOf({ ...seen, steps: [fetched, other], unknown: [script] });

        // Then - none hides behind the other
        expect(lines).toStrictEqual(['Runs 2 scripts from tools.example.']);
    });

    test('versions are one line, and what is for a technician waits in the details', () => {
        // Given - what every preview leaves to the computer
        const unknown = [
            { kind: 'chosen', says: 'the version of each package said to be chosen at install' },
            { kind: 'held', says: 'what the image already holds' },
            { kind: 'target', says: 'the architecture of the system: none was given' },
        ];
        const all = { ...seen, unknown };

        // Then - nothing is lost
        expect(aheadOf(all)).toStrictEqual(['Some versions are chosen when it installs.']);
        expect(foldedOf(all)).toStrictEqual(unknown.map(({ says }) => says));
    });

    test('what this window has no words for is never folded away', () => {
        // Given - a kind of a newer engine, and a notice
        const all = { ...seen, notices: ['a notice'], unknown: [{ kind: 'home', says: 'a file' }] };

        // Then - both stand in sight, as the engine says them
        expect(aheadOf(all)).toStrictEqual(['a file', 'a notice']);
        expect(foldedOf(all)).toStrictEqual([]);
    });
});
