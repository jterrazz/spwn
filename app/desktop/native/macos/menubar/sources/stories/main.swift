import AppKit
import MenuBar
import ServiceManagement

// invariant: the stories are the panel's suite: each `<id>.json` holds what the engine answered and which machines are
// invariant: unfolded, and `<id>.drawn` every word the panel draws of it. A story whose drawing differs, a story with no
// invariant: drawing and a drawing with no story each fail the run; `--write` rewrites the drawings instead. Beside
// invariant: them, each placement of the panel under its item fails the run when it hangs anywhere else, and the item's
// invariant: mark fails it when it strays from the renders of its SVG at 1x or 2x; a launch read at login that macOS did
// invariant: not make at login, or the reverse, fails it too, and so does a state of the login item read as another.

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

// value: how far the item's mark may stray from the SVG's render, in alpha out of 255: no pixel past `worst`, and
// value: the mean under `mean`, the room two rasterizers' edges take and no misdrawn stroke, lean or eye leaves.
let worst = 48
let mean = 2.5
let icons = folder.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("icons")

func alphas(_ rep: NSBitmapImageRep) -> [Int] {
    var values: [Int] = []
    for y in 0..<rep.pixelsHigh {
        for x in 0..<rep.pixelsWide {
            values.append(Int(((rep.colorAt(x: x, y: y)?.alphaComponent ?? 0) * 255).rounded()))
        }
    }
    return values
}

func drawnGlyph(_ pixels: Int) -> NSBitmapImageRep? {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8, samplesPerPixel: 4,
        hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    ) else { return nil }
    rep.size = NSSize(width: Glyph.side, height: Glyph.side)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    Glyph.image(label: "Spwn Next").draw(in: NSRect(x: 0, y: 0, width: Glyph.side, height: Glyph.side))
    NSGraphicsContext.restoreGraphicsState()
    return rep
}

let marks: [(String, Int)] = [("glyph.png", 18), ("glyph@2x.png", 36)]
for (file, pixels) in marks {
    let image = Glyph.image(label: "Spwn Next")
    guard image.isTemplate, image.size == NSSize(width: 18, height: 18) else {
        print("FAIL mark \(file): the item's mark is no 18 pt template")
        failed += 1
        continue
    }
    guard let data = try? Data(contentsOf: icons.appendingPathComponent(file)), let expected = NSBitmapImageRep(data: data),
          expected.pixelsWide == pixels, let drawnRep = drawnGlyph(pixels)
    else {
        print("FAIL mark \(file): no render of \(pixels) px to hold the mark to")
        failed += 1
        continue
    }
    let differences = zip(alphas(expected), alphas(drawnRep)).map { abs($0 - $1) }
    let largest = differences.max() ?? 0
    let average = Double(differences.reduce(0, +)) / Double(differences.count)
    if largest <= worst && average <= mean {
        print("ok mark \(file): largest \(largest), mean \(String(format: "%.2f", average))")
    } else {
        print("FAIL mark \(file): largest \(largest) (at most \(worst)), mean \(String(format: "%.2f", average)) (at most \(mean))")
        failed += 1
    }
}

// value: the events that may open the app, each with whether it is a launch macOS made at login.
func opening(_ id: AEEventID, said: OSType?) -> NSAppleEventDescriptor {
    let event = NSAppleEventDescriptor(
        eventClass: kCoreEventClass, eventID: id, targetDescriptor: nil,
        returnID: AEReturnID(kAutoGenerateReturnID), transactionID: AETransactionID(kAnyTransactionID)
    )
    if let said {
        event.setParam(NSAppleEventDescriptor(enumCode: said), forKeyword: keyAEPropData)
    }
    return event
}

let launches: [(String, NSAppleEventDescriptor?, Bool)] = [
    ("an open at login", opening(AEEventID(kAEOpenApplication), said: OSType(keyAELaunchedAsLogInItem)), true),
    ("an open by hand", opening(AEEventID(kAEOpenApplication), said: nil), false),
    ("an open as a service", opening(AEEventID(kAEOpenApplication), said: OSType(keyAELaunchedAsServiceItem)), false),
    ("a reopen said at login", opening(AEEventID(kAEReopenApplication), said: OSType(keyAELaunchedAsLogInItem)), false),
    ("no event", nil, false),
]
for (name, event, expected) in launches {
    let read = Login.atLogin(event)
    if read == expected {
        print("ok launch: \(name)")
    } else {
        print("FAIL launch: \(name): expected \(expected), read \(read)")
        failed += 1
    }
}

// value: what macOS answers for the app's own login item, each with the code the process reads; macOS 26 says an app
// value: it never registered, or one turned off, not found (MB-M7's VM proof), and the owner may still turn that one on.
let statuses: [(String, SMAppService.Status, Int32)] = [
    ("enabled", .enabled, 0),
    ("not registered", .notRegistered, 1),
    ("never registered, said not found", .notFound, 1),
    ("held for approval", .requiresApproval, 2),
]
for (name, status, expected) in statuses {
    let read = Login.said(status)
    if read == expected {
        print("ok status: \(name)")
    } else {
        print("FAIL status: \(name): expected \(expected), read \(read)")
        failed += 1
    }
}

print("\(stories.count) stories, \(placements.count) placements, \(marks.count) marks, \(launches.count) launches, \(statuses.count) statuses, \(failed) failed")
exit(stories.isEmpty || failed > 0 ? 1 : 0)
