import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import type { Channel } from '@spwn/core/kernel/program/channels';
import { followsAnother, noFile } from '@spwn/core/machine/machinefile/contract/modes';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { closed } from '../../../application/gateway/engine.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { Json } from '../../../infrastructure/outbound/data/json.ts';
import { Drawn, person, pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';
import { drawn, refusing, sayings, Written } from '../__setup__/run.ts';

// value: what the command line prints for some words, with the engine given, for a reader of its streams.
async function ran(
    engine: Engine,
    reader: Reader,
    ...args: readonly string[]
): Promise<readonly [exit: number, out: string, err: string]> {
    const said = sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, reader);
    const run = new Run({ data, drawn: out, engine, notOpen: said['not-open'] });
    const exit = await run.do(background(), args);
    return [exit, written.said, errors.said];
}

const applied = ['machinefile', 'apply', '--on', 'dev'];

const followsRepair =
    'use the followed file or review the new file and its schedule before switching with `spwn-next machinefile follow <file> --on <machine>`';
const followsWhen =
    'the machine follows another file, and only the file it follows is applied to it';

const distributions = [
    ['next', 'Spwn Next', 'spwn-next'],
    ['release', 'Spwn', 'spwn'],
] as const;

// invariant: the terminal rewrites no word of a refusal: its sentence and its repair reach it filled, with the names a
// person wrote in them, and are said as they came, as what it is about, its cause and the values of a document are; so
// the text says what `--json` says. The line that applies a plan, which the terminal composes, names this program.
function programWords(): void {
    // Given - Spwn Next prints a refusal and a journal containing the literal command spwn apply
    const errors = new Written();
    const out = new Written();
    const drawing = new Drawn({
        answers: pipe,
        data: new Json(out),
        err: errors,
        out,
        present: (call, document) => present(call, document, 'spwn-next'),
        refusals: pipe,
        said: {},
    });

    // When - render the refusal, journal and a plan
    drawing.refuse({
        code: 'demo.refused',
        cause: 'a log line says `spwn apply`',
        exit: 2,
        repair: 'try `spwn-next machines delete spwn mini`, or run `spwn-next machinefile apply` again',
        subject: 'spwn apply',
        type: 'refused',
        when: 'nothing ran: `spwn-next machinefile plan` first',
    });
    drawing.answer({
        call: 'journal.kept',
        document: { lines: [{ at: '2026-12-15', says: 'ran spwn apply' }] },
        words: '',
    });
    drawing.answer({
        call: 'machinefile.plan',
        document: {
            digest: '5d4c6d2b7ef2d037',
            file: 'Machinefile',
            machine: 'dev',
            steps: [{ does: 'say hello', key: 'greeting' }],
        },
        words: '',
    });

    // Then - quoted data keeps its spelling and the generated apply command uses spwn-next
    expect(errors.said).toBe(
        'nothing ran: `spwn-next machinefile plan` first: spwn apply: a log line says `spwn apply`\n  repair: try `spwn-next machines delete spwn mini`, or run `spwn-next machinefile apply` again\n',
    );
    expect(out.said).toBe(
        'lines\n' +
            '2026-12-15\tran spwn apply\n' +
            '\n' +
            'machine\tdev\n' +
            'file\tMachinefile\n' +
            'plan\t5d4c6d2b7ef2d037\n' +
            'greeting\tsay hello\n' +
            'apply it: `spwn-next machinefile apply Machinefile --on dev --seen 5d4c6d2b7ef2d037 --yes`\n',
    );
}

