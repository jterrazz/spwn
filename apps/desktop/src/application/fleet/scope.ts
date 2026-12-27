export type SettingLevel =
    | { readonly kind: 'all' }
    | { readonly kind: 'machine'; readonly machine: string }
    | { readonly kind: 'shared' };

export function levelTarget(level: SettingLevel): string {
    return level.kind === 'machine' ? level.machine : level.kind === 'shared' ? 'This Mac' : 'all';
}

export function levelTitle(level: SettingLevel, named: (id: string) => string): string {
    switch (level.kind) {
        case 'machine': {
            return level.machine === 'This Mac' ? level.machine : `machine ${named(level.machine)}`;
        }
        case 'shared': {
            return 'This Mac and its machines';
        }
        case 'all': {
            return 'All machines';
        }
    }
}
