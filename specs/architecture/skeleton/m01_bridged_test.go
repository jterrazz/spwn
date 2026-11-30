package skeleton_test

var fixturesM01 = []fixture{
	{bridged, "the window that imports what is replaced", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { client } from '../../../__legacy__/machines/client';\n"
	}, "app/desktop/src/window.ts: imports __legacy__/machines/client: what is replaced is reached through a bridge of the table alone", "The window imports what is replaced"},
	{bridged, "the package of the API that imports what is replaced", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "export { page } from '../../../../__legacy__/machines/page';\n"
	}, "core/extension/package/src/index.ts: imports __legacy__/machines/page: what is replaced is reached through a bridge of the table alone", ""},
	{bridged, "a bridge that reaches nothing replaced any more", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] = "import type { Engine } from '../../../application/gateway/engine';\n"
	}, bridgePath + ": listed as a bridge to delete at the swap, and reaches nothing replaced: its line leaves the table", ""},
}
