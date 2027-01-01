export const url = () => new URLSearchParams(location.hash.slice(1));
export const destination = (id: string) => {
    const u = url();
    u.set('id', id);
    u.delete('state');
    location.hash = u.toString();
};
