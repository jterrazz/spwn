import AppKit
import MenuBar
import ServiceManagement
import UserNotifications

// invariant: the stories are the panel's suite: each `<id>.json` holds what the engine answered and which machines are
// invariant: unfolded, and `<id>.drawn` every word the panel draws of it. A story whose drawing differs, a story with no
// invariant: drawing and a drawing with no story each fail the run; `--write` rewrites the drawings instead. Beside
// invariant: them, each placement of the panel under its item fails the run when it hangs anywhere else, each form of
// invariant: the item's mark fails it when it strays from the renders of its SVG at 18 or 16 pt, 1x or 2x, an item
// invariant: that says a number fails it, and so does a story's item whose dressed button holds a title or whose mark
// invariant: is lit otherwise than the item says. A story may name the `last` mark the item showed before it. A launch
// invariant: read at login that macOS did not make at login, or the reverse, fails the run too, and so does a state of
// invariant: the login item read as another. A panel whose buttons are not seen, however much needs you, fails it.

let folder = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("stories")
let writing = CommandLine.arguments.contains("--write")

// value: the moment a story is drawn at; its `flying` reads were asked, and its `answered` ones last answered, the
// value: number of seconds it names before it.
let moment = Date(timeIntervalSince1970: 1_796_000_000)

func heard(_ raw: Any) -> Heard {
    if let words = raw as? [String: Any], words.count == 1 {
        if let at = words["absent"] as? String { return .absent(at) }
        if let why = words["lost"] as? String { return .lost(why) }
    }
    guard let line = try? JSONSerialization.data(withJSONObject: raw) else { return .lost("the story's line is no JSON") }
    return Heard.fromLine(line)
}

func drawing(_ story: URL) throws -> Drawn {
    let raw = try JSONSerialization.jsonObject(with: Data(contentsOf: story)) as? [String: Any] ?? [:]
    let answers = (raw["heard"] as? [String: Any] ?? [:]).mapValues(heard)
    let unfolded = raw["unfolded"] as? [String] ?? []
    let last = (raw["last"] as? String).flatMap(Glyph.Form.init(rawValue:)) ?? .plain
    let before = { (word: String) in
        (raw[word] as? [String: Double] ?? [:]).mapValues { moment.addingTimeInterval(-$0) }
    }
    let seen = Seen(flying: before("flying"), answered: before("answered"), at: moment)
    return Drawn.of(
        name: "Spwn Next", heard: answers, unfolded: unfolded, last: last, zone: TimeZone(identifier: "UTC")!, seen: seen
    )
}

func drawn(_ story: URL) throws -> String {
    try drawing(story).written().joined(separator: "\n") + "\n"
}

// Given - the saved engine replies and their reviewed drawings
let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
let stories = names.filter { $0.hasSuffix(".json") }.sorted()
var failed = 0

// Then - every drawing has a corresponding story
for name in names.filter({ $0.hasSuffix(".drawn") }) where !stories.contains(name.replacingOccurrences(of: ".drawn", with: ".json")) {
    print("FAIL \(name): a drawing with no story")
    failed += 1
}
for name in stories {
    // Given - a story and the expected text beside it
    let story = folder.appendingPathComponent(name)
    let golden = story.deletingPathExtension().appendingPathExtension("drawn")

    // When - the panel draws the reply at the fixed time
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

    // Then - every word of the item and panel matches the saved drawing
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

// Given - a notched display with the status item visible, hidden or awaiting placement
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
    // When - the menu opens under the item
    let hung = Hanging.frame(item: item, screen: screen, visible: visible, bar: 24, size: size)

    // Then - the entire panel occupies the expected screen rectangle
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

func rendered(_ image: NSImage, side: CGFloat, pixels: Int) -> NSBitmapImageRep? {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8, samplesPerPixel: 4,
        hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    ) else { return nil }
    rep.size = NSSize(width: side, height: side)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    image.draw(in: NSRect(x: 0, y: 0, width: side, height: side))
    NSGraphicsContext.restoreGraphicsState()
    return rep
}

func drawnGlyph(_ form: Glyph.Form, side: CGFloat, pixels: Int, phase: Int = 0) -> NSBitmapImageRep? {
    rendered(Glyph.image(form, side: side, phase: phase, label: "Spwn Next"), side: side, pixels: pixels)
}

