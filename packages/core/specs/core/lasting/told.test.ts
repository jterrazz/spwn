import { accounts } from '@spwn/extensions/accounts';
import { automations } from '@spwn/extensions/automations';
import { awake } from '@spwn/extensions/awake';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { watch as watching } from '../../../engine/facts/contract/facts.ts';
import { strict } from '../../../extension/strict.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { library } from '../../../machine/overview/specs/overview/__setup__/library.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';
import type { Guests } from '../__setup__/tart.ts';

const thisMac = 'This Mac';
const job = 'com.example.backup';
const phone =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICPvVbJFsgd9/YoR5xekLF66Etmz+QbEg9bW03ycfl2m phone';

// value: a Mac on its charger with no port open, whose job manager holds a job until the job leaves; and a guest signed
// in to GitHub until it signs out, which says that its system is protected. No other program has a word to say.
function lived(): { readonly guests: Guests; readonly leaves: () => void } {
    const said: Record<string, string> = {
        'csrutil status': 'System Integrity Protection status: enabled.',
        'date -u +%Y-%m-%dT%H:%M:%SZ': '2026-11-30T00:00:00Z\n',
        'launchctl list': `PID\tStatus\tLabel\n-\t78\t${job}\n`,
        'pmset -g batt': "Now drawing from 'AC Power'\n",
    };
    let signed = true;
    return {
        guests: {
            answers: (_name, command) => {
                const line = command.join(' ');
                const asked = Object.keys(said).find((one) => line.endsWith(one)) ?? '';
                signed &&= !line.endsWith('gh auth logout');
                const refused = line.includes('gh api user') && !signed;
                return { errors: '', exit: refused ? 1 : 0, output: said[asked] ?? '' };
            },
            says: (line) => (line.includes('tart') ? undefined : (said[line] ?? '')),
        },
        leaves: () => {
            said['launchctl list'] = 'PID\tStatus\tLabel\n';
        },
    };
}

// value: the reads a window follows at once, of dev and of this Mac.
const wanted = [
    { call: 'accounts.list', input: { machine: 'dev' } },
    { call: 'automations.list', input: { machine: thisMac } },
    { call: 'awake.show', input: { machine: thisMac } },
    { call: 'checks.list' },
    { call: 'devices.list' },
    { call: 'extensions.list' },
    { call: 'permissions.list' },
    { call: 'ports.list', input: { machine: thisMac } },
    { call: 'rules.list' },
    { call: 'servers.list', input: { machine: 'dev' } },
    { call: 'upkeep.show' },
].map((one) => JSON.stringify(one));

type Message = { readonly facts: readonly { readonly key: string }[] };

// value: a watch of them all, and the reads each act of a command line has it told.
async function watched(on: Fleet) {
    const messages: Message[] = [];
    const watch = on.calls.find((one) => one.meta().name === 'facts.watch');
    const [context, cancel] = withCancel(background());
    const ended = watch?.invoke(context, JSON.stringify({ want: wanted }), (document) => {
        messages.push(strict(JSON.stringify(document), watching.answers));
    });
    const names = (): readonly string[] =>
        messages
            .splice(0)
            .flatMap(({ facts }) => facts.map(({ key }) => key.split(' ')[0] ?? ''))
            .toSorted();
    const first = async (): Promise<readonly string[]> => {
        const told: string[] = [];
        while (new Set(told).size < wanted.length) {
            await Bun.sleep(20);
            told.push(...names());
        }
        await Bun.sleep(300);
        names();
        return told.toSorted();
    };
    const after = async (...words: readonly string[]): Promise<readonly unknown[]> => {
        const [exit, , refused] = await on.run(...words);
        await Bun.sleep(400);
        return [words.slice(0, 2).join(' '), exit, refused, ...new Set(names())];
    };
    const left = async (): Promise<void> => {
        cancel();
        await ended?.catch(() => undefined);
    };
    return { after, first, left };
}

afterEach(settled);

describe('told', () => {
    afterEach(released);

    // invariant: whoever watches hears what an act changed, whoever asked the act, and nothing of what it left as it was.
    // The clock of the proof stands still, so no answer is read again for its age.
    test('an act of the command line reaches an open watch with the reads it changed, and no other', async () => {
        // Given - every read a window follows, watched and told once
        const { guests, leaves } = lived();
        const extensions = [accounts(), automations(), awake(), ports(), servers()];
        const on = await fleet(devAndLab, {
            besides: () => library(),
            extensions,
            guests,
            mac: true,
        });
        lay(join(on.project, 'dev.yaml'), "checks:\n    sip: 'on'\n");
        await on.run('machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        const watch = await watched(on);
        await watch.first();

        // When - each is changed from the command line, one after the other, and a job that left by itself is removed
        leaves();
        const told = [
            await watch.after('accounts', 'sign-out', 'gh', '--on', 'dev', '--yes'),
            await watch.after('automations', 'remove', job, '--on', thisMac, '--confirm', job),
            await watch.after('awake', 'keep', '1h', '--on', thisMac),
            await watch.after('checks', 'run', '--on', 'dev'),
            await watch.after('devices', 'pair', 'phone', '--key', phone, '--yes'),
            await watch.after('devices', 'forget', 'phone', '--confirm', 'phone'),
            await watch.after('ports', 'declare', '3000', '--via', 'lan', '--on', thisMac),
            await watch.after('rules', 'enable', 'difference'),
            await watch.after('servers', 'enable', '--on', 'dev', '--confirm', 'dev'),
            await watch.after('upkeep', 'set', '--at', '04:00'),
        ];
        await watch.left();

        // Then - each told its own read, a refused act too; the hour of the upkeep is a word of the rules too
        expect(told).toStrictEqual([
            ['accounts sign-out', 0, '', 'accounts.list'],
            [
                'automations remove',
                2,
                `automations.not-yours: ${thisMac}: ${job}`,
                'automations.list',
            ],
            ['awake keep', 0, '', 'awake.show'],
            ['checks run', 0, '', 'checks.list'],
            ['devices pair', 0, '', 'devices.list'],
            ['devices forget', 0, '', 'devices.list'],
            ['ports declare', 0, '', 'ports.list'],
            ['rules enable', 0, '', 'rules.list'],
            ['servers enable', 0, '', 'servers.list'],
            ['upkeep set', 0, '', 'rules.list', 'upkeep.show'],
        ]);
    }, 30_000);
});
