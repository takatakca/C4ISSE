"""Run with Playwright Python against a local production build, e.g.
python3 tests/browser/site_navigation.py 3000 chromium
Set CHROMIUM_EXE to use an existing Chromium executable.
Optional third argument: 390 or 1280 to test a single viewport.
Set C4ISSE_TEST_CLOCK=1 to advance just the signup delay in Playwright.
No external sites are needed.
"""
import os
import re
import sys
from playwright.sync_api import expect, sync_playwright

origin = f"http://127.0.0.1:{int(sys.argv[1])}"
engine = sys.argv[2] if len(sys.argv) > 2 else "chromium"
sizes = {1280: 800, 390: 844}
widths = [int(sys.argv[3])] if len(sys.argv) > 3 else list(sizes)
advance_timer = os.environ.get("C4ISSE_TEST_CLOCK") == "1"
errors = []


def check(condition, context):
    if not condition:
        errors.append(context)


def language(page, label):
    suffix = "?from=help&tag=a%20b&tag=c"
    page.goto(origin + "/legal/privacy" + suffix + "#start")
    page.locator("section[role=region] button").first.click()
    page.locator("section[role=region]").wait_for(state="hidden")
    for selector, expected in [
        ('nav a[hreflang="es"]', "/es/privacidad"),
        ('header a[hreflang="fr"]', "/legal/confidentialite"),
        ('header a[hreflang="en"]', "/legal/privacy"),
    ]:
        # The anchor can change after hydration. It must stay browser-side.
        page.evaluate("location.hash = 'rights'")
        expect(page.locator(selector).first).to_have_attribute("href", re.compile(r"#rights$"))
        with page.expect_navigation():
            page.locator(selector).first.click()
        check(page.url == origin + expected + suffix + "#rights",
              f"{label} {selector} ended at {page.url}")


def keyboard(page, label, locale):
    if advance_timer:
        page.clock.install()
    page.goto(origin + "/")
    page.locator("section[role=region] button").first.click()
    page.locator("section[role=region]").wait_for(state="hidden")
    trigger = page.locator("button[aria-expanded]").last
    trigger.focus()
    if advance_timer:
        page.clock.fast_forward(5100)
    modal = page.locator('[role="dialog"][aria-modal="true"]')
    modal.wait_for(state="visible")
    email = modal.locator('input[type="email"]')
    expect(email).to_be_focused()
    expect(modal).to_have_attribute("lang", locale[:2])
    close = modal.locator("button").first
    last = modal.locator("a").last
    for key, target in [("Shift+Tab", close), ("Shift+Tab", last), ("Tab", close)]:
        page.keyboard.press(key)
        check(target.evaluate("e => document.activeElement === e"),
              f"{label} {locale} {key} did not stay in dialog")
    page.keyboard.press("Escape")
    modal.wait_for(state="hidden")
    expect(trigger).to_be_focused()


with sync_playwright() as p:
    options = {}
    if engine == "firefox":
        options["firefox_user_prefs"] = {
            "dom.ipc.processCount": 1,
            "network.prefetch-next": False,
            "network.dns.disablePrefetch": True,
        }
    if engine == "chromium" and os.environ.get("CHROMIUM_EXE"):
        options["executable_path"] = os.environ["CHROMIUM_EXE"]
        options["args"] = ["--disable-gpu", "--disable-background-timer-throttling"]
    browser = getattr(p, engine).launch(headless=True, **options)
    for width in widths:
        height = sizes[width]
        for locale in ("fr-CA", "en-CA", "es-ES"):
            label = f"{engine} {browser.version} {width} {locale}"
            for scenario in (["language", "keyboard"] if locale == "en-CA" else ["keyboard"]):
                # A choice on the privacy page must not pre-fill the home-page scenario.
                page = browser.new_page(viewport={"width": width, "height": height}, locale=locale)
                page.set_default_timeout(90000)
                page.on("pageerror", lambda e: errors.append(f"{label} page error {e}"))
                page.on("request", lambda r: check(
                    r.url.startswith(origin + "/") and "rights" not in r.url.split("#", 1)[0],
                    label + " unexpected request or fragment sent"))
                if scenario == "language":
                    language(page, label)
                else:
                    keyboard(page, label, locale)
                page.close()
                if errors:
                    raise AssertionError("\n".join(errors))
                print(label, scenario, "checked", flush=True)
    browser.close()
if errors:
    raise AssertionError("\n".join(errors))
print("PASS")
