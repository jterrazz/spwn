import { thisMac } from '../../../../../extension/machine.ts';
import { bind, Router } from '../../../../../kernel/call/call.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { compose as composeFindings } from '../../../../findings/composition.ts';
import type { Findings } from '../../../../findings/composition.ts';
import { needsOf } from '../../../../findings/specs/findings/__setup__/mac.ts';
import { join, newMacOf, pairOf } from '../../../../link/specs/link/__setup__/linktest.ts';
import type { Mac } from '../../../../link/specs/link/__setup__/linktest.ts';
import { list as permissionsList } from '../../../../permissions/contract/permissions.ts';
import { reporting } from '../../../internal/application/reporting.ts';

// value: one engine of the story: its link on a build of the specimen, and the needs brick it lists what each Mac it
// dialed needs with, through the engine's own wiring of the reporters.
type Engine = { readonly mac: Mac; readonly needs: Findings };

// value: how many times a check of any engine of the story was read, past which they ask each other in a loop.
type Reads = { count: number };

async function linkedEngine(name: string, reads: Reads): Promise<Engine> {
    const shelf = inProcess();
    const book = new Router();
    const joined: { mac?: Mac } = {};
    const needs = composeFindings({
        checks: [
            {
                name: 'disk',
                read: async () => {
                    reads.count += 1;
                    if (reads.count > 50) {
                        throw new Error('the needs of two engines ask each other in a loop');
                    }
                    return await Promise.resolve([
                        { repair: 'free some space', says: `${name} is full` },
                    ]);
                },
            },
        ],
        machines: async () => await Promise.resolve([thisMac]),
        peers: book,
        reporters: () => reporting(joined.mac?.link),
        shelf: () => shelf,
    });
    const mac = await newMacOf(name, '0.42.0', {
        adds: needs.calls,
        tells: (context, device) => {
            void needs.tried(context, device);
        },
    });
    joined.mac = mac;
    const given = bind(permissionsList, async () => await Promise.resolve({ permissions: [] }));
    book.list(given, ...mac.devices);
    return { mac, needs };
}

async function listOf(engine: Engine): Promise<readonly string[]> {
    const { needs } = await needsOf(engine.needs.calls, '{}');
    return needs.map((need) => `${need.from}: ${need.says}`);
}

// invariant: two engines that dial each other each list the other's own needs, read once with no loop, and a third
// Mac one of them dialed is never relayed to the other: a Mac asked over the link answers its own needs alone.
describe('relay', () => {
    test('testTwoEnginesThatDialEachOtherRelayNothing: each Mac lists the needs of the Macs it dialed, their own alone, read once', async () => {
        // Given - studio and mini paired both ways, mini and laptop paired both ways, each pair joined
        const reads: Reads = { count: 0 };
        const studio = await linkedEngine('studio', reads);
        const mini = await linkedEngine('mini', reads);
        const laptop = await linkedEngine('laptop', reads);
        await pairOf(studio.mac, mini.mac);
        await pairOf(mini.mac, studio.mac);
        await pairOf(mini.mac, laptop.mac);
        await pairOf(laptop.mac, mini.mac);
        const joined = [await join(studio.mac, mini.mac), await join(mini.mac, laptop.mac)];

        // When - studio lists its needs, then mini
        const atStudio = await listOf(studio);
        const readAtStudio = reads.count;
        const atMini = await listOf(mini);

        // Then - each lists its own and the Macs it dialed, laptop never at studio, and studio read two checks
        expect(joined.flat().map((dialed) => dialed.refused)).toStrictEqual([
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
        expect(atStudio).toStrictEqual([`${thisMac}: studio is full`, 'mini: mini is full']);
        expect(readAtStudio).toBe(2);
        expect(atMini).toStrictEqual([
            `${thisMac}: mini is full`,
            'studio: studio is full',
            'laptop: laptop is full',
        ]);
    });
});
