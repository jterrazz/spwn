import { button, component, content, field, heading } from '@jterrazz/test';

import type { Shell } from '../../../../../application/gateway/shell.ts';
import { module as library } from '../../pages/library/page.tsx';
import { module as machine } from '../../pages/machine/page.tsx';
import { module as machinefile } from '../../tabs/machinefile/tab.tsx';
import { WithEditor } from './given.tsx';
import { workstation } from './oneclick.ts';

const sheetText = (): string => document.querySelector('.spw')?.textContent ?? '';

export type Simulated = ReturnType<typeof workstation>;

export type Visitor = Parameters<NonNullable<Parameters<typeof component.render>[1]>>[0];

const READY = new Set([
    '',
    'empty',
    'foreseen',
    'foreseen gives',
    'only checks',
    'sign-in',
    'sign-in here',
]);

const REVIEWED = new Set([
    'command',
    'foreseen gives unread',
    'foreseen image',
    'foreseen open',
    'foreseen open gives',
    'packs',
    'packs met',
    'root',
    'script',
]);

function next(fault: string): string {
    if (READY.has(fault)) {
        return 'Open terminal';
    }
    return REVIEWED.has(fault) ? 'Review the plan…' : 'Continue';
}

// invariant: the press is over when the page offers the next thing to do.
async function rested(visitor: Visitor, fault: string): Promise<void> {
    if (fault === 'held') {
        await visitor.see(content('Starting'));
        return;
    }
    await visitor.see(button(next(fault)));
}

// value: the sheet opened from the Library, its press, then what the page of the guest shows.
export async function spawn(
    fault: string,
    then?: (visitor: Visitor, simulated: Simulated) => Promise<void>,
    seed?: number,
    shell?: Shell,
) {
    const simulated = workstation(fault, seed);
    const { fleet, engine } = simulated;
    globalThis.history.replaceState(null, '', '#/library/gallery');
    let header = '';
    let [sheet, typed] = ['', ''];
    let list = false;
    let line: null | string | undefined;
    await component.render(
        <WithEditor
            clock={() => 0}
            fleet={fleet}
            pages={[library, machine]}
            tabs={[machinefile]}
            {...(shell === undefined ? {} : { shell })}
        />,
        async (visitor) => {
            await visitor.hover(content('Build software.'));
            await visitor.click(button('Spawn'));
            await visitor.fill(field('Name', { exact: false }), 'Lab');
            await visitor.see(
                fault === 'unread'
                    ? button('Download and create')
                    : button('Spawn it', { exact: false }),
            );
            await visitor.gone(content('Reading the tools in this file…'));
            sheet = sheetText();
            list = Boolean(document.querySelector('.spw .lst'));
            if (fault === 'foreseen image') {
                await visitor.click(content('Details'));
                await visitor.fill(field('Image'), 'debian');
                typed = sheetText();
            }
            if (fault.startsWith('batch')) {
                await visitor.click(field('2'));
                await visitor.click(button('Download and spawn 2 machines'));
            } else if (fault === 'create only') {
                await visitor.click(content('Details'));
                await visitor.click(button('Create only'));
            } else if (fault === 'unread') {
                await visitor.click(button('Download and create'));
            } else {
                await visitor.click(button('Spawn it', { exact: false }));
            }
            await (then ? then(visitor, simulated) : rested(visitor, fault));
            line = document
                .querySelector('main [role=progressbar]')
                ?.getAttribute('aria-valuetext');
            header = document.querySelector('main .setup-overview > header')?.textContent ?? '';
        },
    );
    return { engine, header, line, sheet, list, typed };
}

// value: the proposed job as seen on the machine that already owns it.
export async function visited(fault: string) {
    const { fleet } = workstation(fault);
    globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
    let page = '';
    await component.render(
        <WithEditor clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
        async (visitor) => {
            await visitor.see(heading('Previous'));
            page = document.querySelector('main')?.textContent ?? '';
        },
    );
    return page;
}
