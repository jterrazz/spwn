import { accounts } from '@spwn/extensions/accounts';
import { activity } from '@spwn/extensions/activity';
import { automations } from '@spwn/extensions/automations';
import { awake } from '@spwn/extensions/awake';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { storage } from '@spwn/extensions/storage';
import { settled } from '@spwn/test/double';

import { touches } from '../../../engine/facts/composition.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

// value: acts by what they change, each by its whole name, so that a new act of any family is in none of them.
const engine = ['engine.beat', 'engine.quit', 'engine.restart', 'engine.uninstall'];
const links = [
    'devices.forget',
    'devices.key',
    'devices.link',
    'devices.pair',
    'vault.add',
    'vault.grant',
    'vault.remove',
    'vault.revoke',
];
const asks = ['needs.clear', 'needs.fix', 'permissions.tell'];
const images = ['images.build', 'images.delete', 'images.update'];
const freed = ['storage.erase', 'storage.free', 'storage.move'];
const chosen = ['settings.refresh', 'settings.set', 'settings.unset'];
const rules = ['rules.choose', 'rules.disable', 'rules.enable', 'upkeep.set'];
const slept = ['awake.keep', 'awake.off'];
const shared = ['ports.declare', 'ports.https', 'ports.share', 'ports.undeclare', 'ports.unshare'];
const served = ['servers.disable', 'servers.enable'];
const signed = ['accounts.sign-in', 'accounts.sign-out'];
const jobs = ['automations.remove'];
const switched = ['extensions.off', 'extensions.on', 'extensions.unset'];
const plugged = [
    'plugins.allow',
    'plugins.import',
    'plugins.install',
    'plugins.move',
    'plugins.remove',
    'plugins.update',
];
// value: a machine that is made has no answer kept yet.
const made = ['setup.init'];

// value: no answer of a machine tells these: they end the engine or go on as it was, reach another device or a secret, ask
// the owner, move or free what is on the disk of this Mac, or write a preference of macOS.
const beside = [...engine, ...links, ...asks, ...images, ...freed, ...made];
const ofMachines = [
    'machinefile.apply',
    'machinefile.follow',
    'machinefile.unfollow',
    'machinefile.update',
    'machines.cleanup',
    'machines.cp',
    'machines.create',
    'machines.delete',
    'machines.edit',
    'machines.exec',
    'machines.keep',
    'machines.rebuild',
    'machines.restart',
    'machines.ssh',
    'machines.start',
    'machines.stop',
    'machines.wake',
];
const ofParts = [...slept, ...shared, ...served, ...signed, ...jobs];

// value: the acts each read says nothing of, each group with its reason above or on its line.
const excused: Readonly<Record<string, readonly string[]>> = {
    'accounts.list': [...beside, ...chosen, ...rules, ...slept, ...shared, ...served, ...jobs],
    'automations.list': [
        ...beside,
        ...chosen,
        ...rules,
        ...slept,
        ...shared,
        // value: a server is kept running by the engine, with no job of the machine.
        ...served,
        ...signed,
    ],
    'awake.show': [...beside, ...chosen, ...rules, ...shared, ...served, ...signed, ...jobs],
    // value: a check of a part has a fact of its own, which names the acts of the part.
    'checks.list': [...beside, ...rules, ...ofParts, ...plugged],
    // value: a build holds the same extensions while it runs; whether one is on is another read.
    'extensions.list': [
        ...beside,
        ...chosen,
        ...rules,
        ...ofParts,
        ...plugged,
        ...ofMachines,
        'memory.reset',
    ],
    // value: a permission is the owner's to give in System Settings, whatever a machine does.
    'permissions.list': [
        ...engine,
        ...links,
        'needs.clear',
        ...images,
        ...freed,
        ...made,
        ...chosen,
        ...rules,
        ...ofParts,
        ...plugged,
        ...ofMachines,
        'memory.reset',
    ],
    'ports.list': [...beside, ...chosen, ...rules, ...slept, ...signed, ...jobs],
    // value: a row says when its rule last ran, and a rule runs at the hour of the upkeep, by no call.
    'rules.list': [...beside, ...chosen, ...ofParts, ...plugged],
    'servers.list': [...beside, ...chosen, ...rules, ...slept, ...shared, ...signed, ...jobs],
    // value: the hour is one word of the memory, which one act writes.
    'upkeep.show': [
        ...beside,
        ...chosen,
        'rules.choose',
        'rules.disable',
        'rules.enable',
        ...ofParts,
        ...plugged,
        ...ofMachines,
        ...switched,
    ],
};

afterEach(settled);

describe('named', () => {
    afterEach(released);

    // invariant: an act nobody thought of leaves an answer false for as long as it is kept, so every act of the program is
    // named by each read, or excused here; and an excuse no act needs any more is taken out.
    test('each kept read names every act of the program that may change it, or the act is excused by its name', async () => {
        // Given - the composed core with every extension
        const extensions = [
            accounts(),
            activity(),
            automations(),
            awake(),
            ports(),
            servers(),
            storage(),
        ];
        const on = await fleet(devAndLab, { extensions });
        const metas = on.calls.map((one) => one.meta());
        const acts = metas
            .filter(({ acts: does, confirms, plans }) => does || confirms || plans)
            .map(({ name }) => name);

        // When - the acts each read does not name are set beside its excuses
        const unnamed = Object.keys(excused).map((read) => {
            const fresh = metas.find(({ name }) => name === read)?.fresh ?? { after: [], most: 0 };
            return [read, acts.filter((act) => !touches(fresh, act)).toSorted()];
        });

        // Then - they are the same, one for one
        expect(unnamed).toStrictEqual(
            Object.entries(excused).map(([read, names]) => [read, names.toSorted()]),
        );
    });

    test('what a machine uses is named by no act: it is measured again as soon as two seconds have passed', async () => {
        // Given - the composed core with what measures its machines
        const on = await fleet(devAndLab, { extensions: [activity()] });

        // When - how long each of its answers is kept is read
        const kept = on.calls
            .map((one) => one.meta())
            .filter(({ name }) => name.startsWith('activity.'))
            .map(({ fresh, name }) => [name, fresh]);

        // Then - no act is named, and none is kept longer than a person looks at it
        expect(kept).toStrictEqual([
            ['activity.show', { after: [], most: 2 }],
            ['activity.cause', { after: [], most: 10 }],
        ]);
    });
});
