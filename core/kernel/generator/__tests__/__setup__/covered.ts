import type { Place } from './places.ts';

// value: the name of every key and of every word of a closed list a place takes, below the path given.
export function namesOf(place: Place, at = ''): readonly string[] {
    switch (place.form) {
        case 'either': {
            return place.of.flatMap((one) => namesOf(one, at));
        }
        case 'keys': {
            return place.keys.flatMap((one) => [
                `${at}.${one.key}`,
                ...namesOf(one.place, `${at}.${one.key}`),
            ]);
        }
        case 'list':
        case 'map': {
            return namesOf(place.of, at);
        }
        case 'words': {
            return place.words.map((word) => `${at}=${String(word)}`);
        }
        default: {
            return [];
        }
    }
}

// value: the keys and the words of a closed list a value writes, by the same names.
export function writtenIn(place: Place, value: unknown, at = ''): readonly string[] {
    switch (place.form) {
        case 'either': {
            return place.of.flatMap((one) => writtenIn(one, value, at));
        }
        case 'keys': {
            return place.keys.flatMap((one) => {
                const [here, held] = [`${at}.${one.key}`, heldIn(value)];
                return Object.hasOwn(held, one.key)
                    ? [here, ...writtenIn(one.place, Reflect.get(held, one.key), here)]
                    : [];
            });
        }
        case 'list': {
            const items: readonly unknown[] = Array.isArray(value) ? value : [];
            return items.flatMap((one) => writtenIn(place.of, one, at));
        }
        case 'map': {
            return Object.values(heldIn(value)).flatMap((one) => writtenIn(place.of, one, at));
        }
        case 'words': {
            return place.words.includes(value) ? [`${at}=${String(value)}`] : [];
        }
        default: {
            return [];
        }
    }
}

function heldIn(value: unknown): object {
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}
