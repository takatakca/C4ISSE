"""Run with Playwright Python against a local production build, e.g.
python3 tests/browser/site_navigation.py 3000 chromium
Set CHROMIUM_EXE to use an existing Chromium executable. No external sites are needed.
"""
import os
import sys
from playwright.sync_api import sync_playwright

origin = f"http://127.0.0.1:{int(sys.argv[1])}"
engine = sys.argv[2] if len(sys.argv) > 2 else "chromium"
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
        with page.expect_navigation():
            page.locator(selector).first.click()
        check(page.url == origin + expected + suffix + "#rights",
              f"{label} {selector} ended at {page.url}")


def keyboard(page, label, locale):
    page.goto(origin + "/")
    page.locator("section[role=region] button").first.click()
    trigger = page.locator("button[aria-expanded]").last
    trigger.focus()
    modal = page.locator('[role="dialog"][aria-modal="true"]')
    modal.wait_for(state="visible")
    email = modal.locator('input[type="email"]')
    email.wait_for(state="visible")
    check(email.evaluate("e => document.activeElement === e"), label + " initial focus")
    close = modal.locator("button").first
    last = modal.locator("a").last
    for key, target in [("Shift+Tab", close), ("Shift+Tab", last), ("Tab", close)]:
        page.keyboard.press(key)
        check(target.evaluate("e => document.activeElement === e"),
              f"{label} {locale} {key} did not stay in dialog")
    page.keyboard.press("Escape")
    modal.wait_for(state="hidden")
    check(trigger.evaluate("e => document.activeElement === e"), label + " did not restore focus")


with sync_playwright() as p:
    options = {}
    if engine == "chromium" and os.environ.get("CHROMIUM_EXE"):
        options["executable_path"] = os.environ["CHROMIUM_EXE"]
    browser = getattr(p, engine).launch(headless=True, **options)
    for width, height in [(1280, 800), (390, 844)]:
        for locale in ("fr-CA", "en-CA", "es-ES"):
            label = f"{engine} {browser.version} {width} {locale}"
            page = browser.new_page(viewport={"width": width, "height": height}, locale=locale)
            page.on("pageerror", lambda e: errors.append(f"{label} page error {e}"))
            page.on("request", lambda r: check(r.url.startswith(origin + "/") and "rights" not in r.url,
                                               label + " unexpected request or fragment sent"))
            if locale == "en-CA":
                language(page, label)
                page.context.clear_cookies()
            keyboard(page, label, locale)
            page.close()
            print(label, "checked", flush=True)
    browser.close()
if errors:
    raise AssertionError("\n".join(errors))
print("PASS")
