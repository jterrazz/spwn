import type { ComponentType } from 'react';

import type { Page, Route } from '../../../../application/routes/route.ts';

export type PageModule = {
    readonly Page: ComponentType<{ readonly route: Route }>;
    readonly routes: readonly Page[];
};

export type Tabbed = { readonly device: boolean; readonly id: string };

export type TabModule = {
    readonly Tab: ComponentType<{ readonly machine: string }>;
    readonly applies: (machine: Tabbed) => boolean;
    readonly id: string;
    readonly kind: 'core' | 'extension';
};

export type Globbed<T> = Readonly<Record<string, { readonly module: T }>>;

export function registered<T>(globbed: Globbed<T>): readonly T[] {
    return Object.keys(globbed)
        .toSorted()
        .flatMap((file) => {
            const found = globbed[file];
            return found === undefined ? [] : [found.module];
        });
}

export function pageOf(pages: readonly PageModule[], route: Route): PageModule | undefined {
    return pages.find((each) => each.routes.includes(route.page));
}

export function tabsOf(tabs: readonly TabModule[], machine: Tabbed): readonly string[] {
    return ['overview', ...tabs.filter((each) => each.applies(machine)).map((each) => each.id)];
}
