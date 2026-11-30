"""
Design Studio: finish library from the dashboard, sending a design (with photos),
spam filtering, the PDF, and the homepage section.
Needs: site on :8095 built with STUDIO_API=http://localhost:8888/.netlify/functions,
the dashboard's mock (MOCK_STUDIO=1 node tests/mock-supabase.mjs) and node tests/local-functions.mjs.
  python3 tests/e2e_design_enquiry.py [screenshot-folder]
"""
import io, json, subprocess, sys, time, urllib.request
from PIL import Image
from playwright.sync_api import sync_playwright, expect

SITE = 'http://localhost:8095'
MOCK = 'http://localhost:54321'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
results = []

def check(cond, label):
    results.append((bool(cond), label)); print(('PASS ' if cond else 'FAIL ') + label)

def data():
    return json.load(urllib.request.urlopen(MOCK + '/__data'))

def shot(page, name, full=False):
    if SHOTS: page.screenshot(path=f'{SHOTS}/{name}.png', full_page=full)

def jpeg(colour, size=(1600, 1200)):
    b = io.BytesIO(); Image.new('RGB', size, colour).save(b, 'JPEG', quality=85); return b.getvalue()

urllib.request.urlopen(MOCK + '/__reset')
before = len(data()['enquiries'])
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(SITE + '/design.html'); pg.wait_for_selector('.mw-stage.is-ready')
    pg.wait_for_function("() => { try { return !!localStorage.getItem('mm-media-wall:catalogue'); } catch { return false; } }")
    pg.reload(); pg.wait_for_selector('.mw-stage.is-ready')

    # ---- Finishes come from the dashboard library
    pg.click('#tab-backboard')
    names = pg.locator('.mw-sw__name').all_inner_texts()
    check('Walnut' in names and 'Travertine' in names, 'library finishes offered')
    check('Ivory slate' not in names and 'Marble effect' not in names, 'hidden or removed finishes not offered')

    # ---- Review: validation
    pg.click('#tab-review')
    expect(pg.locator('#mw-enquiry')).to_be_visible()
    check('£' not in pg.inner_text('.mw-summary'), 'no prices in the summary')
    pg.click('#mw-enquiry button[type=submit]')
    expect(pg.locator('.mw-ff.has-error')).to_have_count(7)
    check(True, 'missing details highlighted (7 fields)')
    check(pg.evaluate("document.activeElement.id") == 'e-name', 'first problem focused')
    shot(pg, 'enquiry-errors')

    pg.fill('#e-name', 'Sam Customer'); pg.fill('#e-email', 'sam@example.com'); pg.fill('#e-phone', '07700 900456')
    pg.fill('#e-postcode', 'g31ab'); pg.select_option('#e-budget', '£4,000 to £7,000'); pg.select_option('#e-timeframe', 'Within 1 month')
    pg.fill('#e-notes', 'Please keep the sockets where they are.')
    pg.set_input_files('#e-photos', files=[
        {'name': 'wall.jpg', 'mimeType': 'image/jpeg', 'buffer': jpeg((120, 130, 140), (4000, 3000))},
        {'name': 'corner.jpg', 'mimeType': 'image/jpeg', 'buffer': jpeg((150, 120, 100))},
    ])
    expect(pg.locator('.mw-photo img')).to_have_count(2)
    pg.click('[data-remove-photo="1"]'); expect(pg.locator('.mw-photo img')).to_have_count(1)
    check(pg.input_value('#e-name') == 'Sam Customer', 'details kept when photos change')
    pg.check('#e-consent')
    shot(pg, 'enquiry-form')
    time.sleep(max(0, 9 - 2))
    pg.click('#mw-enquiry button[type=submit]')
    expect(pg.locator('.mw-sent')).to_be_visible(timeout=20000)
    sent = pg.inner_text('.mw-sent')
    check('Thanks, Sam' in sent and 'MW-' in sent, 'thank-you with a reference')
    check('£' not in sent, 'no price given')
    shot(pg, 'enquiry-sent')

    d = data()
    e = d['enquiries'][-1]
    check(len(d['enquiries']) == before + 1 and e['source'] == 'design_studio', 'one Design Studio enquiry stored')
    check(e['email'] == 'sam@example.com' and e['postcode'] == 'G3 1AB' and e['budget'] == '£4,000 to £7,000', 'details tidied and stored')
    dz = [x for x in d['enquiryDesigns'] if x['enquiry_id'] == e['id']]
    check(len(dz) == 1 and dz[0]['version'] == 1 and dz[0]['design']['room']['width'] > 0, 'design saved as version 1')
    check(dz[0]['takeoff'] and any(t['unit'] == 'm²' for t in dz[0]['takeoff']), 'materials list sent for staff')
    check(dz[0]['preview_path'] == f"studio/{e['design_ref']}/preview.jpg" and dz[0]['preview_path'] in d['stored'], 'picture of the design stored privately')
    att = [a for a in d['attachments'] if a['enquiry_id'] == e['id']]
    check(len(att) == 1 and att[0]['status'] == 'stored' and att[0]['storage_path'] in d['stored'], 'room photo uploaded and confirmed')

    # Reload keeps the "sent" state; send again shows the form
    pg.reload(); pg.wait_for_selector('.mw-stage.is-ready')
    expect(pg.locator('.mw-sent')).to_be_visible()
    check(True, 'thank-you remembered after reload')

    # ---- PDF
    with pg.expect_download() as dl:
        pg.click('.mw-sent [data-action="pdf"]')
    path = dl.value.path()
    pdf = open(path, 'rb').read()
    check(pdf[:5] == b'%PDF-' and len(pdf) > 20000, f'PDF downloaded ({len(pdf) // 1024} KB)')
    check(dl.value.suggested_filename.endswith('.pdf'), 'PDF file name')
    if SHOTS:
        subprocess.run(['pdftoppm', '-png', '-r', '70', '-f', '1', '-l', '1', path, f'{SHOTS}/design-pdf'], check=False)
    txt = subprocess.run(['pdftotext', path, '-'], capture_output=True, text=True).stdout
    check('Your media wall design' in txt and 'not a quotation' in txt and '£' not in txt, 'PDF has the design, says it is not a quote, no prices')

    pg.click('[data-action="send-again"]')
    expect(pg.locator('#mw-enquiry')).to_be_visible()
    check(pg.locator('#e-name').is_visible(), 'send again shows the form')

    # ---- Spam: hidden field filled
    sp = b.new_context(viewport={'width': 1200, 'height': 900}).new_page()
    sp.goto(SITE + '/design.html'); sp.wait_for_selector('.mw-stage.is-ready'); sp.click('#tab-review')
    sp.fill('#e-name', 'Bot'); sp.fill('#e-email', 'bot@example.com'); sp.fill('#e-phone', '07700 900999'); sp.fill('#e-postcode', 'G1 1AA')
    sp.select_option('#e-budget', 'Not sure yet'); sp.select_option('#e-timeframe', 'As soon as possible'); sp.check('#e-consent')
    sp.evaluate("document.getElementById('e-website').value = 'http://spam.example'")
    time.sleep(8)
    sp.click('#mw-enquiry button[type=submit]'); expect(sp.locator('.mw-sent')).to_be_visible(timeout=15000)
    check(len(data()['enquiries']) == before + 1, 'spam looks sent but nothing is stored')

    # ---- Phone layout of the form
    ph = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
    ph.goto(SITE + '/design.html'); ph.wait_for_selector('.mw-stage.is-ready'); ph.click('#tab-review')
    ph.locator('#mw-enquiry').scroll_into_view_if_needed()
    check(ph.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'form fits a phone')
    shot(ph, 'enquiry-form-phone')

    # ---- Library unreachable: built-in finishes still work
    off = b.new_context(viewport={'width': 1200, 'height': 900}).new_page()
    off.route('**/studio-catalogue', lambda r: r.abort())
    off.goto(SITE + '/design.html'); off.wait_for_selector('.mw-stage.is-ready'); off.click('#tab-backboard')
    check('Marble effect' in off.locator('.mw-sw__name').all_inner_texts(), 'falls back to built-in finishes')

    # ---- Homepage section is off until switched on
    hp = ctx.new_page(); hp.goto(SITE + '/')
    check(hp.locator('.studio-cta').count() == 0, 'homepage unchanged while the studio is hidden')
    check(not errors, 'no script errors' + (f': {errors[:3]}' if errors else ''))
    b.close()

fails = [l for ok, l in results if not ok]
print(f'\n{len(results) - len(fails)}/{len(results)} checks passed')
sys.exit(1 if fails else 0)
