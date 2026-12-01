import { afterEach, describe, expect, test } from 'bun:test';

import { ubuntu } from '../__setup__/kit.ts';
import { State } from '../__setup__/program.ts';
import type { Fields } from '../__setup__/program.ts';
import { refusal } from '../__setup__/proof.ts';
import { settled } from '../__setup__/settle.ts';

const hostile = ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty'];

const records = [
    'files',
    'folders',
    'jobs',
    'modes',
    'owners',
    'packages',
    'services',
    'shares',
    'signed',
] as const;

function held(state: State): string[] {
    return records.flatMap((field) =>
        hostile.filter((word) => word in state[field]).map((word) => `${field}.${word}`),
    );
}

const proto = ['__', 'proto', '__'].join('');

function builtIn(state: State): string[] {
    return held(state).filter((name) => name !== `files.${proto}`);
}

function fieldsOf(said: unknown): Partial<Fields> {
    return typeof said === 'object' && said !== null
        ? Object.fromEntries(Object.entries(said))
        : {};
}

describe('records', () => {
    afterEach(settled);

    test('a record of the state holds only what was laid in it, before and after the round trip a world makes', () => {
        // Given - a fresh state, its clone, and its JSON read back as a world reads it, one file laid under the name __proto__
        const { state } = ubuntu().boot({});
        state.files[proto] = 'laid\n';
        const written = JSON.stringify(state);
        const read: unknown = JSON.parse(written);
        const back = new State(fieldsOf(read));

        // Then - no record answers a built-in name, and the laid file is a file
        expect([
            builtIn(state.clone()),
            builtIn(back),
            back.files[proto],
            Object.getPrototypeOf(back.files),
        ]).toStrictEqual([[], [], 'laid\n', null]);
    });

    test('a built-in name is no package, no service, and nothing apt-get holds', () => {
        // Given - Ubuntu asked of packages and services named as built-ins
        const machine = ubuntu().boot({});
        const asked = [
            refusal(() =>
                machine.run(['sudo', '-n', 'apt-get', 'install', '-y', '-qq', 'toString']),
            ),
            machine.run([
                'dpkg-query',
                '--show',
                ['--showformat=$', String.raw`{Version}\n`].join(''),
                'constructor',
            ]).exit,
            machine.run(['systemctl', 'is-active', 'constructor']).stdout,
        ];

        // Then - each is answered as the Go answers a name the state does not hold
        expect(asked).toStrictEqual([
            'nobody has proven what `sudo -n apt-get install -y -qq toString` answers on ubuntu-24.04: add a case',
            1,
            'inactive\n',
        ]);
    });
});
