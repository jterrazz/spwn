import { bind } from '@spwn/core/kernel/call/call';
import { GoesOnError } from '@spwn/core/kernel/command/leaving';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';
import { describe, expect, test } from 'vitest';

import { goingOn } from '../../../application/command/going.ts';
import { Run } from '../../../application/command/run.ts';
import type { Answer } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';

const cancelled = new Mode({
    code: 'example.cancelled',
    repair: 'copy it again',
    type: refused,
    when: 'the copy was cancelled, and what was there is untouched',
});

// value: what a person reads and the status they get, when they cancel as the engine answers what is given.
async function left(
    told: (each: (answer: Answer) => void) => void,
    words: readonly string[] = ['machines', 'cp', 'a', 'dev:'],
    placed = (typed: readonly string[]): readonly string[] => typed,
) {
    const said = sayings();
    const { data, drawn: output, errors, out } = drawn(said, pipe);
    const [context, cancel] = withCancel(background());
    const run = new Run({
        data,
        drawn: output,
        engine: {
            ask: async (_context, _words, each) => {
                await Promise.resolve();
                cancel();
                told(each);
            },
        },
        goesOn: (call) => said[goingOn(call, call.confirms)],
        named: () => ['machines.cp', true],
        placed,
    });
    const exit = await run.do(context, words);
    return { err: errors.said, exit, out: out.said };
}

// value: an act the engine goes on with once its person left.
function goes(name: string, confirms = true) {
    return (): never => {
        const call = bind(
            {
                answers: wire.document('Nothing', {}),
                errors: [],
                example: name.replace('.', ' '),
                inputs: {},
                mark: 'acts',
                name,
                summary: 'Run on.',
            },
            async () => await Promise.resolve({}),
        );
        throw new GoesOnError({ ...call.meta(), confirms });
    };
}

function goesOn(command: string): string {
    return `Spwn goes on with \`spwn-next ${command}\`\n`;
}

