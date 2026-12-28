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

// value: each form's renders, named as `build-icons.sh` writes them: `glyph<form>[-16][@2x].png`.
let suffixes: [Glyph.Form: String] = [.plain: "", .need: "-need", .wave: "-wave", .slashed: "-slashed"]
var marks: [(String, Glyph.Form, CGFloat, Int)] = []
for form in Glyph.Form.allCases {
    for side in [Glyph.side, Glyph.panel] {
        let base = "glyph\(suffixes[form] ?? "?")\(side == Glyph.side ? "" : "-\(Int(side))")"
        marks.append(("\(base).png", form, side, Int(side)))
        marks.append(("\(base)@2x.png", form, side, Int(side) * 2))
    }
}
for (file, form, side, pixels) in marks {
    let image = Glyph.image(form, side: side, label: "Spwn Next")
    guard image.isTemplate, image.size == NSSize(width: side, height: side) else {
        print("FAIL mark \(file): the item's mark is no \(Int(side)) pt template")
        failed += 1
        continue
    }
    guard let data = try? Data(contentsOf: icons.appendingPathComponent(file)), let expected = NSBitmapImageRep(data: data),
          expected.pixelsWide == pixels, let drawnRep = drawnGlyph(form, side: side, pixels: pixels)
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

// value: two channels in one bar are told apart by the mark alone, whatever the form: another channel's is an outline,
// value: so it holds less ink than the first's and no pixel of it is drawn outside the first's.
MainActor.assumeIsolated {
    for form in Glyph.Form.allCases {
        let first = Glyph.image(form, label: "Spwn")
        let other = Glyph.image(form, next: true, label: "Spwn Next")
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
for (name, expected) in [("Spwn", false), ("Spwn Next", true)] where
    Drawn.of(name: name, heard: [:], unfolded: []).item.next != expected
{
    print("FAIL channel \(name): its item is drawn as the other channel's")
    failed += 1
}

// value: what the end of a notice opens: a click on it what it speaks of, any other end of it nothing.
let web: [AnyHashable: Any] = ["kind": "need", "machine": "web"]
let ends: [(String, String, [AnyHashable: Any], String?)] = [
    ("a click", UNNotificationDefaultActionIdentifier, web, "need web"),
    ("a click on one of an earlier build", UNNotificationDefaultActionIdentifier, [:], " "),
    ("a dismissal", UNNotificationDismissActionIdentifier, web, nil),
]
for (name, action, held, expected) in ends {
    let about = Notices.about(action: action, held).map { "\($0.kind) \($0.machine)" }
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
// value: it never registered, or one turned off, not found, and the owner may still turn that one on.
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

// value: the wave's phases light the same three dots in turn: each phase differs from the others, and none adds or
// value: takes ink, so its total alpha stays within 1 % of phase 0's.
var waves = 0
if let first = drawnGlyph(.wave, side: Glyph.side, pixels: 36).map(alphas) {
    var seen = [first]
    for phase in 1..<Glyph.phases {
        waves += 1
        guard let next = drawnGlyph(.wave, side: Glyph.side, pixels: 36, phase: phase).map(alphas) else { continue }
        let ink = Double(next.reduce(0, +)) / Double(first.reduce(0, +))
        if seen.contains(next) || abs(ink - 1) > 0.01 {
            print("FAIL wave phase \(phase): it repeats another phase or changes the ink (\(String(format: "%.3f", ink)))")
            failed += 1
        } else {
            print("ok wave phase \(phase): ink \(String(format: "%.3f", ink))")
        }
        seen.append(next)
    }
}

// invariant: the item never says a number, in its mark or in its words.
var numbered = 0
for name in stories {
    guard let line = (try? drawn(folder.appendingPathComponent(name)))?.split(separator: "\n").first else { continue }
    if line.contains(where: \.isNumber) {
        print("FAIL \(name): the item says a number: \(line)")
        numbered += 1
    }
}
failed += numbered

// invariant: each story's item is dressed on a button by the one path the host dresses its status button with: the
// invariant: button carries the mark and no title, so nothing but the mark is ever written in the bar, and a dimmed
// invariant: item's mark has no pixel past the dimmed ink while a lit one reaches full ink (the panel's states: not
// invariant: answering is the last mark dimmed, slashed only when the engine is down).
var dressed = 0
MainActor.assumeIsolated {
    for name in stories {
        guard let item = (try? drawing(folder.appendingPathComponent(name)))?.item else { continue }
        dressed += 1
        let button = NSButton(frame: NSRect(x: 0, y: 0, width: 34, height: 22))
        button.title = "Spwn Next"
        item.dress(button)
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
        let lit = item.dimmed ? ink <= Int((Glyph.dimmed * 255).rounded()) + 2 : ink >= 250
        if lit {
            print("ok dressed \(name): \(item.dimmed ? "dimmed" : "lit"), ink \(ink)")
        } else {
            print("FAIL \(name): the item's mark is \(item.dimmed ? "dimmed" : "lit") and its ink reaches \(ink)")
            failed += 1
        }
    }
}

// invariant: a quit macOS asks of the app, Cmd-Q or the Dock's Quit, is answered Later and handed to the process's
// invariant: own quit, once per ask, on a delegate that had no answer of its own and on one that had.
final class Unanswering: NSObject, NSApplicationDelegate {}
final class Answering: NSObject, NSApplicationDelegate {
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply { .terminateNow }
}
var quits = 0
var heard: NSAppleEventDescriptor?
var replies: [Bool] = []
Quitting.replied = { replies.append($0) }
MainActor.assumeIsolated {
    let delegates: [(String, NSObject.Type)] = [
        ("a delegate with no answer", Unanswering.self),
        ("a delegate that quit at once", Answering.self),
    ]
    for (name, type) in delegates {
        let asked = Quitting.ask(on: type, heard: { heard }) { quits += 1 }
        let before = quits
        let reply = (type.init() as? NSApplicationDelegate)?.applicationShouldTerminate?(NSApplication.shared)
        let answered = Quitting.answer(true)
        if asked && reply == .terminateLater && quits == before + 1 && answered {
            print("ok quit asked first: \(name)")
        } else {
            print("FAIL quit asked first: \(name): installed \(asked), answered \(String(describing: reply?.rawValue)), handed \(quits - before)")
            failed += 1
        }
    }
}

// invariant: a quit macOS asks for a logout, a restart or a shutdown goes through at once, with nothing running and
// invariant: nothing asked of the process: Spwn never cancels one. A quit whose event gives
// invariant: another reason, or none, is still asked first.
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
        let reply = (Unanswering() as NSApplicationDelegate).applicationShouldTerminate?(NSApplication.shared)
        let handed = quits - before
        let waited = Quitting.answer(false)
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

// invariant: a quit asked waits for one answer, as the process's own quit decided it, and is answered once: Quit, or
// invariant: Stay; with none waiting, as after the menu bar's own Quit Spwn, nothing is answered.
MainActor.assumeIsolated {
    replies = []
    let none = Quitting.answer(true)
    _ = (Unanswering() as NSApplicationDelegate).applicationShouldTerminate?(NSApplication.shared)
    let first = Quitting.answer(true)
    let again = Quitting.answer(false)
    _ = (Unanswering() as NSApplicationDelegate).applicationShouldTerminate?(NSApplication.shared)
    let stay = Quitting.answer(false)
    if !none && first && !again && stay && replies == [true, false] {
        print("ok a quit asked is answered once, as decided")
    } else {
        print("FAIL a quit asked is answered once: none \(none), first \(first), again \(again), stay \(stay), replies \(replies)")
        failed += 1
    }
}

// invariant: the item's tick on a slow engine, on a clock moved by hand: a read still in flight is never asked again by
// invariant: a tick, while the status, quick, is asked at each; the panel says it reads, with the age of its last
// invariant: answer, and never that the engine stopped answering; an act owes one read more, asked once the one in
// invariant: flight ends.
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
for at in stride(from: 0.0, through: 120, by: 30) {
    tick(at: at)
}
let first = panel(at: 125)
ticks.append(("five ticks over a read of 125 s ask it once and the status five times", asks(Call.needs) == 1
    && asks("overview.read dev") == 1 && asks(Call.status) == 5))
ticks.append(("a first read in flight is said read, with its age, and the engine never stopped", first == [
    #"item: spwn.ghost · "Spwn Next: reading what needs you""#,
    "header: Spwn Next is open · since 09:12",
    "notice: Reading what needs you…: asked 2 min ago",
    "footer: Open Spwn Next, Quit Spwn Next",
] && !first.contains { $0.contains("stopped") }))
answer(Call.needs, listed, at: 130)
answer("overview.read dev", .lost("the engine wrote no line for 120 s"), at: 131)
tick(at: 150)
tick(at: 180)
let again = panel(at: 275)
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
tick(at: 280, owing: true)
tick(at: 290, owing: true)
let owing = asks(Call.needs)
answer(Call.needs, listed, at: 300)
let owed = asks(Call.needs)
answer(Call.needs, listed, at: 310)
ticks.append(("an act owes one read more, asked once the read in flight ends", owing == 2 && owed == 3 && asks(Call.needs) == 3))
for (name, passed) in ticks {
    if passed {
        print("ok tick: \(name)")
    } else {
        print("FAIL tick: \(name): asked \(asked), drawn \(first) then \(again)")
        failed += 1
    }
}

// invariant: each choice is on until it is turned off, comes back on, and moves no other one, in a domain of the test's own.
let domain = "spwn.menubar-stories.\(ProcessInfo.processInfo.processIdentifier)"
if let kept = UserDefaults(suiteName: domain) {
    let chosen = Chosen(kept: kept)
    let names = [Chosen.icon, "act-ended", "need"]
    let first = names.map(chosen.on)
    chosen.choose("need", false)
    let off = names.map(chosen.on)
    chosen.choose("need", true)
    let back = names.map(chosen.on)
    kept.removePersistentDomain(forName: domain)
    if first == [true, true, true] && off == [true, true, false] && back == first {
        print("ok chosen")
    } else {
        print("FAIL chosen: \(first) then \(off) then \(back)")
        failed += 1
    }
} else {
    print("FAIL chosen: no domain of preferences to try it in")
    failed += 1
}

MainActor.assumeIsolated { failed += folding() }

print("\(stories.count) stories, \(dressed) dressed, \(placements.count) placements, \(marks.count) marks, \(waves) wave phases, \(launches.count) launches, \(statuses.count) statuses, \(quits) quits asked, \(systemQuits) system quits, \(failed) failed")
exit(stories.isEmpty || failed > 0 ? 1 : 0)
