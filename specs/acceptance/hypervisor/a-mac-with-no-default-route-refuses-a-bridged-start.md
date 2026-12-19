# A Mac with no default route refuses a start onto the network

- Where: a throwaway macOS guest standing for the Mac, its network cut, running the new engine.
- Given: `route -n get default` there says it has no route.
- Do: start a guest asked onto the network.
- Expect: the start is refused with `hypervisor.unbridged`, and no `tart run` was started.
