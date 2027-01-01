export const shapes = {
    house: ['M3 10 12 3 21 10V19Q21 21 19 21H5Q3 21 3 19Z', 'M9 21V14H15V21'],
    pulse: [
        'M3 7Q3 4 6 4H18Q21 4 21 7V17Q21 20 18 20H6Q3 20 3 17Z',
        'M3 12H8L10.5 8L14 16L16 12H21',
    ],
    journal: [
        'M5 5Q5 3 7 3H18Q20 3 20 5V19Q20 21 18 21H7Q5 21 5 19Z',
        'M3 8H7M3 16H7M11 8H16M11 12H15',
    ],
    stack: ['M2 7 12 2 22 7 12 12Z', 'M2 12 12 17 22 12M2 17 12 22 22 17'],
    shelf: ['M3 4H7V20H3ZM11 4H14L20 19 17 20Z', 'M10 6V20'],
    draft: ['M3 5Q3 3 5 3H14L21 10V19Q21 21 19 21H5Q3 21 3 19Z', 'M14 3V10H21M6 13H14M10 9V17'],
    blocks: [
        'M3 4Q3 3 4 3H9Q10 3 10 4V10H3ZM14 14H21V20Q21 21 20 21H14Z',
        'M3 14H10V21H4Q3 21 3 20ZM17.5 3V10M14 6.5H21',
    ],
    device: ['M2 6Q2 4 4 4H20Q22 4 22 6V15Q22 17 20 17H4Q2 17 2 15Z', 'M12 17V21M8 21H16'],
    guest: ['M3 7 12 2 21 7V17L12 22 3 17Z', 'M3 7 12 12 21 7M12 12V22'],
    preferences: [
        'M6 8a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M12 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
        'M2 8H6M12 8H22M2 16H12M18 16H22',
    ],
};
export function Mark({ name }: { name: keyof typeof shapes }) {
    const [base, detail] = shapes[name];
    return (
        <svg
            aria-hidden
            className="sp-mark"
            fill="none"
            height="18"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
            width="18"
        >
            <path d={base} fill="currentColor" fillOpacity=".12" />
            <path d={detail} />
        </svg>
    );
}
