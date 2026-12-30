// value: `roomy` answers 0 when the disk of a guest takes more than any closing writes, 4 when it has no room left and 5
// when it is read-only, by the words of its own programs.
export const roomy = String.raw`
roomy() {
    full=$({ LC_ALL=C /usr/bin/head -c 1048576 /dev/zero > /etc/.spwn.room; } 2>&1)
    /bin/rm -f /etc/.spwn.room
    case $full in
        *'No space left'* | *'uota exceeded'*) return 4 ;;
        *'ead-only file'*) return 5 ;;
    esac
}
`;
