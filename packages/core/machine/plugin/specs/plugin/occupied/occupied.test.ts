import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf } from '../../../__tests__/plugin/bench.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';

const says = (name: string, path: string): string =>
    `${name}: ${path} is already there, and Spwn has no record of installing it, so Spwn leaves it and installs nothing in its place. To have the copy Spwn installs, move ${path} away or remove it the way it was installed, then install ${name} again`;

// value: what makes each command be there, put by the person, and the file the answer names.
const theirs = [
    ['@spwn/qmd', 'copy:/home/me/.local/bin/qmd'],
    ['@spwn/uv', 'path:~/.local/bin/uv'],
    ['@spwn/rtk', 'path:~/.local/bin/rtk'],
    ['@spwn/starship', 'path:~/.local/bin/starship'],
    ['@spwn/mise', 'path:~/.local/bin/mise'],
    ['@spwn/claude-code', 'path:~/.local/bin/claude'],
    ['@spwn/bun', 'path:~/.bun/bin/bun'],
] as const;

describe('occupied', () => {
    afterEach(settled);

    // invariant: a file a person put where a plugin gives its command is theirs: the install changes nothing, says so and
    // never ends as though it had installed.
    test.each(theirs)(
        '%s, whose command is there already, is refused with the file named',
        async (name, held) => {
            // Given - a Linux with the person's own copy, of which Spwn has no record
            const dev = inWorld('linux');
            dev.held.add(held);
            const before = [...dev.held];

            // When - the plugin is installed on the owner's word
            const [exit, , refusal] = await dev.command(...installing(name));

            // Then - it is refused, the file named with what to do, and nothing moved
            const [, path = ''] = /: (?<path>\S+) is already there/u.exec(refusal) ?? [];
            expect(exit).not.toBe(0);
            expect(path).toContain('/bin/');
            expect(refusal).toContain(`plugins.already-there: ${says(name, path)}`);
            expect([...dev.held]).toStrictEqual(before);
            const record = await recordOf(dev.shelf, background(), name);
            expect(record).toBeUndefined();
        },
    );

    test('a plan asks the machine once where the command of a plugin is', async () => {
        // Given - a Linux with a uv of the person
        const dev = inWorld('linux');
        dev.held.add('path:~/.local/bin/uv');

        // When - uv is planned
        const [, plan] = await planOf(dev, '@spwn/uv');

        // Then - the one probe protects the owner's file and the plan explains how to continue
        expect(plan).toContain(says('@spwn/uv', '~/.local/bin/uv'));
        const asked = dev.ran.filter((line) => line.includes('.local/bin/uv'));
        expect(asked).toHaveLength(1);
    });

    test('its plan says it, and the copy moved away lets the install through', async () => {
        // Given - a Linux with a uv of the person
        const dev = inWorld('linux');
        dev.held.add('path:~/.local/bin/uv');

        // When - uv is planned, then installed once the file is away
        const [, plan] = await planOf(dev, '@spwn/uv');
        dev.held.delete('path:~/.local/bin/uv');
        const [exit] = await dev.command(...installing('@spwn/uv'));

        // Then - the plan named the file, and the install went through with its receipt
        expect(plan).toContain(says('@spwn/uv', '~/.local/bin/uv'));
        expect(exit).toBe(0);
        const record = await recordOf(dev.shelf, background(), '@spwn/uv');
        expect(record?.way).toBe('script');
    });

    test('a copy put there after the plan is seen by the install, which reads again', async () => {
        // Given - a uv planned while nothing gives it
        const dev = inWorld('linux');
        const [, plan] = await planOf(dev, '@spwn/uv');

        // When - the person puts their own, then installs
        dev.held.add('path:~/.local/bin/uv');
        const [exit, , refusal] = await dev.command(...installing('@spwn/uv'));

        // Then - the plan said nothing of it, and the install refuses what is there now
        expect(plan).not.toContain('is already there');
        expect(exit).not.toBe(0);
        expect(refusal).toContain(says('@spwn/uv', '~/.local/bin/uv'));
    });

    test('a plugin that only requires it is met by the copy of the person', async () => {
        // Given - a Linux with a uv of the person, and a plugin that needs uv
        const needs =
            "kind: plugin\nsummary: 'Needs uv.'\nrequires: ['@spwn/uv']\napp:\n    install:\n        apt: [tool]\n";
        const dev = inWorld('linux', { beside: new Map([['@fleet/needs', needs]]), store: true });
        dev.held.add('path:~/.local/bin/uv');

        // When - it is installed
        const [exit, , refusal] = await dev.command(...installing('@fleet/needs'));

        // Then - it is, and uv is nobody's to take back
        expect([exit, refusal]).toStrictEqual([0, '']);
        const record = await recordOf(dev.shelf, background(), '@spwn/uv');
        expect(record).toBeUndefined();
    });
});
