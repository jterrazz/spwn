import type { Housed } from '@spwn/core/engine/system/contract';
import { machines } from '@spwn/core/kernel/configuration/place';

// value: the sentence that refuses the folder of the machines in the folder of the data, as the check it is handed
// says, the folder of the data before it; nothing when the check finds nothing, or when the home gives no data.
export async function housing(
    check: (where: Housed) => Promise<string | undefined>,
    data: string | undefined,
    home: string,
): Promise<string | undefined> {
    if (data === undefined || data === '') {
        return undefined;
    }
    const refused = await check({ data, home, name: machines });
    return refused === undefined ? undefined : `${data}: ${refused}`;
}
