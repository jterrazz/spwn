import AppKit
import MenuBar

// value: what an engine answers of `count` needs, each with a long repair, over four machines.
@MainActor
func needing(_ count: Int) -> Drawn {
    let machines = ["This Mac", "dev", "books", "lab"]
    let needs = (0..<count).map { at -> [String: Any] in
        [
            "id": "need\(at)", "from": "This Mac", "machine": machines[at % 4], "check": "disk", "tone": "warn",
            "says": "The disk of \(machines[at % 4]) is nearly full",
            "repair": "free space on it, or give it a larger disk: stop it, choose its size in Settings, and start it again",
            "unread": false, "cleared": false,
        ]
    }
    let counts = machines.enumerated().map { place, name -> [String: Any] in
        ["machine": name, "needs": (0..<count).filter { $0 % 4 == place }.count]
    }
    let answers: [String: Any] = [
        Call.needs: ["answer": ["needs": needs, "counts": counts]],
        Call.status: ["answer": ["open": true, "pid": 4120, "since": "2026-11-30T09:12:31Z", "socket": "/s"]],
    ]
    let heard = answers.mapValues { answer in
        Heard.fromLine((try? JSONSerialization.data(withJSONObject: answer)) ?? Data())
    }
    return Drawn.of(name: "Spwn Next", heard: heard, unfolded: [], zone: TimeZone(identifier: "UTC")!)
}

// value: the ink of the last 34 points of a picture, which hold Open and Quit and nothing else.
func buttons(_ picture: NSBitmapImageRep) -> [Int] {
    (max(0, picture.pixelsHigh - 34)..<picture.pixelsHigh).flatMap { y in
        (0..<picture.pixelsWide).map { x in Int(((picture.colorAt(x: x, y: y)?.alphaComponent ?? 0) * 255).rounded()) }
    }
}

// value: what the panel draws of an engine that refuses its status with a sentence of `words` words, and its repair.
@MainActor
func refusing(_ words: Int) -> Drawn {
    let long = Array(repeating: "stopped", count: words).joined(separator: " ")
    let failure = ["code": "command.call-broke", "type": "failed", "when": long, "repair": long, "subject": Call.status]
    let line = (try? JSONSerialization.data(withJSONObject: ["failure": failure])) ?? Data()
    return Drawn.of(name: "Spwn Next", heard: [Call.status: Heard.fromLine(line)], unfolded: [])
}

// value: how the height is shared out, for each way the needs and the machines can be long.
func sharing() -> Int {
    var failed = 0

    // Given - a 560 pt panel with fixed header and footer and five combinations of list heights
    let shares: [(String, [CGFloat], [CGFloat])] = [
        ("all fits", [50, 200, 100, 40], [50, 200, 100, 40]),
        ("long needs leave the machines whole", [50, 900, 100, 40], [50, 370, 100, 40]),
        ("many machines leave the needs whole", [50, 100, 900, 40], [50, 100, 370, 40]),
        ("both long take half each", [50, 900, 900, 40], [50, 235, 235, 40]),
        ("no need leaves it all to the machines", [50, 0, 900, 40], [50, 0, 470, 40]),
    ]
    for (name, asked, expected) in shares {
        // When - the panel allocates space between needs and machines
        let given = Shares.heights(top: asked[0], needs: asked[1], machines: asked[2], bottom: asked[3], tallest: 560)

        // Then - the shorter list stays whole and two long lists share the remaining height
        if given == expected {
            print("ok shares: \(name)")
        } else {
            print("FAIL shares: \(name): expected \(expected), given \(given)")
            failed += 1
        }
    }
    return failed
}

@MainActor
func folding() -> Int {
    var failed = sharing()
    let arguments = CommandLine.arguments
    let folder = arguments.firstIndex(of: "--pictures").flatMap { at in
        at + 1 < arguments.count ? URL(fileURLWithPath: arguments[at + 1]) : nil
    }

    // Given - panels ranging from no needs to ten, plus a long failure message
    var first: [Int]?
    let panels = [0, 1, 3, 10].map { ("\($0)-needs", needing($0)) } + [("long-failure", refusing(400))]
    for (name, drawn) in panels {
        // When - the panel is rendered without scrolling
        guard let picture = drawn.pictured() else {
            print("FAIL panel \(name): no picture")
            failed += 1
            continue
        }
        if let folder {
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try? picture.representation(using: .png, properties: [:])?
                .write(to: folder.appendingPathComponent("panel-\(name).png"))
        }

        // Then - Open and Quit remain visible at the bottom of every panel within 560 pt
        let seen = buttons(picture)
        let ink = seen.reduce(0, +)
        let same = first ?? seen
        first = same
        let strays = zip(same, seen).map { abs($0 - $1) }.reduce(0, +)
        if picture.pixelsHigh <= 560, ink > 0, same.count == seen.count, Double(strays) <= Double(ink) * 0.02 {
            print("ok panel \(name): \(picture.pixelsHigh) pt tall, its buttons seen")
        } else {
            print("FAIL panel \(name): \(picture.pixelsHigh) pt tall, ink \(ink) at its end, \(strays) astray")
            failed += 1
        }
    }
    return failed
}