describe('leaving', () => {
    test('a person who cancels is told in one line how it ended, and never an empty answer', async () => {
        // Given - a copy the engine stopped, one it never answered, and one that was already done
        const stopped = await left(() => {
            throw cancelled.of('dev:~/a');
        });
        const silent = await left((each) => {
            each({ call: 'machines.cp', document: undefined, words: '' });
        });
        const done = await left((each) => {
            each({ call: '', document: undefined, words: 'copied\n' });
        });

        // Then - each exits as interrupted: the first says it was cancelled, the second nothing, the last that it is done
        expect(stopped.err).toContain('was cancelled, and what was there is untouched: dev:~/a');
        expect(silent).toStrictEqual({ err: '', exit: 130, out: '' });
        expect([stopped.exit, stopped.out, done.exit, done.out]).toStrictEqual([
            130,
            '',
            130,
            'copied\n',
        ]);
    });

    test('a person who leaves an act that goes on is told so once, and where to see it', async () => {
        // Given - an act the journal keeps, a start, one that closes the engine, one nothing keeps, and a lookup
        const said = await Promise.all([
            left(goes('machines.delete'), ['machines', 'delete', 'web', '--yes']),
            left(goes('machines.start', false), ['machines', 'start', 'web']),
            left(goes('engine.quit'), ['quit', '--yes']),
            left(goes('settings.set', false), ['settings', 'set', 'theme', 'dark']),
            left(goes('machines.delete'), ['--yes', 'machines', 'delete', 'web']),
            left(goes('machines.exec', false), ['machines', 'exec', 'web', '--', 'ls']),
            left(goes('plugins.install'), [
                'plugins',
                'install',
                'ai/claude',
                '--set',
                "motto=it's here",
                'machines/my lab.yaml',
            ]),
        ]);

        // Then - each is named as it was typed, able to run as it is, and exits as interrupted
        const journal = '  repair: once it has ended, `spwn-next journal` says how\n';
        expect(said.map(({ err }) => err)).toStrictEqual([
            `${goesOn('machines delete web --yes')}${journal}`,
            `${goesOn('machines start web')}  repair: \`spwn-next machines\` says when it runs\n`,
            goesOn('quit --yes'),
            goesOn('settings set theme dark'),
            `${goesOn('--yes machines delete web')}${journal}`,
            '',
            `${goesOn(String.raw`plugins install ai/claude --set 'motto=it'\''s here' 'machines/my lab.yaml'`)}${journal}`,
        ]);
        expect(said.map(({ exit, out }) => [exit, out])).toStrictEqual(said.map(() => [130, '']));
    });

    test('a file is named as it was typed, not as the engine was asked for it', async () => {
        // Given - a file of the project, placed for the engine
        const { err } = await left(
            goes('images.build'),
            ['images', 'build', 'machines/dev.yaml'],
            (words) =>
                words.map((word) => (word.endsWith('.yaml') ? 'project:%2Fhome%2Fdev' : word)),
        );

        // Then - the command said is the one typed
        expect(err).toContain(goesOn('images build machines/dev.yaml'));
    });

    test('no secret typed on the line is said again', async () => {
        // Given - words that hold a secret, alone and in an option
        const secret = `ghp_${'a1B2'.repeat(9)}`;
        const { err } = await left(goes('plugins.install'), [
            'plugins',
            'install',
            'git',
            `--set=token=${secret}`,
            secret,
        ]);

        // Then - neither is in the sentence
        expect(err).toContain('Spwn goes on with `spwn-next plugins install git');
        expect(err).not.toContain(secret);
    });

    test.each([
        ['a home a shell would open', ['--set', 'a=~/b'], "--set 'a=~/b'"],
        ['a home inside a word', ['a:~/b'], "'a:~/b'"],
        ['a letter that moves the terminal', ['a\u001B[2Jb'], String.raw`$'a\x1b[2Jb'`],
        ['a quote beside it', ["it's\n\\"], String.raw`$'it\'s\x0a\\'`],
        ['a letter nobody sees', ['a\u202Eb'], String.raw`$'a\xe2\x80\xaeb'`],
    ])('%s is said so that a shell reads it as it was typed', async (_case, typed, said) => {
        // Given - an act that goes on, with that word on its line
        const { err } = await left(goes('plugins.install'), ['plugins', 'install', ...typed]);

        // Then - it is written, never run nor obeyed
        expect(err).toContain(goesOn(`plugins install ${said}`));
    });

    test.each([
        ['with a quote and a blank', ['--token', "it's my x"], '--token withheld'],
        ['after its own name', ["--token=it's my x"], '--token=withheld'],
        ['before the host', ['https://opensesame@host/a'], 'https://withheld@host/a'],
        [
            'told by the word before it',
            ['Authorization:', 'Bearer', 'opensesame12345678'],
            'Authorization: Bearer withheld',
        ],
        ['kept in a file', ['--token', './a'], '--token ./a'],
    ])('a secret %s is hidden whole', async (_case, typed, said) => {
        // Given - an act that goes on, with that secret on its line
        const { err } = await left(goes('plugins.install'), ['plugins', 'install', ...typed]);

        // Then - no piece of it is said
        expect(err).toContain(goesOn(`plugins install ${said}`));
    });

    test('a program that leaves an act that goes on is told so as its data', async () => {
        // Given - the same act, asked as data
        const { err, exit, out } = await left(goes('machines.delete'), [
            'machines',
            'delete',
            'web',
            '--yes',
            '--json',
        ]);

        // Then - it reads the code, the sentence and where to see it
        expect([err, exit]).toStrictEqual(['', 130]);
        expect(JSON.parse(out)).toMatchObject({
            error: {
                code: 'goes-on-journal',
                repair: 'once it has ended, `spwn-next journal` says how',
                type: 'interrupted',
            },
        });
    });
});
