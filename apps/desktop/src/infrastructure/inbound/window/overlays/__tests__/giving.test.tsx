import {
    button,
    component,
    content,
    dialog,
    disabled,
    enabled,
    field,
    option,
    within,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Foreseen, Gives } from '../../../../../application/fleet/foreseen.ts';
import { line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { textOf } from '../../../../outbound/engine/fleet/asked.ts';
import { module as libraryPage } from '../../pages/library/page.tsx';
import { Given } from '../giving.tsx';
import { libraryEngine } from './creating.ts';
import { WithEditor } from './given.tsx';

const sheet = dialog('New machine');
const MANAGE =
    'May run commands on your other machines, create machines, and start, stop or delete the ones it made';
const manages = {
    does: 'let the machine create, change and delete machines',
    key: 'spwn',
    run: 'record scopes machines:manage ',
};

// value: the preview of a file, which gives what its steps record and writes its processors.
const previewed = (file: string, steps: readonly object[], cpus = 2) =>
    line({
        answer: {
            coverable: true,
            digest: `sha256:${file}`,
            file,
            plugins: [],
            steps,
            unknown: [],
            values: [{ from: file, key: 'size', value: { cpus, memory: '8G' } }],
        },
    });

const shownWith = (scopes: object) =>
    line({
        answer: {
            extends: [],
            file: 'web',
            others: [],
            packs: [],
            plugins: [],
            refused: [],
            writable: true,
            ...scopes,
        },
    });

const textGiven = async (gives: Gives, later = false): Promise<string> => {
    const seen: Foreseen = {
        coverable: !later,
        digest: 'sha256:1',
        gives,
        notices: [],
        plugins: [],
        steps: [],
        unknown: [],
    };
    const drawn = await component.render(<Given later={later} seen={seen} />);
    return drawn.content.text;
};

// value: what the sheet of `web` says and what its press sends, when the page of that file read something else.
async function pressedBeside(show: () => ReturnType<typeof line>) {
    const { engine, first, fleet } = libraryEngine('web', {
        preview: (file) => previewed(file, [manages]),
        show,
    });
    globalThis.history.replaceState(null, '', '#/library/web');
    let said = '';
    await component.render(
        <WithEditor clock={() => 0} fleet={fleet} pages={[libraryPage]} tabs={[]} />,
        async (visitor) => {
            await visitor.click(button('Spawn this computer'));
            await visitor.fill(field('Name', { exact: false }), 'lab');
            await visitor.see(enabled(button('Spawn it', { exact: false })));
            said = document.querySelector('.spw')?.textContent ?? '';
            await visitor.click(button('Spawn it', { exact: false }));
            await first;
        },
    );
    return { said, sent: textOf(engine.of('machines.create')[0]?.input, 'preview') };
}

describe('giving', () => {
    test('what a file gives is named with when it is given', async () => {
        // Given - a file that gives a scope and a protection, on both presses
        const gives = { protection: true, scopes: ['machines:manage'] };
        const [now, later] = [await textGiven(gives), await textGiven(gives, true)];

        // Then - each says when, and both say what
        expect(now).toMatch(/^Given as soon as you spawn it.*May run commands.*Protected/su);
        expect(later).toMatch(
            /^Given once you review and apply the file.*May run commands.*Protected/su,
        );
    });

    test('a scope this window has no word for is named, and a file that gives nothing says nothing', async () => {
        // Given - two scopes of an engine that came later, and a file with none
        const unknown = await textGiven({ protection: false, scopes: ['disks:use', 'keys:use'] });
        const none = await textGiven({ protection: false, scopes: [] });

        // Then - each is a line of its own
        expect(unknown).toMatch(/disks:use.*May ask something else of Spwn.*keys:use/su);
        expect(none).toBe('');
    });

    test('the sheet names what its press gives, whatever the page of the file could read', async () => {
        // Given - a page that failed, one that read no scope, and one that read an older text
        const failed = await pressedBeside(() =>
            line({ failure: { code: 'machinefile.unread', when: 'it cannot be read' } }),
        );
        const lacking = await pressedBeside(() => shownWith({}));
        const older = await pressedBeside(() =>
            shownWith({ scopes: { from: 'web', names: ['machines:use'] } }),
        );

        // Then - each names the scope of the very preview the press carries, and no other
        expect([failed, lacking, older].map(({ said }) => said.includes(MANAGE))).toStrictEqual([
            true,
            true,
            true,
        ]);
        expect(older.said).not.toContain('open a terminal');
        expect([failed.sent, lacking.sent, older.sent]).toStrictEqual([
            'sha256:web',
            'sha256:web',
            'sha256:web',
        ]);
    });

    test('no machine can be asked for before what its file gives was named', async () => {
        // Given - a file whose preview is still being read
        const { engine, fleet } = libraryEngine('web', { preview: () => undefined });
        globalThis.history.replaceState(null, '', '#/library/web');
        const before = { creations: -1 };

        // When - the sheet is filled, then the preview comes
        await component.render(
            <WithEditor clock={() => 0} fleet={fleet} pages={[libraryPage]} tabs={[]} />,
            async (visitor) => {
                await visitor.click(button('Spawn this computer'));
                await visitor.fill(field('Name', { exact: false }), 'lab');
                await visitor.see(disabled(button('Spawn it', { exact: false })));
                before.creations = engine.of('machines.create').length;
                engine
                    .of('machinefile.preview')
                    .at(-1)
                    ?.tell(previewed('web', [manages]));
                await visitor.see(within(sheet, content(MANAGE)));
                await visitor.see(enabled(button('Spawn it', { exact: false })));
            },
        );

        // Then - nothing was asked for meanwhile
        expect(before.creations).toBe(0);
    });

    test('another file chosen in the sheet keeps nothing of the one before it', async () => {
        // Given - a file that lets its machines manage others, and a second one still being read
        const { engine, fleet } = libraryEngine('web', {
            others: ['plain'],
            preview: (file) => (file === 'web' ? previewed(file, [manages], 7) : undefined),
        });
        globalThis.history.replaceState(null, '', '#/library/web');
        const said: string[] = [];
        const keep = (): void => {
            said.push(document.querySelector('.spw')?.textContent ?? '');
        };

        // When - the second is chosen, then its preview comes
        await component.render(
            <WithEditor clock={() => 0} fleet={fleet} pages={[libraryPage]} tabs={[]} />,
            async (visitor) => {
                await visitor.click(button('Spawn this computer'));
                await visitor.see(within(sheet, content(MANAGE)));
                keep();
                await visitor.click(option('plain', { exact: false }));
                await visitor.see(disabled(button('Spawn it', { exact: false })));
                keep();
                engine
                    .of('machinefile.preview')
                    .at(-1)
                    ?.tell(previewed('plain', [], 3));
                await visitor.see(enabled(button('Spawn it', { exact: false })));
                keep();
            },
        );

        // Then - the gift and the size are those of the first file only
        expect(said.map((one) => one.includes('7 CPUs'))).toStrictEqual([true, false, false]);
        expect(said.map((one) => one.includes(MANAGE))).toStrictEqual([true, false, false]);
    });
});
