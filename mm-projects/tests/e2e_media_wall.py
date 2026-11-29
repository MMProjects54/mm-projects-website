"""Media Wall Studio, Phase 1 checks.
Run with the site served on :8095:  PORT=8095 node src/serve.mjs  then  python3 tests/e2e_media_wall.py
"""
from playwright.sync_api import sync_playwright

SITE = 'http://localhost:8095'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
results = []


def check(name, ok):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name)


def canvas_has_picture(pg):
    return pg.evaluate("""(() => { const v = MMStudio.view(); const url = v.snapshot('image/png');
      return new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 60; c.height = 40;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0, 60, 40); const d = g.getImageData(0, 0, 60, 40).data; let lo = 255, hi = 0;
      for (let k = 0; k < d.length; k += 4) { const s = d[k] + d[k+1] + d[k+2]; lo = Math.min(lo, s); hi = Math.max(hi, s); } r(hi - lo > 200); }; i.src = url; }); })()""")


with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(SITE) else r.abort())
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(SITE + '/design.html')
    pg.wait_for_selector('#mw-stage.is-ready', timeout=15000)
    check('preview starts', pg.locator('#mw-stage canvas').count() == 1)
    pg.wait_for_function('MMStudio.view().refined', timeout=60000)
    check('picture is drawn (not blank)', canvas_has_picture(pg))
    check('high-quality pass finishes', pg.evaluate('MMStudio.view().refined'))
    check('page is not indexed', pg.locator('meta[name=robots][content=noindex]').count() == 1)
    check('typical room marked approximate', 'Using typical sizes' in pg.inner_text('#mw-body'))
    check('measurements hidden by default', pg.locator('#mw-overlay .dim').count() == 0)
    check('no badges on the picture', pg.locator('#mw-stage .mw-badge').count() == 0)
    pg.click('#mw-measure'); pg.wait_for_timeout(200)
    check('ruler shows measurements', pg.locator('#mw-overlay .dim').count() >= 3)
    check('wall width label shows ≈', '≈ 3600 mm' in pg.inner_html('#mw-overlay'))

    w = pg.locator('#f-room-width')
    w.fill('5000'); w.press('Enter'); pg.wait_for_timeout(200)
    check('wall width updates design', pg.evaluate('MMStudio.design.room.width') == 5000)
    check('wall width shown in measurements', '5000 mm' in pg.inner_html('#mw-overlay'))
    w.fill('50'); w.press('Enter'); pg.wait_for_timeout(200)
    check('too-small width is corrected to 1000', pg.evaluate('MMStudio.design.room.width') == 1000)
    pg.click('#mw-undo'); pg.wait_for_timeout(200)
    check('undo goes back to 5000', pg.evaluate('MMStudio.design.room.width') == 5000)
    pg.click('#mw-redo'); pg.wait_for_timeout(200)
    check('redo returns to 1000', pg.evaluate('MMStudio.design.room.width') == 1000)
    pg.click('#mw-undo'); pg.wait_for_timeout(200)
    pg.click('[data-step="10"][data-for="f-room-height"]'); pg.wait_for_timeout(200)
    check('plus button adds 10 mm', pg.evaluate('MMStudio.design.room.height') == 2410)

    for t in ['door', 'window', 'radiator', 'socket']:
        pg.click(f'[data-add="{t}"]'); pg.wait_for_timeout(150)
    check('four items added', pg.locator('.mw-item').count() == 4)
    check('door sits on the floor (no height-from-floor field)', pg.locator('#f-room-items-0-y').count() == 0)
    pg.fill('#f-room-items-1-x', '1900'); pg.press('#f-room-items-1-x', 'Enter'); pg.wait_for_timeout(200)
    check('window overlapping TV is flagged', pg.locator('.mw-step__dot').count() > 0)
    pg.click('[data-remove="1"]'); pg.wait_for_timeout(200)
    check('item removed', pg.locator('.mw-item').count() == 3)
    check('radiator under the soundbar is flagged too', pg.locator('.mw-step__dot').count() > 0)
    pg.fill('#f-room-items-1-x', '300'); pg.press('#f-room-items-1-x', 'Enter'); pg.wait_for_timeout(200)
    check('warning clears once fixed', not pg.locator('.mw-step__dot').count() > 0)
    pg.uncheck('[data-bool="room.approx"]'); pg.wait_for_timeout(200)
    check('approx note gone after unticking', 'Using typical sizes' not in pg.inner_text('#mw-body'))

    pg.click('#tab-tv'); pg.wait_for_timeout(200)
    check('TV tab opens', pg.locator('#tab-tv.is-on').count() == 1)
    pg.click('#tab-cabinets'); pg.wait_for_timeout(200)
    check('every step can be opened', pg.locator('#tab-cabinets.is-on').count() == 1 and 'Cabinets' in pg.inner_text('#mw-body'))
    pg.click('#tab-tv'); pg.wait_for_timeout(200)
    before = pg.evaluate('MMStudio.layout().tv.w')
    pg.click('[data-size="85"]'); pg.wait_for_timeout(200)
    after = pg.evaluate('MMStudio.layout().tv.w')
    check('85" TV is about 1882 mm wide', abs(after - 1882) <= 2 and after > before)
    pg.check('[data-bool="tv.custom"]'); pg.wait_for_timeout(200)
    pg.fill('#f-tv-w', '1500'); pg.press('#f-tv-w', 'Enter'); pg.wait_for_timeout(200)
    check('custom TV width used', pg.evaluate('MMStudio.layout().tv.w') == 1500)
    pg.uncheck('[data-bool="tv.custom"]'); pg.wait_for_timeout(200)
    slider = pg.locator('#s-tv-offsetX')
    slider.fill('400'); slider.dispatch_event('change'); pg.wait_for_timeout(200)
    check('TV moves right of centre', pg.evaluate('MMStudio.design.tv.offsetX') == 400)
    pg.click('[data-action="centre-tv"]'); pg.wait_for_timeout(200)
    check('Centre it resets offset', pg.evaluate('MMStudio.design.tv.offsetX') == 0)
    pg.click('[data-set="tv.soundbar"][data-value="none"]'); pg.wait_for_timeout(200)
    check('soundbar removed', pg.evaluate('MMStudio.layout().soundbar') is None)
    pg.click('[data-set="tv.on"][data-value="false"]'); pg.wait_for_timeout(200)
    check('No TV option works', pg.evaluate('MMStudio.layout().tv') is None and 'feature wall' in pg.inner_text('#mw-body'))
    pg.click('[data-set="tv.on"][data-value="true"]'); pg.wait_for_timeout(200)

    pg.click('#mw-measure'); pg.wait_for_timeout(200)
    check('Sizes off hides measurements', pg.locator('#mw-overlay .dim').count() == 0)
    pg.click('#mw-measure'); pg.wait_for_timeout(200)
    pg.click('[data-light="evening"]'); pg.wait_for_timeout(300)
    check('evening lighting on', pg.evaluate('MMStudio.view().light') == 'evening' and canvas_has_picture(pg))
    pg.click('#mw-zoom-in'); pg.wait_for_timeout(200)
    check('zoom in', pg.inner_text('#mw-zoom-level') == '140%')
    pg.click('#mw-zoom-fit'); pg.wait_for_timeout(200)
    check('fit resets zoom', pg.inner_text('#mw-zoom-level') == '100%')
    pg.click('#mw-full'); pg.wait_for_timeout(300)
    box = pg.locator('#mw-preview').bounding_box()
    check('full screen fills the window', box['width'] >= 1430 and box['height'] >= 890)
    check('toolbar sits below the picture', pg.locator('.mw-toolbar').bounding_box()['y'] >= pg.locator('#mw-stage').bounding_box()['y'] + pg.locator('#mw-stage').bounding_box()['height'] - 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('Escape leaves full screen', pg.locator('#mw-preview.is-full').count() == 0)

    # tap the TV in the preview to select it
    pg.click('#tab-room'); pg.wait_for_timeout(200)
    c = pg.evaluate("(() => { const t = MMStudio.layout().tv; const p = MMStudio.view().project(t.x + t.w / 2, t.y + t.h / 2, 60); return p; })()")
    sb = pg.locator('#mw-stage').bounding_box()
    pg.mouse.click(sb['x'] + c['x'], sb['y'] + c['y']); pg.wait_for_timeout(300)
    check('tapping the TV opens the TV tab', pg.locator('#tab-tv.is-on').count() == 1)
    check('selected TV is outlined', pg.locator('#mw-overlay .sel').count() == 1)

    pg.reload(); pg.wait_for_selector('#mw-stage.is-ready')
    check('design remembered after reload', pg.evaluate('MMStudio.design.room.width') == 5000 and pg.locator('.mw-restored').count() == 1)
    check('lighting remembered', pg.evaluate('MMStudio.view().light') == 'evening')
    pg.click('#tab-review'); pg.wait_for_timeout(200)
    check('review lists the wall', '5000 × 2410 mm' in pg.inner_text('#mw-body'))
    pg.click('[data-action="ask-reset"] >> nth=-1'); pg.wait_for_timeout(200)
    pg.click('[data-action="do-reset"]'); pg.wait_for_timeout(300)
    check('start again resets', pg.evaluate('MMStudio.design.room.width') == 3600 and pg.locator('#tab-room.is-on').count() == 1)
    check('no page errors', not errors)
    if errors: print(errors)

    # phone
    ph = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    ph.route('**/*', lambda r: r.continue_() if r.request.url.startswith(SITE) else r.abort())
    mp = ph.new_page()
    perr = []
    mp.on('pageerror', lambda e: perr.append(str(e)))
    mp.goto(SITE + '/design.html')
    mp.wait_for_selector('#mw-stage.is-ready', timeout=15000)
    check('phone: no sideways scrolling', mp.evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
    pb = mp.locator('#mw-preview').bounding_box()
    check('phone: preview full width', pb['width'] >= 389)
    mp.evaluate('window.scrollTo(0, 900)'); mp.wait_for_timeout(300)
    check('phone: preview stays visible while scrolling', mp.locator('#mw-preview').bounding_box()['y'] >= 0 and mp.locator('#mw-preview').bounding_box()['y'] < 120)
    check('phone: picture drawn', canvas_has_picture(mp))
    check('phone: no page errors', not perr)

    # the rest of the site is unchanged
    hp = ctx.new_page()
    hp.goto(SITE + '/')
    check('homepage does not link to the hidden studio yet', hp.locator('a[href*="design"]').count() == 0)
    b.close()

passed = sum(1 for _, ok in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
raise SystemExit(0 if passed == len(results) else 1)
