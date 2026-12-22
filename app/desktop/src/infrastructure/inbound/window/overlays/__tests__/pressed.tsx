import { button, component, content, field } from '@jterrazz/test';

import { module as library } from '../../pages/library/page.tsx';
import { module as machine } from '../../pages/machine/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { workstation } from './oneclick.ts';

export type Visitor = Parameters<NonNullable<Parameters<typeof component.render>[1]>>[0];

// value: the sheet opened from the Library, its press, then what the page of the guest shows.
export async function spawn(fault: string, then?: (visitor: Visitor) => Promise<void>) {
    const { fleet, engine } = workstation(fault);
    globalThis.history.replaceState(null, '', '#/library/gallery');
    let header = '';
    let sheet = '';
    let list = false;
    let line: null | string | undefined;
    await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[library, machine]} tabs={[]} />,
        async (visitor) => {
            await visitor.hover(content('Build software.'));
            await visitor.click(button('Spawn'));
            await visitor.fill(field('Name', { exact: false }), 'Lab');
            sheet = document.querySelector('.spw')?.textContent ?? '';
            list = Boolean(document.querySelector('.spw .lst'));
            if (fault.startsWith('batch')) {
                await visitor.click(button('2'));
                await visitor.click(button('Spawn 2 machines'));
            } else if (fault === 'create only') {
                await visitor.click(content('Details'));
                await visitor.click(button('Create only'));
            } else if (fault === 'unread') {
                await visitor.click(button('Create only'));
            } else {
                await visitor.click(button('Spawn it', { exact: false }));
            }
            await then?.(visitor);
            line = document
                .querySelector('main [role=progressbar]')
                ?.getAttribute('aria-valuetext');
            header = document.querySelector('main .setup-overview > header')?.textContent ?? '';
        },
    );
    return { engine, header, line, sheet, list };
}
