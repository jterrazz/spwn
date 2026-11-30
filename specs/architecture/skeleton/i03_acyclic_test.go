package skeleton_test

var fixturesI03 = []fixture{
	{acyclic, "two bricks that need each other", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] = brick("machine", "living", "needs: [core/kernel/call, core/machine/image]\n")
	}, "a cycle of needs: core/machine/image -> core/machine/machine -> core/machine/image", ""},
}
