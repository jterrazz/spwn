import type { ReactElement } from 'react';

import type { Route } from '../../../../../application/routes/route.ts';
import type { PageModule } from '../../shell/modules.ts';
import { CommandPost } from './command.tsx';
import { Health } from './health.tsx';
import { Rules } from './rules.tsx';

import sheet from './overview.css?inline';

function Overview({ route }: { readonly route: Route }): ReactElement {
    return (
        <>
            <style href="graphite-overview" precedence="page">
                {sheet}
            </style>
            {route.page === 'health' ? <Health /> : null}
            {route.page === 'rules' ? <Rules /> : null}
            {route.page === 'overview' ? <CommandPost /> : null}
        </>
    );
}

export const module: PageModule = { Page: Overview, routes: ['overview', 'health', 'rules'] };
