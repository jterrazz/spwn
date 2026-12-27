// value: a version as a manager prints one: letters, digits and `.+~:_-`, which a sentence of a plan may hold; and one
// of a cask, whose parts Homebrew joins by commas, as `4.103.0,249122`, a version and its build.
const printed = /^[\w.+~:-]+$/u;
const joined = /^\w[\w.+~:,-]*$/u;

export function isVersion(way: string, at: string): boolean {
    return (way === 'cask' ? joined : printed).test(at);
}

// value: the version a blank guest's manager answers of every name: a version as a manager prints one, which stands in
// the words of a step for the one the real guest's manager answers.
export const unchosen = 'chosen-at-install';
