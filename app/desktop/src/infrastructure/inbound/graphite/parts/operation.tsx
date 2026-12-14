import type { ReactElement } from 'react';

export type Step = { readonly name: string; readonly usually: number };

const SIZE = { base: 'segs', card: 'segs big', name: 'segs thin' } as const;

export function OperationLine({
    at,
    done,
    label,
    running,
    size = 'base',
    steps,
}: {
    readonly at: number;
    readonly done: string;
    readonly label: string;
    readonly running: number;
    readonly size?: keyof typeof SIZE;
    readonly steps: readonly Step[];
}): ReactElement {
    return (
        <div
            aria-label={label}
            aria-valuemax={steps.length}
            aria-valuemin={0}
            aria-valuenow={at}
            aria-valuetext={steps[at]?.name ?? done}
            className={SIZE[size]}
            role="progressbar"
        >
            {steps.map((step, index) => (
                <i
                    className={index < at ? 'done' : index === at ? 'now' : undefined}
                    key={step.name}
                    style={{ flex: step.usually }}
                    title={step.name}
                >
                    <b
                        style={
                            index === at
                                ? { width: `${Math.max(0, Math.min(1, running)) * 100}%` }
                                : undefined
                        }
                    />
                </i>
            ))}
        </div>
    );
}
