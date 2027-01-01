import { Button as Action } from '@jterrazz/design/web';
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
        <Action
            {...(label === undefined ? {} : { accessibilityLabel: label })}
            className={`btn${WEIGHT[weight]}${small ? ' sm' : ''}`}
            icon={icon}
            isDisabled={disabled}
            onPress={press}
            size={small ? 'sm' : 'md'}
            variant={weight}
        >
            {children}
        </Action>
    );
}
