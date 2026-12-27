import type { LibraryEntry, Machine } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { IconName } from './icons.tsx';

// value: the icons a Machinefile may name; one the parts do not draw is the plain cube.
const ICONS: Readonly<Record<string, IconName>> = {
    template: 'file',
    machinefile: 'host',
    image: 'disk',
    plugin: 'ext',
    pack: 'stack',
    bug: 'bug',
    calc: 'calc',
    chart: 'chart',
    code: 'code',
    film: 'film',
    headset: 'headset',
    host: 'host',
    pen: 'pen',
    scale: 'scale',
    search: 'search',
    server: 'server',
    servercog: 'servercog',
    telescope: 'telescope',
    term: 'term',
    usersearch: 'usersearch',
    wrench: 'wrench',
};

export const iconNamed = (icon: string | undefined, kind: string): IconName =>
    (icon !== undefined && Object.hasOwn(ICONS, icon) ? ICONS[icon] : undefined) ??
    (Object.hasOwn(ICONS, kind) ? ICONS[kind] : undefined) ??
    'cube';

// invariant: a machine has one icon, its Machinefile's, wherever it is drawn; one that names none is the plain cube.
export function machineIcon(
    machine: Machine | undefined,
    library: readonly LibraryEntry[],
): IconName {
    const file = machine === undefined ? undefined : servedOf(machine.machinefile);
    const entry = library.find((one) => one.id === file);
    return iconNamed(entry === undefined ? undefined : servedOf(entry.icon), 'cube');
}
