import type { Machine } from '@spwn/core/engine/extensiontest';
import { background } from '@spwn/core/engine/extensiontest';

import { audience } from '../../../contract/ports.ts';
import { declared } from '../../../internal/application/declaration.ts';
import { ports as drawn } from '../../../internal/infrastructure/page/ports.ts';
import { guestOf, servedBy, signedInMac } from '../__setup__/mac.ts';
import { signedIn, tailnet, unbounded } from '../__setup__/machines.ts';

// value: a share of a port as a face asks it on the wire, with what it was given back.
async function asked(
    here: Machine,
    to: string,
    word: Readonly<Record<string, unknown>> = {},
): Promise<string> {
    return await here.served({
        call: 'ports.share',
        input: { machine: here.name(), port: '9000', to },
        ...word,
    });
}

// value: the code a line answered, none when it did what it was asked, and the mark it carried.
function said(line: string): readonly [code: string, seen: string] {
    const code = /"code":"(?<code>[^"]*)"/u.exec(line)?.groups?.code ?? '';
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen ?? '';
    return [code, seen];
}

const typed = audience.public;

describe('shown', () => {
    test('a port shared with the private network since the question asks again, and opens on the second word', async () => {
        // Given - the question of a public share, then the port shared with the private network
        const { machine } = signedIn();
        const [first, seen] = said(await asked(machine, audience.public));
        await asked(machine, audience.private);

        // When - the word is typed for what was shown, then for what is there now
        const line = await asked(machine, audience.public, { seen, typed });
        const [code, now] = said(line);
        const between = await tailnet(machine);
        const [again] = said(await asked(machine, audience.public, { seen: now, typed }));

        const after = await tailnet(machine);

        // Then - the first opens nothing and says who reaches it now, the second opens
        expect([first, code]).toStrictEqual(['confirmation.word-needed', 'confirmation.changed']);
        expect(line).toContain('it is shared as private now');
        expect(between.some((one) => one.includes('funnel'))).toBe(false);
        expect([again, after]).toStrictEqual(['', ['443 http://127.0.0.1:9000 funnel']]);
    });

    test('a port nothing changed for opens on the word typed once', async () => {
        // Given - the question of a public share, then another port shared
        const { machine } = signedIn();
        const [, seen] = said(await asked(machine, audience.public));
        await machine.command('ports', 'share', '--on', 'box', '4000', '--to', 'private');

        // When - the word is typed for what was shown
        const [code] = said(await asked(machine, audience.public, { seen, typed }));
        const served = await tailnet(machine);

        // Then - it is open to the internet
        expect(code).toBe('');
        expect(served.some((one) => one.includes('funnel'))).toBe(true);
    });

    test('a guest its Mac would serve since the question asks again, naming the Mac, and nothing opens', async () => {
        // Given - the question of a guest signed in to its own Tailscale, which then signs out
        const mac = signedInMac();
        const extension = declared({ bound: unbounded, drawn });
        await extension.opens?.(background(), mac.handle);
        const own = { exit: 0, output: '100.64.0.9  dev  admin@  linux  -\n' };
        const guest = guestOf('dev', own, extension);
        const [, seen] = said(await asked(guest, audience.public));
        Object.assign(own, { exit: 1, output: 'Logged out.\n' });

        // When - the word is typed for what was shown
        const line = await asked(guest, audience.public, { seen, typed });

        // Then - it is asked again, through the Mac named once, and the Mac serves nothing
        expect(said(line)[0]).toBe('confirmation.changed');
        expect(line.split('through This Mac')).toHaveLength(2);
        expect(servedBy(mac)).toStrictEqual([]);
    });

    test('a port whose shares could not be read says so, and once they can be, the word typed for that asks again', async () => {
        // Given - a port shared with the private network, on a machine whose memory of its ports does not answer
        const { machine } = signedIn();
        await asked(machine, audience.private);
        const { history } = machine;
        Object.assign(machine, {
            history: async () => await Promise.reject(new Error('no answer')),
        });

        // When - a public share is asked, then its word typed before and after the memory answers
        const line = await asked(machine, audience.public);
        const [code, seen] = said(line);
        const [blind] = said(await asked(machine, audience.public, { seen, typed }));
        Object.assign(machine, { history });
        const again = await asked(machine, audience.public, { seen, typed });
        const served = await tailnet(machine);

        // Then - the question says what it could not read, and neither word opens the port
        expect([code, blind]).toStrictEqual(['confirmation.word-needed', 'ports.unreadable']);
        expect(line).toContain('Spwn could not read who reaches this port now');
        expect([said(again)[0], again.includes('it is shared as private now')]).toStrictEqual([
            'confirmation.changed',
            true,
        ]);
        expect(served.some((one) => one.includes('funnel'))).toBe(false);
    });
});
