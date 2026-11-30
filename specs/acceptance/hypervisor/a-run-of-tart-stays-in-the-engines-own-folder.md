# A run of tart stays in the engine's own folder of guests

- Where: the test account of the new engine, never an account of the owner.
- Given: a listing, with sizes and dates, of the account's `~/.tart` before (it may not exist); Spwn Next open.
- Do: create, start, stop and delete one throwaway guest from Spwn Next.
- Expect:
    1. While it lives, its folder is `~/.local/share/spwn-next/vms/vms/<guest>/` (`tart` keeps its guests in a folder `vms` of its home), and nothing of it is anywhere else.
    2. The listing of `~/.tart` after is the listing before, byte for byte.
    3. `ps -E` of each `tart` process the engine started shows TART_HOME set to `~/.local/share/spwn-next/vms`, written whole.
