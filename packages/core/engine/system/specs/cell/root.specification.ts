import { cell } from '@spwn/test/cell';
import { specification } from '@spwn/test/specification';

import { declaredOwner } from '../../__tests__/environment/root/owner.ts';

export const { cleanup, integration } = specification.integration({
    services: { cell: cell({ as: 'root', users: [declaredOwner] }) },
});

afterAll(cleanup);
