import { escaped } from '@spwn/extension';

import type {
    EngineLine,
    Navigation,
    NavigationEntry,
    Space,
} from '../../../application/gateway/engine.ts';
import { entered, FOOT, spaceOf, SPACES } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { said } from './engine-line.ts';
import { icon } from './icons.ts';

const NAMES: Readonly<Record<Space, string>> = { agent: 'Agent', machine: 'Machine', os: 'OS' };

// value: the few words the foot says for a state of the engine; the whole sentence is `said`, shown on the page.
const SHORT: Readonly<Record<EngineLine['state'], string>> = {
    absent: 'No engine',
    connecting: 'Looking for the engine',
    incompatible: 'Engine does not match',
    judging: 'Engine not read yet',
    running: 'Engine running',
    stopped: 'Engine stopped',
    unread: 'Engine not read',
};

function tab(space: Space, place: number): string {
    const name = NAMES[space];
    return `<button data-switch="${space}" title="${name} (⌘${place + 1})" aria-label="${name}" aria-pressed="false"><span class="nic">${icon(`${space}-space`)}</span><span class="tx"><span class="lb">${name}</span></span></button>`;
}

/** The frame of the desktop, drawn once: the bar and its switch, the top bar, and the parts drawn into it after. */
export function frame(): string {
    const tabs = SPACES.map((space, place) => tab(space, place)).join('');
    const nav = `<aside class="nav"><div class="nav-top" data-tauri-drag-region></div><div class="sw"><div class="gr"></div><div class="sg"><i class="thumb"></i>${tabs}</div></div><nav class="nl" aria-label="Navigation"></nav><div class="nf"></div><div class="rz" title="Drag to resize"><button class="grab" data-do="toggle" aria-label="Collapse or expand the navigation">${icon('back')}</button></div></aside>`;
    return `<div class="win" data-space="machine">${nav}<section class="main"><div class="bar" data-tauri-drag-region></div><div class="page"></div></section></div>`;
}

function mark(entry: NavigationEntry): string {
    return entry.nested
        ? `<span class="idot" data-colour="${escaped(entry.mark)}"></span>`
        : `<span class="nic">${icon(entry.mark)}</span>`;
}

function row(entry: NavigationEntry, open: string): string {
    const current = entry.page === open ? ' aria-current="page"' : '';
    const label = escaped(entry.label);
    return `<button class="ni${entry.nested ? ' ind' : ''}" data-page="${escaped(entry.page)}"${current} title="${label}">${mark(entry)}<span class="lb">${label}</span></button>`;
}

/** The tree of the space shown: its groups, each under its title, the entry of the open page marked. */
export function tree(navigation: Navigation, state: Navigated): string {
    return navigation[state.space]
        .map((group) => {
            const title =
                group.title === undefined
                    ? ''
                    : `<div class="cap"><span>${escaped(group.title)}</span></div>`;
            const none = group.entries.length === 0 ? '<div class="nil">None listed yet</div>' : '';
            return `<div>${title}${group.entries.map((entry) => row(entry, state.page)).join('')}${none}</div>`;
        })
        .join('');
}

function rooted(open: string): string {
    const space = spaceOf(open);
    return space === undefined ? 'Settings' : NAMES[space];
}

function step(way: 'back' | 'forward', title: string, none: boolean): string {
    return `<button class="ib" data-do="${way}" aria-label="${title}" title="${title}"${none ? ' disabled' : ''}>${icon(way)}</button>`;
}

/** The top bar: back and forward, where the open page is, Find and the inbox, which this build does not open. */
export function bar(navigation: Navigation, state: Navigated): string {
    const label = escaped(entered(navigation, state.page)?.label ?? 'Not found');
    const steps =
        step('back', 'Back (⌘[)', state.past.length === 0) +
        step('forward', 'Forward (⌘])', state.ahead.length === 0);
    const crumb = `<div class="crumb"><span>${rooted(state.page)}</span>${icon('forward')}<b>${label}</b></div>`;
    const find = `<button class="find" title="Find is not built yet" aria-disabled="true">${icon('find')}<span>Find</span><kbd>⌘K</kbd></button>`;
    const inbox = `<button class="ib" aria-label="Inbox" title="The inbox is not built yet" aria-disabled="true">${icon('inbox')}</button>`;
    return steps + crumb + find + inbox;
}

/** The foot of the bar: the state of the engine in a few words, then Devices and Settings. */
export function foot(line: EngineLine, state: Navigated): string {
    const engine = `<span class="eng" data-engine="${line.state}" title="${escaped(said(line))}"><span class="idot"></span><span class="lb">${SHORT[line.state]}</span></span>`;
    const pages = FOOT.map((entry) => {
        const current = entry.page === state.page ? ' aria-current="page"' : '';
        return `<button class="ib" data-page="${entry.page}"${current} title="${entry.label}" aria-label="${entry.label}">${icon(entry.mark)}</button>`;
    }).join('');
    return engine + pages;
}

function notice(line: EngineLine): string {
    if (line.state === 'running') {
        return '';
    }
    return `<div class="nb" data-engine="${line.state}"><span class="idot"></span><div><b>${SHORT[line.state]}</b><span>${escaped(said(line))}</span></div></div>`;
}

/**
 * The page: its head, what the engine says when it does not run, and the plain state of a page this build does
 * not draw yet. A page nothing opens any more says so.
 */
export function page(navigation: Navigation, state: Navigated, line: EngineLine): string {
    const entry = entered(navigation, state.page);
    if (entry === undefined) {
        return `${notice(line)}<div class="empty"><span class="tile">${icon('grid')}</span><b>Nothing opens this page any more</b><span>What it showed is not listed by the engine now.</span></div>`;
    }
    const label = escaped(entry.label);
    const tile = entry.nested
        ? `<span class="tile dot" data-colour="${escaped(entry.mark)}"></span>`
        : `<span class="tile">${icon(entry.mark)}</span>`;
    const head = `<div class="ph">${tile}<div><h3>${label}</h3><p>${rooted(state.page)} · not built yet</p></div></div>`;
    return `${head}${notice(line)}<div class="empty">${tile}<b>${label} is not built yet</b><span>This page comes with a later build of Spwn Next. Nothing is shown in its place.</span></div>`;
}
