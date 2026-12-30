import SwiftUI
import UserNotifications

@main
struct AgentReelsApp: App {
    @UIApplicationDelegateAdaptor(Delegate.self) private var delegate
    @State private var mac = Mac.saved

    var body: some Scene {
        WindowGroup {
            Group {
                if let mac {
                    Feed(mac: mac) { Mac.saved = nil; self.mac = nil }
                        .onAppear { Notifications.ask() }
                } else {
                    Pairing { mac = $0 }
                }
            }
            .preferredColorScheme(.dark)
        }
    }
}

final class Delegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions _: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        // A like runs a command, so a locked phone has to be unlocked first.
        center.setNotificationCategories([
            UNNotificationCategory(identifier: "PERMISSION", actions: [
                UNNotificationAction(identifier: "like", title: "Allow", options: .authenticationRequired),
                UNNotificationAction(identifier: "no", title: "No", options: [.authenticationRequired, .destructive]),
                UNTextInputNotificationAction(identifier: "comment", title: "Comment", options: .authenticationRequired)
            ], intentIdentifiers: [])
        ])
        return true
    }

    func application(_: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        Task { try? await Mac.saved?.post("push", ["token": token.map { String(format: "%02x", $0) }.joined()]) }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async {
        guard let id = r.notification.request.content.userInfo["id"] as? String, let mac = Mac.saved else { return }
        let answer: [String: String]
        switch r.actionIdentifier {
        case "like": answer = ["action": "like"]
        case "no": answer = ["action": "comment", "text": "No"]
        case "comment": answer = ["action": "comment", "text": (r as? UNTextInputNotificationResponse)?.userText ?? ""]
        default: return
        }
        do { try await mac.post("decide", answer.merging(["id": id]) { a, _ in a }) } catch {
            let failed = UNMutableNotificationContent()
            failed.title = "That didn’t go through"
            failed.body = error.localizedDescription
            try? await center.add(UNNotificationRequest(identifier: UUID().uuidString, content: failed, trigger: nil))
        }
    }

    func userNotificationCenter(_: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions {
        n.request.trigger is UNPushNotificationTrigger ? [] : [.banner]
    }
}

enum Notifications {
    @MainActor static func ask() {
        Task {
            if (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) == true {
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }
}
