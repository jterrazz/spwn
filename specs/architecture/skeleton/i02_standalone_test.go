package skeleton_test

var fixturesI02 = []fixture{
	{standalone, "a primitive that needs a primitive", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "outline", "needs: [primitives/board]\n")
	}, "primitives/flow: needs primitives/board, and a brick of primitives needs no brick of it", "A primitive needs another primitive"},
}
