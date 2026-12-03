import { followsAnother, noFile } from '@spwn/core/machine/machinefile/contract/modes';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';

import { Run } from '../../application/command/run.ts';
import { closed } from '../../application/gateway/engine.ts';
import type { Engine } from '../../application/gateway/engine.ts';
import { Json } from '../../infrastructure/outbound/data/json.ts';
import { Drawn, person, pipe } from '../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, refusing, sayings, Written } from '../__setup__/run.ts';

// value: what the command line prints for some words, with the engine given, for a reader of its streams.
async function ran(
    engine: Engine,
    reader: Reader,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    const said = await sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, reader);
    const run = new Run({ data, drawn: out, engine, notOpen: said['not-open'] });
    const exit = await run.do(background(), args);
    return [exit, written.said, errors.said];
}

const applied = ['machinefile', 'apply', '--on', 'dev'];

describe('refusals', () => {
    // invariant: one refusal is said three ways and says the same thing: a person reads its sentence in red, then the
    // repair, a pipe the same words with no escape, and `--json` the one error document with its code; each exits with
    // the status of its type.
    test('testARefusalIsSaidThreeWays', async () => {
        const none = refusing(noFile.of('absent.yaml'));
        const follows = refusing(followsAnother.of('Machinefile'));
        const shut = refusing(closed);
        const followsRepair =
            'apply the file it follows, or make it follow this one first with `spwn machinefile follow <file>`';
        const followsWhen =
            'the machine follows another file, and only the file it follows is applied to it';
        const cases: readonly (readonly [Engine, Reader, readonly string[], number, string, string])[] = [
            [none, person, [...applied, 'absent.yaml', '--yes'], 2, '', '\u001B[31mthe project holds no file of that name: absent.yaml\u001B[0m\n  repair: write the file, or name another\n'],
            [none, pipe, [...applied, 'absent.yaml', '--yes'], 2, '', 'the project holds no file of that name: absent.yaml\n  repair: write the file, or name another\n'],
            [none, pipe, [...applied, 'absent.yaml', '--yes', '--json'], 2, '{"error":{"code":"machinefile.no-file","type":"not-found","subject":"absent.yaml","when":"the project holds no file of that name","repair":"write the file, or name another"}}\n', ''],
            [follows, person, [...applied, 'other.yaml', '--yes'], 2, '', `\u001B[31m${followsWhen}: Machinefile\u001B[0m\n  repair: ${followsRepair}\n`],
            [follows, pipe, [...applied, 'other.yaml', '--yes'], 2, '', `${followsWhen}: Machinefile\n  repair: ${followsRepair}\n`],
            [follows, pipe, [...applied, 'other.yaml', '--yes', '--json'], 2, `{"error":{"code":"machinefile.follows-another","type":"refused","subject":"Machinefile","when":"${followsWhen}","repair":"${followsRepair}"}}\n`, ''],
            [shut, person, ['machines', 'list'], 3, '', '\u001B[31mSpwn is not open. Open it: spwn-next open\u001B[0m\n'],
            [shut, pipe, ['machines', 'list'], 3, '', 'Spwn is not open. Open it: spwn-next open\n'],
            [shut, pipe, ['machines', 'list', '--json'], 3, '{"error":{"code":"not-open","type":"not-open","subject":"","when":"Spwn is not open. Open it: spwn-next open","repair":""}}\n', ''],
        ];
        for (const [engine, reader, args, exit, out, err] of cases) {
            expect([args, ...(await ran(engine, reader, ...args))]).toEqual([args, exit, out, err]);
        }
    });

    // invariant: the words the command line prints of a refusal are screened wherever they came from: a failure whose
    // subject was written whole, and what refused to start the desktop app.
    test('testARefusalPrintsNoSecretItWasHanded', async () => {
        const token = `g${'hp_'}${'A1b2C3d4E5'.repeat(4)}`;
        const whole = new FailureError(noFile, `absent.yaml ${token}`);
        for (const args of [
            [...applied, '--yes'],
            [...applied, '--yes', '--json'],
        ]) {
            const [, out, err] = await ran(refusing(whole), pipe, ...args);
            expect(out + err).not.toContain(token);
            expect(out + err).toContain('absent.yaml withheld');
        }
        const out = new Written();
        const data = new Json(out);
        const run = new Run({
            data,
            desktop: {
                open: async () => {
                    await Promise.reject(new Error(`the registry refused ${token}`));
                },
            },
            drawn: data,
            name: 'spwn-next',
            notOpened: { exit: 1, id: 'not-opened', says: 'Spwn could not be opened' },
        });
        expect(await run.do(background(), ['open', '--json'])).toBe(1);
        expect(out.said).not.toContain(token);
        expect(out.said).toContain('"cause":"the registry refused withheld"');
    });

    // invariant: the word that leads a repair is a sentence of `messages.yaml`, never of the adapter: another word in
    // the list is the word both forms say.
    test('testTheWordOfARepairIsTheListOne', () => {
        const said = { repair: { exit: 0, id: 'repair', says: 'fix' } };
        for (const [reader, want] of [
            [pipe, 'it broke\n  fix: mend it\n'],
            [person, '\u001B[31mit broke\u001B[0m\n  fix: mend it\n'],
        ] as const) {
            const errors = new Written();
            const out = new Written();
            new Drawn({ answers: reader, data: new Json(out), err: errors, out, refusals: reader, said }).refuse({
                code: '',
                cause: '',
                exit: 0,
                repair: 'mend it',
                subject: '',
                type: '',
                when: 'it broke',
            });
            expect(errors.said).toBe(want);
        }
    });
});
