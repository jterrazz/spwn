import { ask, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { showing } from '../../../composition.ts';
import type { Shows } from '../../../composition.ts';
import { show } from '../../../contract/show.ts';
import type { Shown } from '../../../contract/show.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { HeldInstalls } from '../__setup__/installs.adapter.ts';
import { binary, data } from '../__setup__/places.ts';
import { hosting, ownTart, program, sealed } from '../__setup__/told.ts';

const context = background();

const plist = 'tart/tart.app/Contents/Info.plist';

// value: the Info.plist of a release of `tart`, as the archive of 2.42.0 holds it, saying the version handed.
function info(version: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n\t<key>CFBundleExecutable</key>\n\t<string>tart</string>\n\t<key>CFBundleShortVersionString</key>\n\t<string>${version}</string>\n</dict>\n</plist>\n`;
}

// value: the engine's own `tart` placed and sealed on a fresh disk, its Info.plist saying 2.42.0.
async function placed(): Promise<Disk> {
    return sealed(await disk()).lay(plist, info('2.42.0'), 0o644);
}

async function shownOn(given: Shows): Promise<Shown> {
    const router = new Router();
    router.list(...showing(given));
    return await ask(context, router, show, {});
}

function readingOf(on: Disk, installs: HeldInstalls): Shows {
    return { data, folder: async () => await Promise.resolve(on.files), hosting, installs };
}

// value: a reading whose folder of data fails as it is opened.
const failing: Shows = {
    data,
    folder: async () => await Promise.reject(new Error('the folder of data could not be opened')),
    hosting,
    installs: new HeldInstalls({}),
};

describe('show', () => {
    test('hypervisor.show answers Tart, the version its own copy says and its trust, and places, sweeps and runs nothing', async () => {
        // Given - the engine's own tart placed and sealed, and a folder a placing was killed in beside it
        const laid = await placed();
        const on = laid.folder('tart.placing-killed');
        const before = on.names();
        const installs = new HeldInstalls({ [binary]: ownTart() });

        // When - the hypervisor is shown
        const shown = await shownOn(readingOf(on, installs));

        // Then - Tart, 2.42.0, trusted; nothing was swept or placed (a reading hands no runner, so nothing runs)
        expect(shown).toStrictEqual({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        expect(on.names()).toStrictEqual(before);
    });

    test.each([
        ['a program whose bytes are not the ones summed at install', 'untrusted'],
        ['nothing at the place of its own copy', 'not-placed'],
        ['a copy another account owns', 'untrusted'],
    ] as const)(
        'a copy the engine would not run is shown with its trust and no version: %s',
        async (state, trust) => {
            // Given - the engine's own copy, then that copy changed as the case says
            const on = await placed();
            const installs =
                state === 'nothing at the place of its own copy'
                    ? new HeldInstalls({})
                    : new HeldInstalls({
                          [binary]:
                              state === 'a copy another account owns'
                                  ? { ...ownTart(), owner: 'other' }
                                  : ownTart(),
                      });
            if (state === 'a program whose bytes are not the ones summed at install') {
                on.lay(program, new Uint8Array([0xcf, 0xfa, 0xed, 0xfe, 0x00]), 0o755);
            }

            // When - the hypervisor is shown
            const shown = await shownOn(readingOf(on, installs));

            // Then - its trust, and no version: nothing read of a copy the engine would not run is said
            expect(shown).toStrictEqual({ name: 'Tart', trust });
        },
    );

    test.each([
        ['no Info.plist', undefined],
        ['a version that is no version', '2.42.0 /Users/someone'],
        ['an empty version', ''],
    ] as const)(
        'a trusted copy whose version is not read says none: %s',
        async (_case, version) => {
            // Given - the engine's own copy, trusted, its Info.plist absent or saying what the case says
            const on = sealed(await disk());
            if (version !== undefined) {
                on.lay(plist, info(version), 0o644);
            }
            const installs = new HeldInstalls({ [binary]: ownTart() });

            // When - the hypervisor is shown
            const shown = await shownOn(readingOf(on, installs));

            // Then - trusted, and no version
            expect(shown).toStrictEqual({ name: 'Tart', trust: 'trusted' });
        },
    );

    test('a hypervisor whose folder of data cannot be opened is shown not read', async () => {
        // Given - a reading that fails as the folder of data is opened
        const given = failing;

        // When - the hypervisor is shown
        const shown = await shownOn(given);

        // Then - Tart, its trust not read, no version
        expect(shown).toStrictEqual({ name: 'Tart', trust: 'not-read' });
    });

    test('hypervisor.show is a read of This Mac alone that takes no input', () => {
        // Given - the call the brick publishes
        const call = show;

        // Then - marked a read, no input, not asked from a paired Mac
        expect([
            call.name,
            call.mark,
            Object.keys(call.inputs),
            call.far,
            call.errors,
        ]).toStrictEqual(['hypervisor.show', 'reads', [], undefined, []]);
    });
});
