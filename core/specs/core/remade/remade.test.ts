import { ports } from '@spwn/extensions/ports';
import { settled } from '@spwn/test/double';

import { given, named } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { personAsked, shownAs } from '../../../kernel/confirmation/known.ts';
import { from } from '../../../kernel/failure/mode.ts';
import { homeAnswers } from '../../../machine/plugin/specs/plugin/__setup__/home.adapter.ts';
import { debian, library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = background();
const tool = { machine: 'dev', plugin: 'tool' };

// value: dev, running, beside the image it is made from: the version of the package apt has, the clock its
// creation is read on, what ran as root in it, and each call asked in a context.
async function dev() {
    const world = { now: new Date('2026-11-30T00:00:00Z'), version: '1.0' };
    const rooted: string[] = [];
    const guest = debian(rooted);
    const on = await fleet(
        [
            { name: 'dev', running: true, whole: true },
            { name: 'base', recorded: false, running: false, whole: true },
        ],
        {
            besides: library,
            extensions: [ports()],
            guests: {
                ...guest,
                answers: (name, command, input) => {
                    const ran = guest.answers?.(name, command, input);
                    if (command[1] === '-ec' && command.at(-1) === 'tool') {
                        const output = `${world.version}\n31:1700000000.123456789\n`;
                        return { errors: '', exit: 0, output };
                    }
                    if (command[0] === 'sudo' && command.includes('install')) {
                        return { errors: '', exit: 0, output: 'Unpacking tool (1.0) ...\n' };
                    }
                    if (command.join(' ').endsWith('apt-get -s remove tool')) {
                        return { errors: '', exit: 0, output: 'Remv tool [1.0]\n' };
                    }
                    const home = homeAnswers(new Map(), new Set(), command);
                    const said = home ? { errors: '', ...home } : ran;
                    return said && { ...said, output: said.output.replace('1.0', world.version) };
                },
                registry: 'base',
                resizes: true,
            },
            world: { clock: { now: () => world.now } },
        },
    );
    const told = async (name: string, input: object, asked: Context) => {
        const call = on.calls.find((one) => one.meta().name === name);
        try {
            await call?.invoke(asked, JSON.stringify(input));
            return { code: 'ran', seen: '', subject: '' };
        } catch (error) {
            const { mode, seen, subject } = from(error);
            return { code: mode.code, seen, subject };
        }
    };
    const remade = async (): Promise<readonly number[]> => {
        world.now = new Date('2026-12-01T00:00:00Z');
        const [stopped] = await on.run('machines', 'stop', 'dev', '--yes');
        const [gone] = await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        const [made] = await on.run('machines', 'create', 'dev', '--image', 'base');
        const [started] = await on.run('machines', 'start', 'dev');
        return [stopped, gone, made, started];
    };
    return { on, remade, rooted, told, world };
}

// value: the word a person types at the question that carried that mark.
function typed(seen: string, word: string): Context {
    const shown = shownAs(context, seen);
    return given(named(shown, word));
}

// value: the commands that share a port of a guest.
const sharing = (asked: readonly (readonly string[])[]): readonly (readonly string[])[] =>
    asked.filter((one) => one.includes('funnel') || one.includes('serve'));

afterEach(settled);

// invariant: the word a person typed at a terminal is for the machine and the plan they read, in the composed engine.
describe('remade', () => {
    afterEach(released);

    test.each([
        ['plugins.install', tool, 'tool'],
        ['ports.share', { machine: 'dev', port: '3000', to: 'public' }, 'public'],
    ] as const)(
        'the word typed to %s on dev does nothing on a dev deleted and made again since',
        async (name, input, word) => {
            // Given - a person asked at a terminal, then dev deleted and made again
            const { on, remade, rooted, told } = await dev();
            const asked = await told(name, input, personAsked(context));
            const exits = await remade();
            const before = [on.asked.length, rooted.length];

            // When - the word they typed comes back
            const refused = await told(name, input, typed(asked.seen, word));

            // Then - it is asked again, saying why, and the new machine was handed nothing
            expect([asked.seen === '', exits]).toStrictEqual([false, [0, 0, 0, 0]]);
            expect(refused.code).toBe('confirmation.changed');
            expect(refused.subject).toStartWith(
                'dev is another machine now, made under that name since; ',
            );
            expect(refused.seen).not.toBe(asked.seen);
            expect([sharing(on.asked.slice(before[0])), rooted.slice(before[1])]).toStrictEqual([
                [],
                [],
            ]);
        },
    );

    test.each([
        ['plugins.install', 'install tool (2.0) with apt'],
        ['plugins.update', 'the installed copy changed'],
        ['plugins.remove', 'the installed copy changed'],
    ])('the word typed to %s stands for the plan it was typed to', async (name, now) => {
        // Given - a person asked at a terminal, then the package of the plugin is of another version
        const { on, rooted, told, world } = await dev();
        const [ready] =
            name === 'plugins.install'
                ? [0]
                : await on.run('plugins', 'install', 'tool', '--on', 'dev', '--confirm', 'tool');
        const asked = await told(name, tool, personAsked(context));
        const again = await told(name, tool, personAsked(context));
        world.version = '2.0';
        const before = [rooted.length, JSON.stringify(await on.rows())] as const;

        // When - the word they typed comes back
        const refused = await told(name, tool, typed(asked.seen, 'tool'));

        // Then - it is asked again, saying the plan as it is now, and nothing was run as root or written
        expect([ready, again]).toStrictEqual([0, asked]);
        expect(refused.code).toBe('confirmation.changed');
        expect([asked.subject.includes(now), refused.subject.includes(now)]).toStrictEqual([
            false,
            true,
        ]);
        expect([rooted.length, JSON.stringify(await on.rows())]).toStrictEqual([...before]);
    });
});
