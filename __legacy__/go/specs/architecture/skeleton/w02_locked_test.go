package skeleton_test

var fixturesW02 = []fixture{
	{"a lock is released by defer", "a lock released by hand", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/held.go"] = "package files\n\nfunc read() {\n\tmu.Lock()\n\tcount++\n\tmu.Unlock()\n}\n"
	}, ""},
	{"a lock is released by defer", "a read lock whose deferred release is another lock's", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/read.go"] = "package files\n\nfunc peek() {\n\tmu.RLock()\n\tdefer other.RUnlock()\n}\n"
	}, ""},
}