describe('refusals', () => {
    // invariant: one refusal is said three ways and says the same thing: a person reads its sentence in red, then the
    // repair, a pipe the same words with no escape, and `--json` the one error document with its code; each exits with
    // the status of its type.
    test('testARefusalIsSaidThreeWays', async () => {
        // Given - an engine with no such file, one whose machine follows another file, and one that is closed
        const none = refusing(noFile.of('absent.yaml'));
        const follows = refusing(followsAnother.of('Machinefile'));
        const shut = refusing(closed);
        const cases: readonly (readonly [Engine, Reader, readonly string[]])[] = [
            [none, person, [...applied, 'absent.yaml', '--yes']],
            [none, pipe, [...applied, 'absent.yaml', '--yes']],
            [none, pipe, [...applied, 'absent.yaml', '--yes', '--json']],
            [follows, person, [...applied, 'other.yaml', '--yes']],
            [follows, pipe, [...applied, 'other.yaml', '--yes']],
            [follows, pipe, [...applied, 'other.yaml', '--yes', '--json']],
            [shut, person, ['machines', 'list']],
            [shut, pipe, ['machines', 'list']],
            [shut, pipe, ['machines', 'list', '--json']],
        ];
        const said: (readonly [number, string, string])[] = [];
        for (const [engine, reader, args] of cases) {
            said.push(await ran(engine, reader, ...args));
        }

        // Then - each refusal is drawn red for a person, plain for a pipe, and as one error document under --json
        expect(said).toStrictEqual([
            [
                2,
                '',
                '\u001B[31mthe project holds no file of that name: absent.yaml\u001B[0m\n  repair: write the file, or name another\n',
            ],
            [
                2,
                '',
                'the project holds no file of that name: absent.yaml\n  repair: write the file, or name another\n',
            ],
            [
                2,
                '{"error":{"code":"machinefile.no-file","type":"not-found","subject":"absent.yaml","when":"the project holds no file of that name","repair":"write the file, or name another"}}\n',
                '',
            ],
            [2, '', `\u001B[31m${followsWhen}: Machinefile\u001B[0m\n  repair: ${followsRepair}\n`],
            [2, '', `${followsWhen}: Machinefile\n  repair: ${followsRepair}\n`],
            [
                2,
                `{"error":{"code":"machinefile.follows-another","type":"refused","subject":"Machinefile","when":"${followsWhen}","repair":"${followsRepair}"}}\n`,
                '',
            ],
            [
                3,
                '',
                '\u001B[31mSpwn Next is not open\u001B[0m\n  repair: open it: spwn-next open\n',
            ],
            [3, '', 'Spwn Next is not open\n  repair: open it: spwn-next open\n'],
            [
                3,
                '{"error":{"code":"not-open","type":"not-open","subject":"","when":"Spwn Next is not open","repair":"open it: spwn-next open"}}\n',
                '',
            ],
        ]);
    });

    // invariant: the sentences the command line says of its app name that app as its channel names it, and its command
    // by the channel's program: the release says Spwn and `spwn`, next says Spwn Next and `spwn-next`.
    test.each(distributions)(
        '%s: the command line names its channel’s app and its program',
        channelWords,
    );

    // invariant: the words the command line prints of a refusal are screened wherever they came from: a failure whose
    // subject was written whole, and what refused to start the desktop app.
    test('testARefusalPrintsNoSecretItWasHanded', async () => {
        // Given - a failure whose subject holds a token whole, and a desktop app whose refusal names one
        const token = ['g', 'hp_', 'A1b2C3d4E5'.repeat(4)].join('');
        const whole = new FailureError(noFile, `absent.yaml ${token}`);
        const [, drawnOut, drawnErr] = await ran(refusing(whole), pipe, ...applied, '--yes');
        const [, dataOut, dataErr] = await ran(
            refusing(whole),
            pipe,
            ...applied,
            '--yes',
            '--json',
        );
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
            notOpened: { exit: 1, id: 'not-opened', says: 'Spwn Next could not be opened' },
        });
        const exit = await run.do(background(), ['open', '--json']);

        // Then - no output holds the token, and each says what was withheld
        const printed = [drawnOut + drawnErr, dataOut + dataErr, out.said];
        expect(printed.filter((one) => one.includes(token))).toStrictEqual([]);
        expect([
            printed[0]?.includes('absent.yaml withheld'),
            printed[1]?.includes('absent.yaml withheld'),
        ]).toStrictEqual([true, true]);
        expect(exit).toBe(1);
        expect(out.said).toContain('"cause":"the registry refused withheld"');
    });

    // invariant: the word that leads a repair is a sentence of `messages.yaml`, never of the adapter: another word in
    // the list is the word both forms say.
    test('testTheWordOfARepairIsTheListOne', () => {
        // Given - a list whose word for a repair is `fix`
        const said = { repair: { exit: 0, id: 'repair', says: 'fix' } };
        const refusedFor = (reader: Reader): string => {
            const errors = new Written();
            const out = new Written();
            new Drawn({
                answers: reader,
                data: new Json(out),
                err: errors,
                out,
                present,
                refusals: reader,
                said,
            }).refuse({
                code: '',
                cause: '',
                exit: 0,
                repair: 'mend it',
                subject: '',
                type: '',
                when: 'it broke',
            });
            return errors.said;
        };

        // Then - a pipe and a person both lead the repair with `fix`
        expect([refusedFor(pipe), refusedFor(person)]).toStrictEqual([
            'it broke\n  fix: mend it\n',
            '\u001B[31mit broke\u001B[0m\n  fix: mend it\n',
        ]);
    });

    test('only generated commands take the program name of this channel', programWords);
});

function channelWords(channel: Channel, app: string, leaf: string): void {
    // Given - a named distribution channel with its own desktop app and executable
    const said = sayings(channel);

    // Then - the repair opens that app and the progress message points to the same executable
    expect(said['not-open']?.repair).toBe(`open it: ${leaf} open`);
    expect(['not-open', 'opening', 'not-opened'].map((id) => said[id]?.says)).toStrictEqual([
        `${app} is not open`,
        `${app} is opening. ${leaf} status says when it is open.`,
        `${app} could not be opened`,
    ]);
}
