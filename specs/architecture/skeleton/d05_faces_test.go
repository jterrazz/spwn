package skeleton_test

import (
	"strings"
)

var fixturesD05 = []fixture{
	{faces, "the window that imports a domain", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { rule } from '../../../primitives/spec/package/src/internal/domain/rule';\n"
	}, "app/desktop/src/window.ts: imports primitives/spec/package/src/internal/domain/rule: a face holds no rule", ""},
	{faces, "a fourth face of the program", func(f map[string]string) {
		f["app/program.yaml"] = strings.Replace(f["app/program.yaml"], "faces: [cli, desktop]", "faces: [cli, desktop, menubar]", 1)
		f["app/menubar/README.md"] = outlined("menubar", "It is menubar.")
		f["app/menubar/face.yaml"] = hostOf("menubar", "outline")
	}, "app/menubar: a program has three faces, cli, engine, desktop: the window, the Guide and the menu bar are parts of the desktop", ""},
	{faces, "a face that holds a domain", func(f map[string]string) {
		f["app/desktop/src/domain/rule.ts"] = "export const rule = 1;\n"
	}, "app/desktop/src/domain/rule.ts: a face holds no rule, so it holds no `domain/`", ""},
	{faces, "the window that imports a library", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { z } from 'zod';\n"
	}, "app/desktop/src/window.ts: imports zod: a face holds no rule", ""},
	{faces, "the application of the desktop that imports the shell", func(f map[string]string) {
		f["app/desktop/src/application/navigation/route.ts"] = "import { invoke } from '@tauri-apps/api/core';\n"
	}, "app/desktop/src/application/navigation/route.ts: imports @tauri-apps/api/core: the API of the shell is imported by `infrastructure/` and the composition alone", "The application of the desktop knows its shell"},
	{faces, "the application of the desktop that imports the renderer", func(f map[string]string) {
		f["app/desktop/src/application/page/state.ts"] = "import { useState } from 'react';\n"
	}, "app/desktop/src/application/page/state.ts: imports react: a page is drawn in `infrastructure/inbound` alone", "The application of the desktop draws"},
	{faces, "an adapter that reaches out and draws", func(f map[string]string) {
		f["app/desktop/src/infrastructure/outbound/shell/macos.ts"] = "import { createRoot } from 'react-dom/client';\n"
	}, "app/desktop/src/infrastructure/outbound/shell/macos.ts: imports react-dom/client: a page is drawn in `infrastructure/inbound` alone", ""},
	{faces, "a test library outside a test", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { render } from '@jterrazz/test';\n"
	}, "app/desktop/src/window.ts: imports @jterrazz/test: a face holds no rule", ""},
}
