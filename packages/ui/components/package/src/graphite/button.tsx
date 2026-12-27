import type { ReactElement, ReactNode } from 'react';

export type Weight = 'danger' | 'primary' | 'quiet' | 'secondary';

const WEIGHT: Record<Weight, string> = {
    danger: ' dng',
    primary: ' pri',
    quiet: ' ghost',
    secondary: '',
};

export function Button({
    children,
    disabled = false,
    icon,
    label,
    press,
    small = false,
    weight = 'secondary',
}: {
    readonly children: ReactNode;
    readonly disabled?: boolean;
    readonly icon?: ReactNode;
    readonly label?: string | undefined;
    readonly press: () => void;
    readonly small?: boolean;
    readonly weight?: Weight;
}): ReactElement {
    return (
        <button
            aria-label={label}
            className={`btn${WEIGHT[weight]}${small ? ' sm' : ''}`}
            disabled={disabled}
            onClick={press}
            type="button"
        >
            {icon}
            {children}
        </button>
    );
}
