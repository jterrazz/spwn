import { bind } from '../../call/call.ts';
import { given } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { wire } from '../../schema/schema.ts';
import { help } from '../usage.ts';
import { machined, refresh } from './__setup__/specimens.ts';
import { demo, failure, tell, wanted } from './__setup__/told.ts';
import type { Case } from './__setup__/told.ts';

const refreshUsage =
    'command.bad-usage: demo specimen refresh [<name>] [--on <machine>] [--confirm <name> | <machine>] [--json]';
const refreshing = ['specimen', 'refresh'];

const refreshed: readonly Case[] = [
    [
        'one named, its name typed',
        [...refreshing, 'letter', '--on', 'dev', '--confirm', 'letter'],
        0,
        '{"name":"letter"}\n',
        '',
    ],
    [
        'one named, the machine typed',
        [...refreshing, 'letter', '--on', 'dev', '--confirm', 'dev'],
        2,
        '',
        'confirmation.mismatch: dev',
    ],
    [
        'one named, no word',
        [...refreshing, 'letter', '--on', 'dev'],
        2,
        '',
        'confirmation.name-needed: letter is refreshed',
    ],
    [
        'none named, the machine typed',
        [...refreshing, '--on', 'dev', '--confirm', 'dev'],
        0,
        '{"name":""}\n',
        '',
    ],
    [
        'none named, a name typed',
        [...refreshing, '--on', 'dev', '--confirm', 'letter'],
        2,
        '',
        'confirmation.mismatch: letter',
    ],
    [
        'none named, no word',
        [...refreshing, '--on', 'dev'],
        2,
        '',
        'confirmation.name-needed: everything is refreshed',
    ],
    ['none named, a yes', [...refreshing, '--on', 'dev', '--yes'], 2, '', refreshUsage],
    [
        'on This Mac, none named, a name typed',
        [...refreshing, '--confirm', 'macbook'],
        2,
        '',
        'confirmation.name-needed: everything is refreshed',
    ],
];

const optional = { name: { how: 'argument-optional' } } as const;

// value: whether a declaration confirmed by a name it may leave out is refused when the program is composed.
function refusedLeftOut(): boolean {
    const declaration = {
        answers: wire.any(),
        confirm: (): { consequence: string } => ({ consequence: 'it' }),
        errors: [],
        example: 'specimen it',
        inputs: optional,
        mark: 'confirm',
        name: 'specimen.it',
        names: 'name',
        summary: 'It.',
    } as const;
    try {
        bind(declaration, async (_context, input) => await Promise.resolve(input));
        return false;
    } catch {
        return true;
    }
}

describe('usage', () => {
    test('a call confirmed by a name it may leave out asks that name typed again, or the machine name when none is named', async () => {
        // Given - a call that refreshes one thing named, or everything on the machine, asked with each word
        const refresher = machined(refresh());
        const program = demo([refresher]);
        const told = await tell(program, refreshed);
        const context = given(background());
        const yes = await failure(refresh().invoke(context, '{"name":"letter"}'));
        const said = help('demo', refresher.meta());

        // Then - a declaration that names an argument it may leave out is bound (plan amendment 150 (b)); one named is
        // Then - confirmed by its name typed again, none named by the machine's, and a yes never confirms either
        expect(refusedLeftOut()).toBe(false);
        expect(told).toStrictEqual(wanted(refreshed));
        expect(yes?.mode.code).toBe('confirmation.name-needed');
        expect(said).toContain(
            '  --confirm: type <name> again to confirm what the call does, or <machine> when no <name> is named; without it the call says what it would do and stops',
        );
    });
});
