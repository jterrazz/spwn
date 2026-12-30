import { settled } from '@spwn/test/double';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { lifter, raise } from '../../../engine/engine/__tests__/engine/root/lifter.ts';
import type { Given } from '../../../engine/engine/composition.ts';
import { runAsRoot } from '../../../extension/extension.ts';
import { thisMac } from '../../../extension/machine.ts';
import { bind } from '../../../kernel/call/call.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { Program } from '../../../kernel/command/command.ts';
import { given, named } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { tried } from '../../../machine/machine/internal/infrastructure/own/linux.ts';
import { debian, library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';
import type { Far } from '../__setup__/paired.ts';

// value: what the relay does with the context it was asked in, which a proof sets before it asks: the context is the
// one the caller's door made, never one a proof built.
type Relay = {
    relayed?: (context: Context, given: Given) => Promise<unknown>;
};

// value: a far call of the program, composed beside the core as the Library's calls are: it hands the context it was
// asked in, and what the engine gave the program, to what the proof set, and answers what that said.
function relaying(relay: Relay, handed: Given): Handler {
    return bind(
        {
            answers: wire.document('Relayed', { said: wire.text() }),
            errors: [],
            example: 'relay read',
            far: true,
            inputs: {},
            mark: 'reads',
            name: 'relay.read',
            summary: 'Hand the context of the call to the proof.',
        },
        async (context) => ({ said: JSON.stringify(await relay.relayed?.(context, handed)) }),
    );
}

const refused =
    "system.root-refused: %s: root is asked only on This Mac's own engine, never by a paired device";

// value: a minute: where a step never ends, the proof's clock moves past every wait longer than it at once, the bound of
// 30 minutes of a root step in a guest among them.
const minute = 60 * 1000;

// value: the composed core over dev, running, lab, stopped, and the machine of the double that stands for an image of
// a registry; and every command a guest ran as root, by its machine. Where the proof says it is late, an install by apt
// as root never ends in the guest, and the clock moves past the bound of a root step at once.
async function composed(late = false): Promise<{
    readonly on: Fleet;
    readonly relay: Relay;
    readonly rooted: string[];
}> {
    const rooted: string[] = [];
    const relay: Relay = {};
    const holds = (_name: string, command: readonly string[]): boolean =>
        late && command[0] === 'sudo' && command.includes('install');
    const on = await fleet(
        [
            { name: 'dev', running: true },
            { name: 'lab', running: false },
            { name: 'ubuntu', recorded: false, running: false, whole: true },
        ],
        {
            besides: (project, handed) => ({
                ...library(project, handed),
                calls: [relaying(relay, handed)],
            }),
            guests: { ...debian(rooted), holds },
            ...(late ? { passes: minute } : {}),
        },
    );
    writeFileSync(join(on.project, 'Machinefile'), 'plugins: [tool]\n');
    return { on, relay, rooted };
}

const encoder = new TextEncoder();

// value: the manifest of a plugin of the proofs installed on any system by the script written, as the user.
function scripted(run: string): string {
    return `kind: plugin\nsummary: 'A script.'\napp:\n    install:\n        script:\n            - run: '${run}'\n              installed-if: { path: ~/.it }\n`;
}

// value: the words of `link.local`, a call answered at This Mac alone.
const local = 'is answered at this Mac alone, and never to a device that asks over a link';

// value: a paired Mac whose link is answered under the owner's word, as no shipped engine answers one: the one way
// past the confirmation, so what stands behind it is reached.
async function worded(on: Fleet, name = ''): Promise<Far> {
    return await pairedMac(on, (context: Context) =>
        name === '' ? given(context) : named(given(context), name),
    );
}

// value: the steps a boot runs as root in a Linux guest to let this Mac's key in for its user `admin`, the key left out, then to look whether the public password still opens it.
const keyed = [
    '/bin/mkdir -p /home/admin/.ssh',
    String.raw`/bin/sh -c [ "$(/bin/cat /home/admin/.ssh/authorized_keys 2>/dev/null)" = "$1" ] || { umask 077 && printf '%s\n' "$1" > /home/admin/.ssh/authorized_keys; } sh`,
    '/bin/chown -R admin:admin /home/admin/.ssh',
    '/bin/chmod 700 /home/admin/.ssh',
    [tried.command.program, ...(tried.command.args ?? [])].join(' '),
];

// value: each command run as root, the key a boot puts in left out of its line.
function lines(rooted: readonly string[]): readonly string[] {
    return rooted.map((line) => line.replace(/ (?:ecdsa|ssh)-[a-z0-9-]+ [A-Za-z0-9+/=]+$/u, ''));
}

afterEach(settled);

// value: what a Mac guest where no script ran yet answers: its kernel's name, no path a script creates, and every other
// run done.
function macAnswer(line: string): {
    readonly errors: string;
    readonly exit: number;
    readonly output: string;
} {
    return {
        errors: '',
        exit: line.startsWith('/bin/sh -c test -e ') ? 1 : 0,
        output: line === 'uname -s' ? 'Darwin\n' : '',
    };
}

describe('root', () => {
    afterEach(released);

    test("the port the core hands the plugins refuses a paired Mac whoever hands it the call: a far call of the program that passes its own context to `plugins install` is answered system.root-refused, and the owner's install runs as root", async () => {
        // Given - the composed core, and a far call of the program that asks `plugins install` in the context its door made
        const { on, relay, rooted } = await composed();
        const words = new Program({ calls: on.calls, name: 'spwn' });
        const install = ['plugins', 'install', 'tool', '--on', 'dev', '--confirm', 'tool'];
        relay.relayed = async (context) => await words.told(context, install);
        const far = await pairedMac(on);

        // When - a paired Mac asks it, then the owner installs the plugin at This Mac
        const relayed = await far('relay.read', {});
        const between = [...rooted];
        const [exit, , told] = await on.run(...install);

        // Then - the far install refused by root's port with nothing run as root; the owner's refreshed apt's lists, then ran apt as root
        expect(relayed).toContain(refused.replace('%s', 'dev'));
        expect([between, exit, told, rooted]).toStrictEqual([
            [],
            0,
            '',
            [
                'dev: apt-get update -qq',
                'dev: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
            ],
        ]);
    });

    test('the port of root the core hands every part refuses a paired Mac: a far call of a part granted run-as-root that asks its declared admin plan on dev answers system.root-refused, and nothing runs in the guest', async () => {
        // Given - the composed core holding the lifter, granted run-as-root, its plan `raise` declared, its call far
        const rooted: string[] = [];
        const on = await fleet([{ name: 'dev', running: true }], {
            extensions: [lifter([runAsRoot], [raise('raise', 'pmset')], { far: true })],
            guests: debian(rooted),
        });
        const far = await pairedMac(on);
        const before = on.asked.length;

        // When - a paired Mac asks the lifter to run its plan on dev
        const lifted = await far('lifter.lift', { machine: 'dev', plan: 'raise' });

        // Then - refused by root's port, nothing run as root, no command reached the guest
        expect(lifted).toContain(refused.replace('%s', 'dev'));
        expect([rooted, on.asked.slice(before).filter((args) => args[0] === 'exec')]).toStrictEqual(
            [[], []],
        );
    });

    test("a plugin of the Library whose step as the user names sudo is refused plugins.escalates before anything runs, and a script on a Mac runs confined: the core hands the plugins the system's guard and its sandbox", async () => {
        // Given - a guest recorded as running macOS, and a Library holding a script naming sudo and a plain script
        const ran: string[] = [];
        const held: ReadonlyMap<string, string> = new Map([
            ['sudoer', scripted('sudo make install')],
            ['plain', scripted('make install')],
        ]);
        const on = await fleet([{ image: 'macos', name: 'mac', running: true }], {
            besides: () => ({
                plugin: async (_context, name) =>
                    await Promise.resolve([
                        encoder.encode(held.get(name) ?? ''),
                        held.has(name),
                    ] as const),
                plugins: async () => await Promise.resolve([...held.keys()]),
            }),
            guests: {
                answers: (_name, command, input) => {
                    const line = command.join(' ');
                    ran.push(`${line} ${input}`);
                    return macAnswer(line);
                },
                boots: true,
            },
        });

        // When - each is installed on it, its name typed
        const escalating = await on.run(
            'plugins',
            'install',
            'sudoer',
            '--on',
            'mac',
            '--confirm',
            'sudoer',
        );
        const between = ran.filter((line) => line.includes('make install'));
        const plain = await on.run(
            'plugins',
            'install',
            'plain',
            '--on',
            'mac',
            '--confirm',
            'plain',
        );

        // Then - the first refused with nothing run; the second run under macOS's sandbox
        expect([escalating, between]).toStrictEqual([
            [2, '', 'plugins.escalates: sudoer: run the install script of sudoer'],
            [],
        ]);
        expect([
            plain[0],
            ran
                .filter((line) => line.includes('make install'))
                .map((line) => line.startsWith('/usr/bin/sandbox-exec -p ')),
        ]).toStrictEqual([0, [true]]);
    });

    test("checkpoint finding 6: a far call of the program that asks the needs of This Mac reaches through the engine's peers only what the door would serve: its permissions are read as link.local for a paired Mac, and read for This Mac", async () => {
        // Given - the composed core, and a far call of the program that asks the engine the needs of This Mac
        const { on, relay } = await composed();
        relay.relayed = async (context, handed) => await handed.needs(context, thisMac);
        const far = await pairedMac(on);

        // When - a paired Mac asks it over the link, then This Mac asks it
        const paired = await far('relay.read', {});
        const [, here] = await on.run('relay', 'read');

        // Then - the paired Mac's read of the permissions refused at the peers as at the door; This Mac's was not
        expect([paired.includes(local), here.includes(local), here.startsWith('{')]).toStrictEqual([
            true,
            false,
            true,
        ]);
    });

    test('a far apply of a Machinefile whose plan holds an admin step answers system.root-refused even under a word: the port the core hands the Machinefile and the plugins refuses a paired Mac, and the same apply at This Mac runs the step as root', async () => {
        // Given - dev following a Machinefile that installs `tool` as root, and its plan read by a paired Mac
        const { on, rooted } = await composed();
        await on.run('machinefile', 'follow', '--on', 'dev', 'Machinefile');
        const far = await worded(on);
        const plan = await far('machinefile.plan', { machine: 'dev' });
        const digest = /"digest":"(?<digest>[^"]+)"/u.exec(plan)?.groups?.digest ?? '';

        // When - the paired Mac applies the plan it read, then the owner applies it at This Mac
        const applied = await far('machinefile.apply', { machine: 'dev', seen: digest });
        const between = [...rooted];
        const [exit, , told] = await on.run(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digest,
            '--yes',
        );

        // Then - the far apply refused by root's port with nothing run as root; the owner's ran the step, on no host root
        expect(plan).toContain('"run":"apt-get update -qq","root":true');
        expect(plan).toContain(
            '"run":"/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0","root":true',
        );
        expect(applied).toContain(refused.replace('%s', 'dev'));
        expect([between, exit, told, rooted, on.spied.kernel.includes('spawn')]).toStrictEqual([
            [],
            0,
            '',
            [
                'dev: apt-get update -qq',
                'dev: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
            ],
            false,
        ]);
    });

    test('a far image build whose Machinefile bakes a plugin with an admin step answers system.root-refused: the port the core hands its bake refuses a paired Mac, the build guest is dropped, and the same build at This Mac bakes as root', async () => {
        // Given - the composed core whose Library holds `kit`, an image that bakes `tool`
        const { on, rooted } = await composed();
        const far = await pairedMac(on);

        // When - a paired Mac builds it, then the owner does
        const built = await far('images.build', { machinefile: 'kit' });
        const between = [...rooted];
        const guests = await on.run('machines', 'list');
        const [exit, , told] = await on.run('images', 'build', 'kit');

        // Then - the far build refused at its image phase with nothing run as root and no guest left; the owner's baked
        expect(built).toContain(`the image phase of kit: machinefile.root-refused: build-kit: `);
        expect(built).toContain(refused.replace('%s', 'build-kit'));
        expect([between, guests[1].includes('build-kit'), exit, told]).toStrictEqual([
            [],
            false,
            0,
            '',
        ]);
        expect(rooted).toContain(
            'build-kit: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
        );
    });

    test("a far start and a far delete run as root only the fleet's fixed guest step lists, through the raw port the core hands the fleet alone: this Mac's key at the boot, the poweroff at the stop, nothing at the delete", async () => {
        // Given - the composed core over lab, stopped, and a paired Mac whose link is answered under lab's name
        const { on, rooted } = await composed();
        const far = await worded(on, 'lab');

        // When - the paired Mac starts lab and deletes it running; This Mac stops it; the paired Mac deletes it
        const started = await far('machines.start', { name: 'lab' });
        const atStart = [...rooted];
        const running = await far('machines.delete', { name: 'lab' });
        const [, stopped] = await on.run('machines', 'stop', 'lab', '--yes');
        const deleted = await far('machines.delete', { name: 'lab' });
        const [, listed] = await on.run('machines', 'list');

        // Then - started with the key's steps and the look at its password, a running machine not deleted, the poweroff at the stop, then deleted with no step
        expect([started, running.includes('machine.running'), stopped]).toStrictEqual([
            '{"id":"lab","name":"lab","state":"running"}',
            true,
            '{"id":"lab","name":"lab","state":"stopped"}',
        ]);
        expect([lines(atStart), rooted.slice(atStart.length)]).toStrictEqual([
            keyed.map((step) => `lab: ${step}`),
            ['lab: systemctl --no-block poweroff'],
        ]);
        expect([deleted.startsWith('{'), listed.includes('"lab"')]).toStrictEqual([true, false]);
        expect(atStart[1]).toContain(await on.key.public(background()));
    });

    test('an admin step of a Machinefile that runs past 30 minutes in a guest stops the apply on the composed path: its run is ended, nothing runs after it, no undo, and the owner is told the step and its words', async () => {
        // Given - dev following a Machinefile that installs `tool` as root, an install that never ends, and its plan
        const { on, rooted } = await composed(true);
        await on.run('machinefile', 'follow', '--on', 'dev', 'Machinefile');
        const [, plan] = await on.run('machinefile', 'plan', '--on', 'dev');
        const digest = /"digest":"(?<digest>[^"]+)"/u.exec(plan)?.groups?.digest ?? '';

        // When - the owner applies it, and the clock passes the bound of the step
        const told = await on.run('machinefile', 'apply', '--on', 'dev', '--seen', digest, '--yes');

        // Then - refused as unsupervised over too-long in the real words, the refresh alone run as root, nothing run after it
        const at = on.asked.findIndex((args) => args.includes('sudo') && args.includes('install'));
        const ended = on.asked[at]?.slice(-8).join(' ');
        const after = on.asked.slice(at + 1).filter((args) => args[0] === 'exec');
        expect([ended, told, rooted, after]).toStrictEqual([
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
            [
                1,
                '',
                'machinefile.root-unsupervised: dev: plugins.root-unsupervised: dev: system.too-long: dev: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0, past 30 minutes',
            ],
            ['dev: apt-get update -qq'],
            [],
        ]);
    });

    test('an admin step of a plugin that runs past 30 minutes in a guest stops the install on the composed path: its run is ended, nothing runs after it, no undo, and the owner is told the step and its words', async () => {
        // Given - an install of `tool` by apt that never ends in dev
        const { on, rooted } = await composed(true);

        // When - the owner installs it, and the clock passes the bound of the step
        const told = await on.run('plugins', 'install', 'tool', '--on', 'dev', '--confirm', 'tool');

        // Then - refused as unsupervised over too-long in the real words, the refresh alone run as root, nothing run after it
        const at = on.asked.findIndex((args) => args.includes('sudo') && args.includes('install'));
        const ended = on.asked[at]?.slice(-8).join(' ');
        const after = on.asked.slice(at + 1).filter((args) => args[0] === 'exec');
        expect([ended, told, rooted, after]).toStrictEqual([
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
            [
                1,
                '',
                'plugins.root-unsupervised: dev: system.too-long: dev: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0, past 30 minutes',
            ],
            ['dev: apt-get update -qq'],
            [],
        ]);
    });
});
