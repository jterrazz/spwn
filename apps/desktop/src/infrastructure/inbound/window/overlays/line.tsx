import type { ReactElement } from 'react';

import { OperationLine } from '../parts/operation.tsx';

const steps = [
    { name: 'Create', usually: 2 },
    { name: 'Start', usually: 1 },
    { name: 'Install', usually: 4 },
    { name: 'Check', usually: 1 },
];

export function SetupLine({
    at,
    part = 0,
}: {
    readonly at: number;
    readonly part?: number | undefined;
}): ReactElement {
    return (
        <div className="setup-line">
            <OperationLine at={at} done="Ready" label="Setup" running={part} steps={steps} />
        </div>
    );
}
