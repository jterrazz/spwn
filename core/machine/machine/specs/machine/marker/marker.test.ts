import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { disk } from '../../../../hypervisor/specs/hypervisor/__setup__/disk.adapter.ts';
import type { Disk } from '../../../../hypervisor/specs/hypervisor/__setup__/disk.ts';
import { allowed, behindTheMarker, marker, markerSaid } from '../../../composition.ts';
import type { Marked } from '../../../composition.ts';
import { unmarked } from '../../../contract/modes.ts';

const context = background();

// value: a home whose door is the disk's.
function homeOf(folder: Disk): () => Promise<Marked> {
    return async () => await Promise.resolve({ files: folder.files });
}

// value: a home that cannot be opened.
async function failing(): Promise<Marked> {
    return await Promise.reject(new Error('no home'));
}

// value: the code and the subject of the failure an act threw, as one line, empty when it threw none.
async function told(act: Promise<unknown>): Promise<string> {
    try {
        await act;
    } catch (error) {
        const known = held(error);
        return `${known?.mode.code ?? String(error)} ${known?.subject ?? ''}`;
    }
    return '';
}

describe('marker', () => {
    test('testTheEnginesOwnMachinesComposeOnlyBehindTheMarker', async () => {
        // Given - a home with no marker, one whose marker is a folder, a marked home, one not opened and none at all
        const bare = await disk();
        const folded = await disk();
        const marked = await disk();
        folded.folder(marker);
        marked.lay(marker, '', 0o600);

        // When - the engine's own machines are asked in each
        const answers = [
            await told(allowed(context, homeOf(bare))),
            await told(allowed(context, homeOf(folded))),
            await told(allowed(context, homeOf(marked))),
            await told(allowed(context, failing)),
            await told(allowed(context, undefined)),
        ];

        // Then - the marked home alone composes, each refusal naming the marker
        const refused = `${unmarked.code} ${markerSaid}`;
        expect([marker, answers]).toStrictEqual([
            '.config/spwn-next/own-machines',
            [refused, refused, '', refused, refused],
        ]);
    });

    test('testTheEnginesOwnHypervisorIsRefusedWithoutTheMarker', async () => {
        // Given - the opening of the engine's own hypervisor, which counts each time it is asked
        let opened = 0;
        const open = async (): Promise<string> => {
            opened += 1;
            return await Promise.resolve('the hypervisor');
        };
        const bare = await disk();
        const marked = await disk();
        marked.lay(marker, '', 0o600);

        // When - it is opened behind the marker in a home that holds none, then in one that does
        const refusal = await told(behindTheMarker(homeOf(bare), open)(context));
        const without = opened;
        const composed = await behindTheMarker(homeOf(marked), open)(context);

        // Then - the first is refused naming the marker and its repair, and opened nothing; the second opened once
        expect([refusal, without, unmarked.when, unmarked.repair, composed, opened]).toStrictEqual([
            `${unmarked.code} ${markerSaid}`,
            0,
            'the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed',
            'make the file ~/.config/spwn-next/own-machines in the account whose engine may run machines of its own, or set machines.hypervisor back to released',
            'the hypervisor',
            1,
        ]);
    });
});
