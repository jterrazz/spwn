import Foundation
@preconcurrency import UserNotifications

// value: what lets a notice be shown while the app is in front, as it is when it is not.
final class Presenter: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .list]
    }
}

final class Request: @unchecked Sendable {
    private let lock = NSLock()
    private var waiting = false
    private var generation = 0

    func begin() -> Bool {
        lock.withLock {
            guard !waiting else { return false }
            waiting = true
            generation += 1
            return true
        }
    }

    func finish() {
        lock.withLock { waiting = false }
    }

    func settled() -> Int? {
        lock.withLock { waiting ? nil : generation }
    }
}

enum Notices {
    static let request = Request()
    nonisolated(unsafe) static var presenter: Presenter?

    // invariant: macOS lets the app post when the owner allowed its notifications, or let them arrive quietly; any
    // invariant: other state, the one never asked included, posts nothing.
    static func allowed(_ status: UNAuthorizationStatus) -> Bool {
        status == .authorized || status == .provisional
    }

    static func bundled() -> Bool {
        Bundle.main.bundleIdentifier != nil && Bundle.main.bundleURL.pathExtension == "app"
    }

    // invariant: a notice is posted as the engine wrote it, only while macOS says the app may post, and only from the
    // invariant: app itself: a process that is no app bundle posts nothing. Posting never asks the permission.
    static func post(title: String, body: String) {
        guard bundled() else { return }
        let center = UNUserNotificationCenter.current()
        if presenter == nil {
            presenter = Presenter()
            center.delegate = presenter
        }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        Task {
            let settings = await center.notificationSettings()
            guard allowed(settings.authorizationStatus) else { return }
            try? await center.add(request)
        }
    }

    // invariant: the one place the app asks macOS to let it post, so macOS shows its prompt and lists the app under
    // invariant: Notifications. It runs only when the owner presses Allow for Notifications in the window, through
    // invariant: `notices_allow`; never at launch, never on its own (`footprint_test.rs`). The answer is the owner's.
    static func ask() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
            request.finish()
        }
    }
}

@_cdecl("spwn_notices_ask")
public func spwnNoticesAsk() {
    guard Notices.bundled(), Notices.request.begin() else { return }
    DispatchQueue.main.async {
        Notices.ask()
    }
}

// invariant: a kind of notice the owner turned off posts nothing, and the panel still reads what it told of.
@_cdecl("spwn_notices_post")
public func spwnNoticesPost(_ kind: UnsafePointer<CChar>, _ title: UnsafePointer<CChar>, _ body: UnsafePointer<CChar>) {
    let kind = String(cString: kind)
    let title = String(cString: title)
    let body = String(cString: body)
    DispatchQueue.main.async {
        Host.shared?.refresh(owing: true)
        guard Chosen().on(kind) else { return }
        Notices.post(title: title, body: body)
    }
}
