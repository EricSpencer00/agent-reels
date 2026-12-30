import SwiftUI
import WebKit

struct Feed: View {
    let mac: Mac?
    let leave: () -> Void
    @State private var failure: String?
    @State private var attempt = 0

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            Web(mac: mac, failure: $failure).id(attempt).ignoresSafeArea()
            if let failure {
                VStack(spacing: 16) {
                    Text(failure).multilineTextAlignment(.center)
                    Button("Try again") { self.failure = nil; attempt += 1 }.buttonStyle(.borderedProminent)
                    Button("Pair again", action: leave)
                }
                .padding(32).frame(maxWidth: .infinity, maxHeight: .infinity).background(.black)
            }
            if mac == nil {
                Button(action: leave) { Image(systemName: "xmark").font(.title3.bold()).padding(14) }
                    .foregroundStyle(.white).accessibilityLabel("Close demo")
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
            }
        }
    }
}

private struct Web: UIViewRepresentable {
    let mac: Mac?
    @Binding var failure: String?

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(Bundled(), forURLScheme: "reels")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.isScrollEnabled = false
        guard let mac else {
            view.load(URLRequest(url: URL(string: "reels://app/index.html?demo&app")!))
            return view
        }
        let cookie = HTTPCookie(properties: [.name: "reels", .value: mac.token, .domain: mac.url.host()!, .path: "/", .secure: true,
                                             .sameSitePolicy: HTTPCookieStringPolicy.sameSiteStrict, .init("HttpOnly"): true, .expires: Date.distantFuture])!
        config.websiteDataStore.httpCookieStore.setCookie(cookie) { view.load(URLRequest(url: mac.url, timeoutInterval: 15)) }
        return view
    }

    func updateUIView(_: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        let web: Web
        init(_ web: Web) { self.web = web }
        func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError _: Error) {
            web.failure = "Can’t reach your Mac. Check that Tailscale is on and Agent Reels is running."
        }
        func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = action.request.url else { return .cancel }
            if url.scheme == "reels" || (web.mac != nil && url.host() == web.mac?.url.host()) { return .allow }
            await UIApplication.shared.open(url)
            return .cancel
        }
        func webViewWebContentProcessDidTerminate(_ view: WKWebView) { view.reload() }
    }
}

// Serves the demo from inside the app.
private final class Bundled: NSObject, WKURLSchemeHandler {
    private let types = ["html": "text/html", "js": "text/javascript", "css": "text/css"]
    func webView(_: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let name = url.lastPathComponent == "/" || url.lastPathComponent.isEmpty ? "index.html" : url.lastPathComponent
        let data = Bundle.main.url(forResource: "web/\(name)", withExtension: nil).flatMap { try? Data(contentsOf: $0) }
        task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: nil,
                                        headerFields: ["content-type": types[(name as NSString).pathExtension] ?? "application/json"])!)
        task.didReceive(data ?? Data())
        task.didFinish()
    }
    func webView(_: WKWebView, stop _: WKURLSchemeTask) {}
}
