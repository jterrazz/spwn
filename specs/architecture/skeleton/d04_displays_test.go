package skeleton_test

var fixturesD04 = []fixture{
	{displayed, "a display that calls the engine", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "await fetch('/accounts');\n"
	}, "extensions/accounts/display/signins.ts: says fetch: a display never fetches", "A display fetches"},
	{displayed, "a display that imports a face", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "import { displays } from '../../../app/desktop/src/displays.generated';\n"
	}, "primitives/board/display/thread.ts: imports app/desktop/src/displays.generated: a display imports its own files", ""},
	{displayed, "a display that imports a library", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "import { z } from 'zod';\n"
	}, "extensions/accounts/display/signins.ts: imports zod: a display imports its own files", ""},
}
