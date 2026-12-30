import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { library } from '../../../__tests__/overview/library.ts';
import { compose, judging } from '../../../composition.ts';
import type { Checked } from '../../../composition.ts';

const command = ['/usr/libexec/ApplicationFirewall/socketfilterfw', '--getglobalstate'];
const fix = 'Turn on the firewall in System Settings, Network, Firewall.';

async function firewall(): Promise<void> {
    // Given - a Machinefile requires the firewall on and only a user read is available
    const context = background();
    const checked: Checked = {
        ...library(),
        declared: async (_context, _machine, key) =>
            await Promise.resolve([
                'dev.yaml',
                key === 'settings' ? '{"firewall":"on","other":42}' : '',
                true,
            ] as const),
    };
    const part = compose(undefined, [], undefined, { checked });
    const dev = newMachine('dev', part).answer('Firewall is enabled. (State = 1)', 0, ...command);
    const read = judging(checked);
    const head = { item: 'firewall', kind: 'check', want: 'on' };

    // When - read the check with the firewall enabled, disabled and inaccessible
    const enabled = await read(context, dev);
    dev.answer('Firewall is enabled. (State = 2)', 0, ...command);
    const blocking = await read(context, dev, 'firewall');
    dev.answer('Firewall is disabled. (State = 0)', 0, ...command);
    const drift = await read(context, dev);
    const found = await part.checks?.[0]?.read(context, dev);
    dev.answer('You need administrator access to run this tool', 1, ...command);
    const denied = await read(context, dev);
    const missing = await part.checks?.[0]?.read(context, dev);
    dev.answer('Permission denied', 0, ...command);
    const refused = await read(context, dev);
    const other = await read(context, dev, 'sip');

    const on = [{ ...head, have: 'on', state: 'as expected' }];
    const unread = [{ ...head, state: 'unknown', why: `\`${command.join(' ')}\` did not say it` }];

    // Then - both enabled modes agree, drift offers a repair and refused reads stay unknown
    expect([enabled.rows, blocking.rows]).toStrictEqual([on, on]);
    expect([drift.rows, found]).toStrictEqual([
        [{ ...head, fix, have: 'off', state: 'needs a look' }],
        [{ repair: fix, says: 'firewall is off, and its Machinefile expects on' }],
    ]);
    expect([denied.rows, refused.rows, missing, other.rows]).toStrictEqual([
        unread,
        unread,
        [],
        [],
    ]);
    expect(dev.ran).toStrictEqual(Array.from({ length: 7 }, () => command.join(' ')));
}

describe('firewall', () => {
    afterEach(settled);

    test(
        'a setting alone reports on, drift and denied access through the user read alone',
        firewall,
    );
});
