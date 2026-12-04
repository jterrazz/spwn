import { realKernel } from '@spwn/core/engine/system';
import { readFileSync } from 'node:fs';

import { declaredActs } from '../declared.ts';
import { actsFile, emitActs } from './__setup__/acts.ts';

const kernel = realKernel((code) => {
    throw new Error(`the declaration asked to exit ${String(code)}`);
});

describe('acts', () => {
    test('the acts the desktop’s process lets through are the ones the pages of the program declare, as generated', () => {
        // Given - the file next.rs includes, and what the program's declaration generates
        const written = readFileSync(actsFile, 'utf8');

        // Then - the file is what its source generates: a page's act added and not generated again is red here
        expect(written).toBe(emitActs(declaredActs(kernel)));
    });

    test('the acts of the program are its core parts’ and its extensions’, each once', () => {
        // When - the program's acts are declared, nothing opened
        const acts = declaredActs(kernel);

        // Then - an act of a part of the core and of the extensions are there, none twice, in the order of their names
        expect(
            ['machinefile.apply', 'needs.fix', 'storage.erase'].filter((one) => !acts.includes(one)),
        ).toStrictEqual([]);
        expect([...new Set(acts)].toSorted()).toStrictEqual([...acts]);
    });

    test('each act is listed once, in the order of its name, as the file next.rs includes', () => {
        // Then - the acts given out of order and twice are written once each, sorted, counted in the array's type
        expect(emitActs(['one.b', 'two.a', 'one.a', 'two.a'])).toBe(
            [
                '// value: the calls a button of a page of the program makes, the acts the desktop asks of the engine; written by',
                '// `make generate` from the pages the program lists.',
                'pub const ACTS: [&str; 3] = [',
                '    "one.a",',
                '    "one.b",',
                '    "two.a",',
                '];',
                '',
            ].join('\n'),
        );
    });
});
