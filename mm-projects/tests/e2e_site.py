"""
Website (homepage, services, privacy): checks that the refined design keeps everything working.
  PORT=8095 node src/serve.mjs   then   python3 tests/e2e_site.py
"""
import json, re, sys
from playwright.sync_api import sync_playwright, expect

SITE = 'http://localhost:8095'
results = []
def check(c, label): results.append((bool(c), label)); print(('PASS ' if c else 'FAIL ') + label)

with sync_playwright() as p:
    b = p.chromium.launch()
    for vp, label in [({'width': 1440, 'height': 900}, 'desktop'), ({'width': 390, 'height': 844}, 'phone')]:
        ctx = b.new_context(viewport=vp, is_mobile=label == 'phone', has_touch=label == 'phone')
        ctx.route(re.compile(r'https://(tally\.so|app\.cal\.com|cal\.com|www\.checkatrade\.com)/.*'), lambda r: r.abort())
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(SITE + '/')
        # Header: logo exactly centred
        box = pg.locator('.site-header__mark').bounding_box()
        check(abs(box['x'] + box['width'] / 2 - vp['width'] / 2) < 1, f'{label}: logo centred in the header')
        check(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{label}: no sideways scrolling')
        # Hero button
        check(pg.locator('.hero__cta').inner_text().strip() == 'Start Your Project', f'{label}: hero button says Start Your Project')
        r = pg.evaluate("getComputedStyle(document.querySelector('.hero__cta')).borderRadius")
        check(r in ('5px',), f'{label}: subtly rounded buttons ({r})')
        if label == 'phone':
            pg.click('.menu-toggle'); expect(pg.locator('#mobile-menu')).to_be_visible()
            links = pg.locator('#mobile-menu ul a').all_inner_texts()
            check(links == ['Home', 'Request a Quote', 'Recent Projects', 'Our Services', 'About Us', 'Contact'], 'phone: menu keeps every link')
            check(pg.locator('#mobile-menu a[href^="tel:"]').count() == 1 and pg.locator('#mobile-menu a[href*="wa.me"]').count() == 1, 'phone: call and WhatsApp in the menu')
            pg.click('#mobile-menu a[href="#services"]'); expect(pg.locator('#mobile-menu')).to_be_hidden()
            check(True, 'phone: menu closes after choosing a link')
        else:
            check(pg.locator('.main-nav a').count() == 4 and pg.locator('.site-header__cta').is_visible(), 'desktop: links and Start Your Project in the header')
        # Start Your Project opens the enquiry form
        pg.click('.hero__cta')
        expect(pg.locator('#enquiry-form')).to_be_visible()
        check(pg.locator('#enquiry-form iframe[data-tally-src*="tally.so"]').count() == 1, f'{label}: enquiry form opens from Start Your Project')
        check(pg.locator('[data-cal-booking]').count() >= 1, f'{label}: site survey booking button kept')
        check(pg.locator('#contact a[href*="wa.me"]').count() == 1 and pg.locator('#contact a[href^="tel:"]').count() == 1, f'{label}: WhatsApp and phone buttons kept')
        # Services
        hrefs = pg.locator('.service-card__link').evaluate_all('els => els.map(e => e.getAttribute("href"))')
        check(len(hrefs) == 6 and all(h.startswith('services.html#') for h in hrefs), f'{label}: 6 services link to their pages')
        check(pg.locator('.service-card__text').count() == 0, f'{label}: services show the name only')
        cols = pg.evaluate("getComputedStyle(document.querySelector('.services__grid')).gridTemplateColumns.split(' ').length")
        check(cols == (2 if label == 'phone' else 3), f'{label}: services in {cols} columns')
        # Gallery lightbox
        pg.locator('.gallery__button').first.scroll_into_view_if_needed(); pg.locator('.gallery__button').first.click()
        expect(pg.locator('#lightbox')).to_be_visible(); pg.keyboard.press('Escape')
        check(True, f'{label}: project gallery opens')
        # Before and after
        rng = pg.locator('.ba__range').first
        rng.scroll_into_view_if_needed(); rng.fill('20')
        check(pg.evaluate("document.querySelector('.ba__frame').style.getPropertyValue('--pos')") == '20%', f'{label}: before and after slider works')
        # Reviews
        n = pg.locator('[data-t-slide]').count()
        check(n == 3, f'{label}: all 3 reviews kept')
        check(pg.locator('[data-t-slide].is-active').count() == 1, f'{label}: one review at a time')
        pg.locator('[data-t-next]').scroll_into_view_if_needed(); pg.click('[data-t-next]')
        check(pg.locator('[data-t-slide]').nth(1).get_attribute('class').find('is-active') >= 0, f'{label}: next review')
        pg.click('[data-t-go="2"]')
        check(pg.locator('[data-t-go="2"]').get_attribute('aria-current') == 'true', f'{label}: dots choose a review')
        # SEO
        check(pg.title().startswith('Home Improvements') or len(pg.title()) > 10, f'{label}: page title kept')
        check(pg.locator('meta[name=description]').count() == 1 and pg.locator('link[rel=canonical]').count() == 1 and pg.locator('script[type="application/ld+json"]').count() == 1, f'{label}: Google details kept')
        check(pg.locator('h1').count() == 1, f'{label}: one main heading')
        # Services page
        pg.goto(SITE + '/services.html#bespoke-joinery'); pg.wait_for_timeout(300)
        check(pg.locator('.service-row').count() == 6, f'{label}: services page has all 6 services')
        check(pg.locator('#bespoke-joinery').count() == 1, f'{label}: service links land on the right service')
        check(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{label}: services page fits')
        pg.goto(SITE + '/privacy.html')
        check(pg.locator('h1').count() == 1, f'{label}: privacy page works')
        check(not errs, f'{label}: no script errors' + (f' {errs[:2]}' if errs else ''))
        ctx.close()
    b.close()
fails = [l for ok, l in results if not ok]
print(f'\n{len(results) - len(fails)}/{len(results)} checks passed')
sys.exit(1 if fails else 0)
