import type { Mac } from '../../../__tests__/vault/mac.ts';
import { asked, list, must, newMac, restart } from '../../../__tests__/vault/mac.ts';

const name = 'deploy-token';
const again = `its removal is not finished: run \`spwn-next vault remove ${name} --yes\` again`;

function stop(): never {
    throw new Error('interrupted');
}

// value: a Mac whose secret is approved for both its machines, each of which holds it.
async function approved(): Promise<Mac> {
    const mac = newMac();
    await must(mac, 'vault.add', { name });
    await must(mac, 'vault.grant', { secret: name, to: 'build' });
    await must(mac, 'vault.grant', { secret: name, to: 'web' });
    return mac;
}

// value: the same Mac under its next engine, its removal cut as the keychain is asked to drop the item.
async function cut(mac: Mac): Promise<Mac> {
    const drop = mac.keychain.drop.bind(mac.keychain);
    mac.keychain.drop = stop;
    await asked(mac, 'vault.remove', { secret: name });
    mac.keychain.drop = drop;
    return restart(mac);
}

describe('unfinished', () => {
    test('a removal cut short is listed with each machine that holds a copy still, until it is finished', async () => {
        // Given - a removal cut after its copies were asked back, one still in web and build silent
        const mac = await approved();
        const value = mac.guests.holds.get(`web/${name}`) ?? new Uint8Array();
        const next = await cut(mac);
        mac.guests.holds.set(`web/${name}`, value);
        mac.guests.unproved.add('build');

        // When - the secrets are listed, and once more after the command it names
        const listing = await list(next);
        await must(next, 'vault.remove', { secret: name });
        const after = await list(next);

        // Then - it is named with both machines and the command, and nothing is left once that ran
        expect(listing.unfinished).toStrictEqual([
            {
                copies: [
                    { copy: 'not read', machine: 'build' },
                    { copy: 'ready on the machine', machine: 'web' },
                ],
                name,
                next: `${again}; still held in web, until then or until it is stopped; could not be read in build, which may still hold it`,
            },
        ]);
        expect(after).toStrictEqual({ secrets: [] });
    });

    test('a copy taken back by a removal cut short is never said to be given again', async () => {
        // Given - a removal cut after both copies went, and one machine stopped since
        const next = await cut(await approved());
        next.guests.off.add('web');

        // When - the secrets are listed
        const listing = await list(next);

        // Then - no machine holds it, and the row says so as well
        expect(listing.unfinished).toStrictEqual([{ name, next: again }]);
        expect(listing.secrets[0]?.copies).toStrictEqual([
            { copy: 'taken back', machine: 'build' },
            { copy: 'none, the machine is stopped', machine: 'web' },
        ]);
    });

    test('a removal whose entry is gone is listed by its name alone, and one under way is not', async () => {
        // Given - a removal that only its mark is left of, and what the list says while it goes on
        const mac = await approved();
        const during: unknown[] = [];
        const clear = mac.shelf.delete.bind(mac.shelf);
        mac.shelf.delete = async () => {
            during.push(await list(mac));
            stop();
        };
        await asked(mac, 'vault.remove', { secret: name });
        mac.shelf.delete = clear;

        // When - the next engine lists the secrets
        const listing = await list(restart(mac));

        // Then - nothing was said cut while it went on, and the mark is named after
        expect(during).toStrictEqual([{ secrets: [] }]);
        expect(listing).toStrictEqual({ secrets: [], unfinished: [{ name, next: again }] });
    });
});
