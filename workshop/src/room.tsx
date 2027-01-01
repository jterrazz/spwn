import type { ReactNode } from 'react';

export function Room({ children, reduceMotion }: { children: ReactNode; reduceMotion: boolean }) {
    return <div data-motion={reduceMotion ? 'reduce' : 'full'}>{children}</div>;
}
