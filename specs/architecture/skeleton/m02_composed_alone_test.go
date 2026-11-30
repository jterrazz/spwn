package skeleton_test

var fixturesM02 = []fixture{
	{composed, "what the owner touches that imports the bridge", func(f map[string]string) {
		bridge(f)
		f["app/desktop/src/infrastructure/inbound/window/tree.ts"] = "import { engine } from '../../outbound/replaced-engine/engine';\n"
	}, "app/desktop/src/infrastructure/inbound/window/tree.ts: imports " + bridgePath + "/engine: a bridge is named by the composition alone", "A part of the desktop names the bridge"},
	{composed, "the application that imports the bridge", func(f map[string]string) {
		bridge(f)
		f["app/desktop/src/application/page/state.ts"] = "import { engine } from '../../infrastructure/outbound/replaced-engine/engine';\n"
	}, "app/desktop/src/application/page/state.ts: imports " + bridgePath + "/engine: a bridge is named by the composition alone", ""},
	{composed, "a bridge that exports a type of the wire", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] += "export interface Frame { id: string }\n"
	}, bridgePath + "/engine.ts: exports interface Frame: a bridge fills a gateway of the application and exports no type of the wire", "A bridge shows the wire"},
	{composed, "a bridge that passes on what is replaced", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] += "export { frames } from '../../../../../../__legacy__/machines/client';\n"
	}, bridgePath + "/engine.ts: exports from another file: a bridge fills a gateway of the application and exports no type of the wire", ""},
	{composed, "a bridge that fills no gateway", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] = "import { client } from '../../../../../../__legacy__/machines/client';\n"
	}, bridgePath + ": fills no gateway: a bridge is an adapter of what `application/gateway` declares", ""},
}
