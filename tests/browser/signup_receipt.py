"""Playwright against a local build. Only the signup API is simulated.
python3 tests/browser/signup_receipt.py 3000 chromium
"""
import os
import sys
from playwright.sync_api import expect, sync_playwright

origin = f"http://127.0.0.1:{int(sys.argv[1])}"
engine = sys.argv[2] if len(sys.argv) > 2 else 'chromium'


def verify(browser, locale, width):
    page = browser.new_page(viewport={"width": width, "height": 844}, locale=locale)
    page.clock.install()
    calls, errors = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def respond(route):
        calls.append(route.request.method)
        if len(calls) == 1:
            route.fulfill(status=503, json={"ok": False})
        else:
            route.fulfill(status=200, json={"ok": True})

    page.route(origin + "/api/site/signup", respond)
    page.goto(origin + "/")
    page.locator('section[role="region"] button').first.click()
    page.locator('section[role="region"]').wait_for(state="hidden")
    page.clock.fast_forward(5100)
    modal = page.locator('[aria-modal="true"]')
    form = modal.locator("form")
    email = form.locator('[name="email"]')
    consent = form.locator('[name="consent"]')
    submit = form.locator('[type="submit"]')
    receipt = form.locator('[role="status"]')
    address = "receipt@example.invalid"
    email.fill(address)
    consent.check()
    submit.click()
    expect(receipt).to_be_visible()
    expect(email).to_have_value(address)
    expect(consent).to_be_checked()
    expect(submit).to_be_enabled()
    marker = "localStorage.getItem('c4_signup')"
    assert page.evaluate(marker) is None

    # Trigger two submissions in one event turn, before any response can arrive.
    form.evaluate("(f) => { f.requestSubmit(); f.requestSubmit(); }")
    expect(receipt).to_contain_text({"fr-CA": "Merci", "en-CA": "Thank you", "es-ES": "Gracias"}[locale])
    marked = page.evaluate(marker)
    locked = submit.is_disabled()
    form.evaluate("f => f.requestSubmit()")
    page.wait_for_load_state("networkidle")
    # Reload inside the confirmation interval. Wait for hydration before advancing time.
    expect(modal).to_be_visible()
    page.reload()
    page.evaluate("location.hash = 'hydrated'")
    page.wait_for_function("document.querySelector('nav a[hreflang]')?.hash === '#hydrated'")
    page.clock.fast_forward(5100)
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))")
    result = (marked, locked, len(calls), modal.is_visible(), errors)
    print(engine, locale, width, result, flush=True)
    assert calls == ['POST', 'POST'] and result == ('done', True, 2, False, [])
    page.close()


with sync_playwright() as api:
    options = {}
    if engine == "chromium" and os.getenv("CHROMIUM_EXE"):
        options["executable_path"] = os.environ["CHROMIUM_EXE"]
    browser = getattr(api, engine).launch(headless=True, **options)
    for width in (390, 1280):
        for locale in ("fr-CA", "en-CA", "es-ES"):
            verify(browser, locale, width)
    browser.close()
print("PASS")