// Given - the four marks rendered at 18 pt and 16 pt, at both pixel densities
let suffixes: [Glyph.Form: String] = [.plain: "", .need: "-need", .wave: "-wave", .slashed: "-slashed"]
var marks: [(String, Glyph.Form, CGFloat, Int)] = []
if Set(Glyph.Form.allCases) != Set(suffixes.keys) || Glyph.side != 18 || Glyph.panel != 16 {
    print("FAIL marks: expected the four forms at 18 and 16 pt")
    failed += 1
}
for form in Glyph.Form.allCases {
    for side in [Glyph.side, Glyph.panel] {
        let base = "glyph\(suffixes[form] ?? "?")\(side == Glyph.side ? "" : "-\(Int(side))")"
        marks.append(("\(base).png", form, side, Int(side)))
        marks.append(("\(base)@2x.png", form, side, Int(side) * 2))
    }
}
for (file, form, side, pixels) in marks {
    // When - the status item draws its template
    let image = Glyph.image(form, side: side, label: "Spwn Next")

    // Then - its size and every alpha value agree with the reference within the rendering tolerance
    guard image.isTemplate, image.size == NSSize(width: side, height: side) else {
        print("FAIL mark \(file): the item's mark is no \(Int(side)) pt template")
        failed += 1
        continue
    }
    guard let data = try? Data(contentsOf: icons.appendingPathComponent(file)), let expected = NSBitmapImageRep(data: data),
          expected.pixelsWide == pixels, expected.pixelsHigh == pixels, let drawnRep = drawnGlyph(form, side: side, pixels: pixels)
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

MainActor.assumeIsolated {
    // Given - two channels using the same mark
    for form in Glyph.Form.allCases {
        // When - both templates are rendered at double resolution
        let first = Glyph.image(form, label: "Spwn")
        let other = Glyph.image(form, next: true, label: "Spwn Next")

        // Then - the outline of Spwn Next is visible and uses less ink than the solid mark
        guard let one = rendered(first, side: Glyph.side, pixels: 36).map(alphas),
              let two = rendered(other, side: Glyph.side, pixels: 36).map(alphas)
        else {
            print("FAIL channel \(form.rawValue): no mark is drawn")
            failed += 1
            continue
        }
        let apart = Double(two.reduce(0, +)) / Double(one.reduce(0, +))
        if other.isTemplate, apart < 0.8, apart > 0.3 {
            print("ok channel \(form.rawValue): \(String(format: "%.2f", apart)) of the first's ink")
        } else {
            print("FAIL channel \(form.rawValue): \(String(format: "%.2f", apart)) of the first's ink")
            failed += 1
        }
    }
}

// Given - both application names with no engine answers
let channels = [("Spwn", false), ("Spwn Next", true)]

// Then - the status item still distinguishes the two channels
for (name, expected) in channels where
    Drawn.of(name: name, heard: [:], unfolded: []).item.next != expected
{
    print("FAIL channel \(name): its item is drawn as the other channel's")
    failed += 1
}

// Given - a notice about web and one from a build that supplied no context
let web: [AnyHashable: Any] = ["kind": "need", "machine": "web"]
let ends: [(String, String, [AnyHashable: Any], String?)] = [
    ("a click", UNNotificationDefaultActionIdentifier, web, "need web"),
    ("a click on one of an earlier build", UNNotificationDefaultActionIdentifier, [:], " "),
    ("a dismissal", UNNotificationDismissActionIdentifier, web, nil),
]
for (name, action, held, expected) in ends {
    // When - the owner clicks or dismisses the notice
    let about = Notices.about(action: action, held).map { "\($0.kind) \($0.machine)" }

    // Then - only a click opens the requested destination or the fallback for an old notice
    if about == expected {
        print("ok notice: \(name)")
    } else {
        print("FAIL notice: \(name): it speaks of \(about ?? "nothing")")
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

// Given - an open, a reopen, a service launch and a missing Apple event
let launches: [(String, NSAppleEventDescriptor?, Bool)] = [
    ("an open at login", opening(AEEventID(kAEOpenApplication), said: OSType(keyAELaunchedAsLogInItem)), true),
    ("an open by hand", opening(AEEventID(kAEOpenApplication), said: nil), false),
    ("an open as a service", opening(AEEventID(kAEOpenApplication), said: OSType(keyAELaunchedAsServiceItem)), false),
    ("a reopen said at login", opening(AEEventID(kAEReopenApplication), said: OSType(keyAELaunchedAsLogInItem)), false),
    ("no event", nil, false),
]
for (name, event, expected) in launches {
    // When - the app inspects the event
    let read = Login.atLogin(event)

    // Then - only a fresh launch as a login item counts as automatic
    if read == expected {
        print("ok launch: \(name)")
    } else {
        print("FAIL launch: \(name): expected \(expected), read \(read)")
        failed += 1
    }
}

// Given - every state reported for the login item by macOS
let statuses: [(String, SMAppService.Status, Int32)] = [
    ("enabled", .enabled, 0),
    ("not registered", .notRegistered, 1),
    ("never registered, said not found", .notFound, 1),
    ("held for approval", .requiresApproval, 2),
]
for (name, status, expected) in statuses {
    // When - the native bridge encodes the status
    let read = Login.said(status)

    // Then - the window can distinguish an active item from one awaiting approval
    if read == expected {
        print("ok status: \(name)")
    } else {
        print("FAIL status: \(name): expected \(expected), read \(read)")
        failed += 1
    }
}

// Given - the three dots of the running operation indicator
let phases = 3
var waves = 0

// When - the mark is rendered once for each phase
let frames = (0..<phases).map { phase in
    drawnGlyph(.wave, side: Glyph.side, pixels: 36, phase: phase).map(alphas)
}

// Then - every phase is visible and distinct with the same amount of ink
if Glyph.phases != phases {
    print("FAIL wave: expected three phases, got \(Glyph.phases)")
    failed += 1
}
if let first = frames[0], first.contains(where: { $0 > 0 }) {
    waves = 1
    var seen = [first]
    for phase in 1..<phases {
        guard let next = frames[phase] else {
            print("FAIL wave phase \(phase): no mark is drawn")
            failed += 1
            continue
        }
        waves += 1
        let ink = Double(next.reduce(0, +)) / Double(first.reduce(0, +))
        if seen.contains(next) || abs(ink - 1) > 0.01 {
            print("FAIL wave phase \(phase): it repeats another phase or changes the ink (\(String(format: "%.3f", ink)))")
            failed += 1
        } else {
            print("ok wave phase \(phase): ink \(String(format: "%.3f", ink))")
        }
        seen.append(next)
    }
} else {
    print("FAIL wave phase 0: no visible mark")
    failed += 1
}

// Given - every recorded status item
var numbered = 0
for name in stories {
    guard let line = (try? drawn(folder.appendingPathComponent(name)))?.split(separator: "\n").first else {
        print("FAIL \(name): no status item text")
        failed += 1
        continue
    }

    // Then - the item describes the state without displaying a number
    if line.contains(where: \.isNumber) {
        print("FAIL \(name): the item says a number: \(line)")
        numbered += 1
    }
}
failed += numbered

// Given - a button with a stale title for every saved story
var dressed = 0
MainActor.assumeIsolated {
    for name in stories {
        guard let item = (try? drawing(folder.appendingPathComponent(name)))?.item else {
            print("FAIL \(name): no item to dress")
            failed += 1
            continue
        }
        dressed += 1
        let button = NSButton(frame: NSRect(x: 0, y: 0, width: 34, height: 22))
        button.title = "Spwn Next"

        // When - the host dresses the button with the current item
        item.dress(button)

        // Then - a visible template at the expected brightness replaces the title
        if !button.title.isEmpty || button.attributedTitle.length > 0 {
            print("FAIL \(name): the item's button says \"\(button.title)\"")
            failed += 1
            continue
        }
        guard let image = button.image, image.isTemplate,
              let rep = rendered(image, side: Glyph.side, pixels: Int(Glyph.side) * 2)
        else {
            print("FAIL \(name): the item's button carries no template mark")
            failed += 1
            continue
        }
        let ink = alphas(rep).max() ?? 0
        let lit = item.dimmed ? ink > 0 && ink <= Int((Glyph.dimmed * 255).rounded()) + 2 : ink >= 250
        if lit {
            print("ok dressed \(name): \(item.dimmed ? "dimmed" : "lit"), ink \(ink)")
        } else {
            print("FAIL \(name): the item's mark is \(item.dimmed ? "dimmed" : "lit") and its ink reaches \(ink)")
            failed += 1
        }
    }
}

final class Unanswering: NSObject, NSApplicationDelegate {}
final class Answering: NSObject, NSApplicationDelegate {
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply { .terminateNow }
}
var quits = 0
var heard: NSAppleEventDescriptor?
var replies: [Bool] = []
Quitting.replied = { replies.append($0) }
MainActor.assumeIsolated {
    // Given - a delegate without its own answer and one that would quit immediately
    let delegates: [(String, NSObject.Type)] = [
        ("a delegate with no answer", Unanswering.self),
        ("a delegate that quit at once", Answering.self),
    ]
    for (name, type) in delegates {
        // When - macOS asks each delegate to quit
        let asked = Quitting.ask(on: type, heard: { heard }) { quits += 1 }
        let before = quits
        let reply = (type.init() as? NSApplicationDelegate)?.applicationShouldTerminate?(NSApplication.shared)
        let answered = Quitting.answer(true)

        // Then - each consults the app exactly once and waits for the decision
        if asked && reply == .terminateLater && quits == before + 1 && answered {
            print("ok quit asked first: \(name)")
        } else {
            print("FAIL quit asked first: \(name): installed \(asked), answered \(String(describing: reply?.rawValue)), handed \(quits - before)")
            failed += 1
        }
    }
}

// value: -1 and 0 are kAutoGenerateReturnID and kAnyTransactionID of the Apple Event Manager.
func quitFor(_ reason: String?) -> NSAppleEventDescriptor {
    let event = NSAppleEventDescriptor(
        eventClass: Quitting.code("aevt"), eventID: Quitting.code("quit"), targetDescriptor: nil,
        returnID: -1, transactionID: 0)
    if let reason {
        event.setAttribute(NSAppleEventDescriptor(enumCode: Quitting.code(reason)), forKeyword: Quitting.code("why?"))
    }
    return event
}
var systemQuits = 0
MainActor.assumeIsolated {
    // Given - restart, logout, shutdown and ordinary quit events
    let reasons: [(String, String?, NSApplication.TerminateReply)] = [
        ("a restart", "rest", .terminateNow),
        ("a restart asked from the menu", "rrst", .terminateNow),
        ("a logout", "logo", .terminateNow),
        ("a logout confirmed", "rlgo", .terminateNow),
        ("a shutdown", "shut", .terminateNow),
        ("a shutdown asked from the menu", "rsdn", .terminateNow),
        ("a quit with no reason", nil, .terminateLater),
        ("a quit with another reason", "abcd", .terminateLater),
    ]
    for (name, reason, expected) in reasons {
        heard = quitFor(reason)
        let before = quits

        // When - the delegate answers a request to terminate
        let reply = (Unanswering() as NSApplicationDelegate).applicationShouldTerminate?(NSApplication.shared)
        let handed = quits - before
        let waited = Quitting.answer(false)

        // Then - only an ordinary quit waits for the app to decide
        if reply == expected && handed == (expected == .terminateNow ? 0 : 1) && waited == (expected == .terminateLater) {
            print("ok system quit: \(name) answered \(expected == .terminateNow ? "now" : "later, asked first")")
            systemQuits += 1
        } else {
            print("FAIL system quit: \(name): answered \(String(describing: reply?.rawValue)), handed \(handed)")
            failed += 1
        }
    }
    heard = nil
}

MainActor.assumeIsolated {
    // Given - a delegate with no pending request
    replies = []

    // When - it receives a stray reply and two quit requests, one with a repeated reply
    let none = Quitting.answer(true)
    _ = (Unanswering() as NSApplicationDelegate).applicationShouldTerminate?(NSApplication.shared)
    let first = Quitting.answer(true)
    let again = Quitting.answer(false)
    _ = (Unanswering() as NSApplicationDelegate).applicationShouldTerminate?(NSApplication.shared)
    let stay = Quitting.answer(false)

    // Then - the app accepts only the first decision for each request, quit then stay
    if !none && first && !again && stay && replies == [true, false] {
        print("ok a quit asked is answered once, as decided")
    } else {
        print("FAIL a quit asked is answered once: none \(none), first \(first), again \(again), stay \(stay), replies \(replies)")
        failed += 1
    }
}

// Given - a manual clock, a prompt status reply and slow reads of needs and overview
var clock = moment
var asked: [String] = []
var held: [String: [(Heard) -> Void]] = [:]
let open = Heard.fromLine(Data(#"{"answer":{"open":true,"pid":4120,"since":"2026-11-30T09:12:31Z","socket":"/s"}}"#.utf8))
let listed = Heard.fromLine(Data(#"{"answer":{"needs":[],"counts":[{"machine":"dev","needs":0}]}}"#.utf8))
let flights = Flights(asking: { call, input, answered in
    let key = Call.key(call, machine: input["machine"])
    asked.append(key)
    if call == Call.status {
        answered(open)
    } else {
        held[key, default: []].append(answered)
    }
}, clock: { clock })
func tick(at seconds: TimeInterval, owing: Bool = false) {
    clock = moment.addingTimeInterval(seconds)
    flights.refresh(unfolded: ["dev"], owing: owing)
}
func answer(_ key: String, _ heard: Heard, at seconds: TimeInterval) {
    clock = moment.addingTimeInterval(seconds)
    guard let waiting = held[key], !waiting.isEmpty else { return }
    held[key]?.removeFirst()(heard)
}
func panel(at seconds: TimeInterval) -> [String] {
    clock = moment.addingTimeInterval(seconds)
    let zone = TimeZone(identifier: "UTC")!
    return Drawn.of(name: "Spwn Next", heard: flights.heard, unfolded: ["dev"], zone: zone, seen: flights.seen).written()
}
func asks(_ key: String) -> Int {
    asked.filter { $0 == key }.count
}
var ticks: [(String, Bool)] = []

// When - the menu polls for two minutes without receiving either slow reply
for at in stride(from: 0.0, through: 120, by: 30) {
    tick(at: at)
}
let first = panel(at: 125)

// Then - the menu shows the age of the pending read and continues polling only the status
ticks.append(("five ticks over a read of 125 s ask it once and the status five times", asks(Call.needs) == 1
    && asks("overview.read dev") == 1 && asks(Call.status) == 5))
ticks.append(("a first read in flight is said read, with its age, and the engine never stopped", first == [
    #"item: spwn.ghost · "Spwn Next: reading what needs you""#,
    "header: Spwn Next is open · since 09:12",
    "notice: Reading what needs you…: asked 2 min ago",
    "footer: Open Spwn Next, Quit Spwn Next",
] && !first.contains { $0.contains("stopped") }))

// Given - a list of needs and a failed overview arrive after the initial wait
answer(Call.needs, listed, at: 130)
answer("overview.read dev", .lost("the engine wrote no line for 120 s"), at: 131)

// When - the next two polls start a fresh read
tick(at: 150)
tick(at: 180)
let again = panel(at: 275)

// Then - the panel retains the previous answer and its age while the new requests are pending
ticks.append(("a read that ended is asked at the next tick, and once", asks(Call.needs) == 2 && asks("overview.read dev") == 2))
ticks.append(("the answer before a read in flight stays drawn, with its age", again == [
    #"item: spwn.ghost · "Spwn Next: nothing needs you""#,
    "header: Spwn Next is open · since 09:12",
    "notice: Reading what needs you…: its last answer is 2 min old",
    "machines:",
    "  v dev · nothing needs you",
    "    Reading its overview",
    "footer: Open Spwn Next, Quit Spwn Next",
]))

// Given - a read is still pending when two actions request a refresh
tick(at: 280, owing: true)
tick(at: 290, owing: true)
let owing = asks(Call.needs)

// When - that read completes and the follow-up answer arrives
answer(Call.needs, listed, at: 300)
let owed = asks(Call.needs)
answer(Call.needs, listed, at: 310)

// Then - the two actions trigger one additional read
ticks.append(("an act owes one read more, asked once the read in flight ends", owing == 2 && owed == 3 && asks(Call.needs) == 3))
for (name, passed) in ticks {
    if passed {
        print("ok tick: \(name)")
    } else {
        print("FAIL tick: \(name): asked \(asked), drawn \(first) then \(again)")
        failed += 1
    }
}

failed += choices()

MainActor.assumeIsolated { failed += folding() }

print("\(stories.count) stories, \(dressed) dressed, \(placements.count) placements, \(marks.count) marks, \(waves) wave phases, \(launches.count) launches, \(statuses.count) statuses, \(quits) quits asked, \(systemQuits) system quits, \(failed) failed")
exit(stories.isEmpty || failed > 0 ? 1 : 0)
