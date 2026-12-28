import type { Machine } from '@spwn/core/engine/extensiontest';

import { signedIn, tailnet } from '../../../__tests__/ports/machines.ts';

// value: the stop of a share as a face asks it on the wire, with what it was given back.
async function stopped(here: Machine, word: Readonly<Record<string, unknown>>): Promise<string> {
    return await here.served({
        call: 'ports.unshare',
        input: { machine: here.name(), port: '3000' },
        ...word,
    });
}

// value: the code a line answered, none when it did what it was asked, and the mark it carried.
function said(line: string): readonly [code: string, seen: string] {
    const code = /"code":"(?<code>[^"]*)"/u.exec(line)?.groups?.code ?? '';
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen ?? '';
    return [code, seen];
}

async function share(here: Machine, port: string, ...to: readonly string[]): Promise<void> {
    await here.command('ports', 'share', '--on', 'box', port, '--to', ...to);
}

describe('shown', () => {
    test('a private share made public since the plan of its stop is refused, and stays open', async () => {
        // Given - the plan of the stop of a private share, then the port opened to the internet
        const { machine } = signedIn();
        await share(machine, '3000', 'private');
        const [, seen] = said(await stopped(machine, { planned: true }));
        await share(machine, '3000', 'public', '--confirm', 'public');
        const before = await tailnet(machine);

        // When - the yes comes for the share planned, then for the one a new plan reads
        const line = await stopped(machine, { confirmed: true, seen });
        const between = await tailnet(machine);
        const [, now] = said(await stopped(machine, { planned: true }));
        const [again] = said(await stopped(machine, { confirmed: true, seen: now }));

        // Then - the first closes nothing and says who reaches it now, the second closes it
        expect(seen).toMatch(/^[0-9a-f]{16}$/u);
        expect([said(line)[0], between]).toStrictEqual(['confirmation.changed', before]);
        expect(line).toContain('shared as public now');
        expect(before).toStrictEqual(['443 http://127.0.0.1:3000 funnel']);
        expect([again, await tailnet(machine)]).toStrictEqual(['', []]);
    });

    test('the share planned is stopped by one yes, though another port was shared since', async () => {
        // Given - the plan of the stop of a private share, then another port shared
        const { machine } = signedIn();
        await share(machine, '3000', 'private');
        const [, seen] = said(await stopped(machine, { planned: true }));
        await share(machine, '4000', 'private');

        // When - the yes comes for the share planned
        const [code] = said(await stopped(machine, { confirmed: true, seen }));

        // Then - it alone is closed
        expect([code, await tailnet(machine)]).toStrictEqual(['', ['4000 http://127.0.0.1:4000']]);
    });
});
