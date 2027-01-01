import type { ReactNode } from 'react';

export function CreationPlan({
    label,
    steps,
}: {
    readonly label?: string | undefined;
    readonly steps: readonly {
        readonly id: string;
        readonly title: ReactNode;
        readonly detail?: ReactNode;
        readonly named?: boolean | undefined;
    }[];
}) {
    return (
        <ol
            aria-label={label}
            className={label === undefined ? 'conseq job-steps' : 'conseq job-steps reviewed-after'}
        >
            {steps.map(({ id, title, detail, named }) => (
                <li key={id}>
                    <span>{title}</span>
                    {detail === undefined ? null : <span data-named={named}>{detail}</span>}
                </li>
            ))}
        </ol>
    );
}

export function CommandOption({
    id,
    label,
    description,
    selected,
    icon,
    trailing,
    action,
}: {
    readonly id: string;
    readonly label: string;
    readonly description?: string | undefined;
    readonly selected: boolean;
    readonly icon?: ReactNode;
    readonly trailing?: ReactNode;
    readonly action: { readonly onChoose: () => void } | { readonly reason: string };
}) {
    const blocked = 'reason' in action;
    return (
        <button
            aria-selected={selected}
            className="pi"
            disabled={blocked}
            id={id}
            onClick={blocked ? undefined : action.onChoose}
            role="option"
            tabIndex={-1}
            title={blocked ? action.reason : undefined}
            type="button"
        >
            {icon}
            <span className="l">{label}</span>
            {description === undefined ? null : <span className="k">{description}</span>}
            {selected && !blocked ? trailing : null}
        </button>
    );
}
