package skeleton_test

var fixturesI02 = []fixture{
	{standalone, "a primitive that needs a primitive", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "outline", "needs: [primitives/board]\n")
	}, "A primitive needs another primitive"},
}
