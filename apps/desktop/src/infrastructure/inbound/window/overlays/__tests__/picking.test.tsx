import { button, component, field } from '@jterrazz/test';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { spawnOf } from '../held.ts';
import { SpawnSheet } from '../spawn.tsx';
import { alone } from './alone.ts';

const idle = (): void => undefined;

const IMAGE = { size: UNSERVED, system: 'linux' as const, usedBy: [] };
const IMAGES = [
    { ...IMAGE, name: 'macos', state: 'absent' as const },
    { ...IMAGE, name: 'ubuntu-24.04', state: 'here' as const },
];

// value: a Library whose first image is not on this Mac and whose second is.
const both = ({ library }: Pick<View, 'library'>): readonly LibraryEntry[] =>
    library.flatMap((one) =>
        one.kind === 'image' ? [{ ...one, id: '@spwn/macos', name: 'macos' }, one] : [one],
    );

// value: the sheet with no entry asked, on a library whose first image is not on this Mac and whose second is.
function hereFirst(): void {
    // Given - a Library with two systems and a Mac that may already hold an image
    const { view } = alone();
    const library = both(view);

    // Then - the sheet prefers the local Ubuntu image and falls back to macOS without it
    expect(spawnOf({ view: { ...view, images: IMAGES, library } }).machinefile).toBe(
        '@spwn/ubuntu-24.04',
    );
    expect(spawnOf({ view: { ...view, library } }).machinefile).toBe('@spwn/macos');
}

// value: what the sheet proposes and what its button says, before this Mac's images are read and after, with a name
// value: typed meanwhile or not.
async function readLate(typed: boolean): Promise<readonly string[]> {
    const { fleet, view } = alone();
    const library = both(view);
    const said: string[] = [];
    const say = (): void => {
        const picked = document.querySelector('[role=option][aria-selected=true]');
        const press = document.querySelector('[data-spawn]');
        said.push(`${picked?.textContent ?? ''}: ${press?.textContent.trim() ?? ''}`);
    };

    function Host(): ReactElement {
        const [seen, see] = useState<View>({ ...view, library });
        const [spawn, change] = useState(() => spawnOf({ view: seen }));
        return (
            <>
                <button
                    id="read"
                    onClick={() => {
                        see({ ...seen, images: IMAGES });
                    }}
                    type="button"
                >
                    Read
                </button>
                <SpawnSheet
                    built={fleet.built}
                    change={change}
                    close={idle}
                    copy={idle}
                    go={idle}
                    source={fleet.source}
                    spawn={spawn}
                    view={seen}
                />
            </>
        );
    }

    await component.render(<Host />, async (visitor) => {
        await visitor.see(button('Create only', { exact: false }));
        if (typed) {
            await visitor.fill(field('Name', { exact: false }), 'mine');
        }
        say();
        document.querySelector<HTMLElement>('#read')?.click();
        await visitor.see(button(typed ? 'Download and create' : 'Create only', { exact: false }));
        say();
    });
    return said;
}

describe('picking', () => {
    test('the sheet opens on an image of this Mac when there is one', hereFirst);

    test('images read late move the choice to one that is here, never a choice already made', async () => {
        // Given - a sheet opened before the images are read, untouched, then with a name typed
        const untouched = await readLate(false);
        const typed = await readLate(true);

        // Then - the first moves to the image that is here, the second stays and says it will download
        expect(untouched).toStrictEqual(['macOS: Create only', 'Ubuntu 24.04: Create only']);
        expect(typed).toStrictEqual(['macOS: Create only', 'macOS: Download and create']);
    });
});
