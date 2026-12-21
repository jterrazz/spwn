import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { IconName } from '../../parts/icons.tsx';
import { iconNamed } from './acted.ts';

const MARKS: Readonly<Record<string, readonly [string, IconName]>> = {
    webdev: ['Web developer', 'code'],
    support: ['Customer support', 'headset'],
    analyst: ['Data analyst', 'chart'],
    books: ['Bookkeeper', 'calc'],
    video: ['Video editor', 'film'],
    sdr: ['Sales prospecting', 'telescope'],
    research: ['Research', 'search'],
    design: ['Design', 'pen'],
    legal: ['Legal', 'scale'],
    recruit: ['Recruiting', 'usersearch'],
    qa: ['QA tester', 'bug'],
    itadmin: ['IT admin', 'servercog'],
    macdev: ['Mac developer', 'term'],
    bench: ['Build bench', 'wrench'],
    webserver: ['Web server', 'server'],
    host: ['Host', 'host'],
};

export const shortName = (entry: LibraryEntry): string => entry.name.replace(/^@spwn\//u, '');

export function identity(entry: LibraryEntry) {
    const name = shortName(entry);
    const known =
        entry.kind === 'machinefile' && Object.hasOwn(MARKS, name) ? MARKS[name] : undefined;
    const words = name.replaceAll(/[-_]+/gu, ' ');
    const icon = servedOf(entry.icon);
    return {
        title: known?.[0] ?? words.charAt(0).toUpperCase() + words.slice(1),
        icon: iconNamed(icon ?? known?.[1], entry.kind),
    };
}

export function headingOf(entry: LibraryEntry): string {
    return entry.kind === 'machinefile' &&
        entry.source === 'project' &&
        servedOf(entry.shipped) === undefined
        ? identity(entry).title
        : entry.name;
}
