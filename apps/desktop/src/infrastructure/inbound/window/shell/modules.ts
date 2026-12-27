import type { ComponentType } from 'react';

import type { System } from '../../../../application/fleet/model.ts';
import type { Page, Route } from '../../../../application/routes/route.ts';

export type PageModule = {
    readonly Page: ComponentType<{ readonly route: Route }>;
    readonly routes: readonly Page[];
};

export type Tabbed = {
    readonly device: boolean;
    readonly id: string;
    // value: none while it is not known.
    readonly system?: System | undefined;
};

export type TabModule = {
    readonly Tab: ComponentType<{ readonly machine: string }>;
    readonly applies: (machine: Tabbed) => boolean;
    readonly id: string;
    // value: what it is for, said to whoever opens it anywhere else.
    readonly only?: string;
    readonly kind: 'core' | 'extension';
};

export function registered<T>(globbed: Readonly<Record<string, T>>): readonly T[] {
    return Object.keys(globbed)
        .toSorted()
        .flatMap((file) => {
            const found = globbed[file];
            return found === undefined ? [] : [found];
        });
}

export function pageOf(pages: readonly PageModule[], route: Route): PageModule | undefined {
    return pages.find((each) => each.routes.includes(route.page));
}

export function tabsOf(tabs: readonly TabModule[], machine: Tabbed): readonly string[] {
    return ['overview', ...tabs.filter((each) => each.applies(machine)).map((each) => each.id)];
}

// value: the tab an engine extension is drawn under, where the window names it otherwise: the engine's activity is the
// value: Usage tab and its ports are the Network tab. The extension keeps the engine's name on every call it makes.
const TABS_OF_EXTENSIONS: Readonly<Record<string, string>> = {
    activity: 'usage',
    ports: 'network',
};

export function tabOf(extension: string): string {
    return TABS_OF_EXTENSIONS[extension] ?? extension;
}
