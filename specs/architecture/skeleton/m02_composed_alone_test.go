package skeleton_test

var fixturesM02 = []fixture{
	{composed, "what the owner touches that imports the bridge", func(f map[string]string) {
		bridge(f)
		f["app/desktop/src/infrastructure/inbound/window/tree.ts"] = "import { engine } from '../../outbound/replaced-engine/engine';\n"
	}, "A part of the desktop names the bridge"},
	{composed, "the application that imports the bridge", func(f map[string]string) {
		bridge(f)
		f["app/desktop/src/application/page/state.ts"] = "import { engine } from '../../infrastructure/outbound/replaced-engine/engine';\n"
	}, ""},
	{composed, "what the owner touches that imports what stands in for the engine", func(f map[string]string) {
		f["app/desktop/src/infrastructure/inbound/window/tree.ts"] = "import { demoEngine } from '../../outbound/demo/demo';\n"
	}, "A part of the desktop names what stands in for the engine"},
	{composed, "the application that imports what stands in for the engine", func(f map[string]string) {
		f["app/desktop/src/application/page/state.ts"] = "import { demoEngine } from '../../infrastructure/outbound/demo/demo';\n"
	}, ""},
	{composed, "a bridge that exports a type of the wire", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] += "export interface Frame { id: string }\n"
	}, "A bridge shows the wire"},
	{composed, "a bridge that passes on what is replaced", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] += "export { frames } from '../../../../../../__legacy__/machines/client';\n"
	}, ""},
	{composed, "a bridge that fills no gateway", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] = "import { client } from '../../../../../../__legacy__/machines/client';\n"
	}, ""},
}
