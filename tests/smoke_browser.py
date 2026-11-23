"""Smoke the served app: python tests/smoke_browser.py [http://localhost:8000]."""
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8000'
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1450, 'height': 1000}, device_scale_factor=1)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url, wait_until='networkidle')
    page.locator('#mapTitle').get_by_text('Ambrose Valley').wait_for()
    assert page.locator('#matchSelect option').count() > 100
    assert page.locator('#playerList .player').count() > 0
    assert page.locator('#eventFeed .event-row').count() > 0
    assert page.locator('#mapImage').evaluate('(el) => el.naturalWidth') > 0
    assert page.locator('#routeCanvas').evaluate('(el) => el.width') > 0
    page.locator('[data-heat="kill"]').click()
    assert 'KILL HEAT' in page.locator('#heatCaption').inner_text()
    page.locator('#playButton').click()
    page.wait_for_timeout(300)
    assert page.locator('#playbackState').inner_text() == 'PLAYING'
    page.locator('#playButton').click()
    page.locator('#playerList .player').first.click()
    assert not page.locator('#clearPlayer').is_hidden()
    page.locator('#clearPlayer').click()
    page.locator('#dateSelect').select_option('2026-02-12')
    assert page.locator('#matchSelect option').count() > 0
    page.locator('#mapChoices .map-choice').get_by_text('Lockdown').click()
    page.wait_for_timeout(350)
    assert page.locator('#mapTitle').inner_text() == 'Lockdown'
    assert page.locator('#mapImage').evaluate('(el) => el.naturalWidth') > 0
    page.locator('#eventFeed .event-row').first.click()
    assert page.locator('#timeSlider').input_value() != ''
    page.screenshot(path='/tmp/lila-desktop.png', full_page=True)
    mobile = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
    mobile.goto(url, wait_until='networkidle')
    assert mobile.locator('#mapTitle').is_visible()
    assert mobile.locator('#mapStage').bounding_box()['width'] <= 390
    mobile.screenshot(path='/tmp/lila-mobile.png', full_page=True)
    assert not errors, errors
    browser.close()
print('PASS: map, assets, match/date filters, heat, playback, actor isolation, event seek, mobile layout, and no JS exceptions')
