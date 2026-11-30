import Foundation
import MenuBar

// invariant: the stories are the panel's suite: each `<id>.json` holds what the engine answered and which machines are
// invariant: unfolded, and `<id>.drawn` every word the panel draws of it. A story whose drawing differs, a story with no
// invariant: drawing and a drawing with no story each fail the run; `--write` rewrites the drawings instead. Beside
// invariant: them, each placement of the panel under its item fails the run when it hangs anywhere else.

let folder = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("stories")
let writing = CommandLine.arguments.contains("--write")

func heard(_ raw: Any) -> Heard {
    if let words = raw as? [String: Any], words.count == 1 {
        if let at = words["absent"] as? String { return .absent(at) }
        if let why = words["lost"] as? String { return .lost(why) }
    }
    guard let line = try? JSONSerialization.data(withJSONObject: raw) else { return .lost("the story's line is no JSON") }
    return Heard.fromLine(line)
}

func drawn(_ story: URL) throws -> String {
    let raw = try JSONSerialization.jsonObject(with: Data(contentsOf: story)) as? [String: Any] ?? [:]
    let answers = (raw["heard"] as? [String: Any] ?? [:]).mapValues(heard)
    let unfolded = raw["unfolded"] as? [String] ?? []
    let drawing = Drawn.of(name: "Spwn Next", heard: answers, unfolded: unfolded, zone: TimeZone(identifier: "UTC")!)
    return drawing.written().joined(separator: "\n") + "\n"
}

let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
let stories = names.filter { $0.hasSuffix(".json") }.sorted()
var failed = 0
for name in names.filter({ $0.hasSuffix(".drawn") }) where !stories.contains(name.replacingOccurrences(of: ".drawn", with: ".json")) {
    print("FAIL \(name): a drawing with no story")
    failed += 1
}
for name in stories {
    let story = folder.appendingPathComponent(name)
    let golden = story.deletingPathExtension().appendingPathExtension("drawn")
    let drawing: String
    do {
        drawing = try drawn(story)
    } catch {
        print("FAIL \(name): \(error)")
        failed += 1
        continue
    }
    if writing {
        try drawing.write(to: golden, atomically: true, encoding: .utf8)
        print("wrote \(golden.lastPathComponent)")
        continue
    }
    guard let expected = try? String(contentsOf: golden, encoding: .utf8) else {
        print("FAIL \(name): no drawing")
        failed += 1
        continue
    }
    if expected == drawing {
        print("ok \(name)")
    } else {
        print("FAIL \(name)\n--- expected\n\(expected)--- drawn\n\(drawing)")
        failed += 1
    }
}
// value: where the panel hangs, on a 2064 x 1336 pt screen whose bar is 54 pt tall (a notched MacBook's, its menu bar
// value: enlarged), for an item the bar placed, one it has not placed yet, and one it hides past the notch.
let screen = NSRect(x: 0, y: 0, width: 2064, height: 1336)
let under = NSRect(x: 0, y: 0, width: 2064, height: 1282)
let size = NSSize(width: 340, height: 250)
let placements: [(String, NSRect, NSRect, NSRect)] = [
    ("an item shorter than a tall bar", NSRect(x: 1588, y: 1294, width: 32, height: 30), under, NSRect(x: 1280, y: 1027, width: 340, height: 250)),
    ("an item as tall as the bar", NSRect(x: 1588, y: 1282, width: 32, height: 54), under, NSRect(x: 1280, y: 1027, width: 340, height: 250)),
    ("an item not placed yet", NSRect(x: 0, y: 0, width: 32, height: 22), under, NSRect(x: 1716, y: 1027, width: 340, height: 250)),
    ("an item past the notch", NSRect(x: -40, y: 1294, width: 32, height: 30), under, NSRect(x: 1716, y: 1027, width: 340, height: 250)),
    ("an item near the left end", NSRect(x: 100, y: 1294, width: 32, height: 30), under, NSRect(x: 8, y: 1027, width: 340, height: 250)),
    ("an item in a hidden bar", NSRect(x: 1588, y: 1312, width: 32, height: 24), screen, NSRect(x: 1280, y: 1057, width: 340, height: 250)),
]
for (name, item, visible, expected) in placements {
    let hung = Hanging.frame(item: item, screen: screen, visible: visible, bar: 24, size: size)
    if hung == expected {
        print("ok hanging: \(name)")
    } else {
        print("FAIL hanging: \(name): expected \(expected), hung \(hung)")
        failed += 1
    }
}

print("\(stories.count) stories, \(placements.count) placements, \(failed) failed")
exit(stories.isEmpty || failed > 0 ? 1 : 0)
