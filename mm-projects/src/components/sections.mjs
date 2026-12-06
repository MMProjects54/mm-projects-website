// Homepage sections. Each takes the shared context and returns HTML.
import { esc, telHref, whatsappHref, parseTally, dims } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { button, sectionHeading, img, serviceCard, galleryTile, beforeAfter, reviewCard, tallyEmbed, placeholderTag } from './ui.mjs';

export function hero(ctx) {
  const h = ctx.text.hero;
  const pic = h.image ? `<picture class="hero__media" aria-hidden="true">${h.imageDesktop ? `<source media="(min-width: 760px)" srcset="${esc(h.imageDesktop)}">` : ''}<img src="${esc(h.image)}" alt="" ${dims(ctx, h.image)} fetchpriority="high" decoding="async"></picture>` : '';
  return `<section class="hero${h.image ? ' hero--image' : ''}" id="top" aria-labelledby="hero-title">
  ${pic}
  <div class="container hero__inner">
    <div class="hero__content">
      ${h.location || h.eyebrow ? `<p class="hero__location">${esc(h.location || h.eyebrow)}</p>` : ''}
      <h1 class="hero__title" id="hero-title">${esc(h.heading)}</h1>
      ${h.subheading ? `<p class="hero__sub">${esc(h.subheading)}</p>` : ''}
      ${button({ href: '#quote', label: h.button, className: 'hero__cta' })}
    </div>
  </div>
</section>`;
}

/** Homepage invitation to the Design Studio (shown once it's switched on in Business settings). */
export function studioSection(ctx) {
  if (!ctx.studioLive) return '';
  const pic = 'images/studio/media-wall-hero.jpg';
  return `<section class="section studio-cta" aria-labelledby="studio-cta-title">
  <div class="container studio-cta__inner">
    <div class="studio-cta__content">
      <p class="eyebrow">MM Projects Design Studio</p>
      <h2 class="section-title" id="studio-cta-title">Your Wall. Your Way.</h2>
      <p class="section-intro">Design your own bespoke media or feature wall. Explore premium materials, customise your layout and see your ideas come to life in real time.</p>
      ${button({ href: 'design.html', label: 'Start Designing', arrow: true, className: 'studio-cta__btn' })}
    </div>
    <figure class="studio-cta__media">
      <picture><source type="image/webp" srcset="images/studio/media-wall-hero.webp">${img(ctx, { src: pic, alt: 'Example media wall design with walnut slat panels, a stone backboard and floating cabinets', sizes: '(min-width: 900px) 55vw, 100vw' })}</picture>
      <figcaption class="studio-cta__tag">${icon('image', { size: 14 })}Example design</figcaption>
    </figure>
  </div>
</section>`;
}

export function servicesSection(ctx) {
  const t = ctx.text.services;
  return `<section class="section services" id="services" aria-labelledby="services-title">
  <div class="container">
    <div class="section-head">
      ${sectionHeading({ eyebrow: t.eyebrow, heading: t.heading, intro: t.intro, id: 'services-title' })}
      ${t.viewAll ? `<a class="text-link section-head__link" href="services.html">${esc(t.viewAll)}${icon('arrowRight', { size: 16 })}</a>` : ''}
    </div>
    <ul class="services__grid" role="list">
      ${ctx.services.map((s) => serviceCard(ctx, s)).join('\n')}
    </ul>
  </div>
</section>`;
}

export function projectsSection(ctx) {
  const t = ctx.text.projects;
  const { gallery } = ctx.projects;
  const insta = ctx.settings.social.instagram;
  return `<section class="section projects" id="projects" aria-labelledby="projects-title">
  <div class="container">
    <div class="section-head">
      ${sectionHeading({ eyebrow: t.eyebrow, heading: t.heading, intro: t.intro, id: 'projects-title' })}
      ${insta ? `<a class="text-link text-link--light section-head__link" href="${esc(insta)}" target="_blank" rel="noopener">${esc(t.viewMore)}${icon('arrowRight', { size: 16 })}</a>` : ''}
    </div>
    <ul class="gallery" role="list" data-gallery>
      ${gallery.map((p, i) => galleryTile(ctx, p, i, t.placeholderLabel)).join('\n')}
    </ul>
  </div>
  <script type="application/json" id="gallery-data">${JSON.stringify(gallery.map((p) => ({ src: p.image, alt: p.alt, caption: [p.title, p.location].filter(Boolean).join(' · ') + (p.placeholder ? ` (${t.placeholderLabel})` : '') }))).replace(/</g, '\\u003c')}</script>
</section>`;
}

export function beforeAfterSection(ctx) {
  const t = ctx.text.projects;
  const pairs = ctx.projects.beforeAfter;
  if (!pairs.length) return '';
  return `<section class="section before-after-section" id="before-after" aria-labelledby="before-after-title">
  <div class="container before-after">
    <div class="before-after__intro">
      ${sectionHeading({ eyebrow: t.beforeAfterEyebrow, heading: t.beforeAfterHeading, intro: t.beforeAfterIntro, id: 'before-after-title' })}
    </div>
    <div class="before-after__list">${pairs.map((p) => beforeAfter(ctx, p, t.placeholderLabel)).join('\n')}</div>
  </div>
</section>`;
}

export function aboutSection(ctx) {
  const t = ctx.text.about;
  const areas = ctx.settings.business.areasCovered || [];
  const points = (t.points || []).filter((p) => p && p.title);
  return `<section class="section about" id="about" aria-labelledby="about-title">
  <div class="container about__inner${t.image ? '' : ' about__inner--text'}">
    ${t.image ? `<div class="about__media">
      ${img(ctx, { src: t.image, alt: t.imageAlt, sizes: '(min-width: 1024px) 480px, 100vw' })}
      ${t.imageIsPlaceholder ? placeholderTag(ctx.text.projects.placeholderLabel) : ''}
    </div>` : ''}
    <div class="about__content">
      ${sectionHeading({ eyebrow: t.eyebrow, heading: t.heading, id: 'about-title' })}
      ${(t.paragraphs || []).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('\n')}
      ${points.length ? `<ul class="about__points" role="list">${points.map((p) => `<li>${esc(p.title)}</li>`).join('')}</ul>` : ''}
      ${areas.length ? `<p class="about__areas">Areas we cover: ${areas.map(esc).join(', ')}</p>` : ''}
    </div>
  </div>
</section>`;
}

function siteVisitButton(ctx) {
  const { settings, text } = ctx;
  if (settings.booking.url) {
    const cal = String(settings.booking.url).match(/^https:\/\/(?:app\.)?cal\.com\/([^?#]+)/);
    const calAttr = cal ? ` data-cal-booking="${esc(cal[1].replace(/\/$/, ''))}"` : '';
    return button({ href: settings.booking.url, label: text.siteVisit.button, arrow: true, attrs: `target="_blank" rel="noopener"${calAttr}` });
  }
  const tally = parseTally(settings.tally.siteVisitForm || settings.tally.enquiryForm);
  return button({ href: tally ? tally.shareUrl : '#contact', label: text.siteVisit.button, arrow: true, attrs: 'data-open-dialog="site-visit-dialog"' });
}

export function quoteSection(ctx) {
  const { settings, text } = ctx;
  const q = text.quote;
  const sv = text.siteVisit;
  const c = text.contact;
  const steps = (q.steps || []).filter((x) => x && x.text);
  return `<section class="quote" id="quote" aria-labelledby="quote-title">
  <div class="container quote__grid">
    <div class="quote__intro">
      ${sectionHeading({ eyebrow: q.eyebrow, heading: q.heading, intro: q.intro, id: 'quote-title' })}
      ${steps.length ? `<ol class="quote__steps" role="list">
        ${steps.map((x, i) => `<li><span class="quote__n">${String(i + 1).padStart(2, '0')}</span><span>${esc(x.text.trim())}</span></li>`).join('\n')}
      </ol>` : ''}
    </div>
    ${parseTally(settings.tally.enquiryForm)
      ? `<div class="quote__form quote__form--live" data-form-panel>
      <div class="form-toggle">
        <h3 class="form-toggle__title">${esc(q.formHeading || 'Send us your project details')}</h3>
        ${q.formText ? `<p class="form-toggle__text">${esc(q.formText)}</p>` : ''}
        <button type="button" class="btn form-toggle__btn" aria-expanded="true" aria-controls="enquiry-form" data-form-toggle data-open="${esc(q.formOpenButton || 'Start your enquiry')}" data-close="${esc(q.formCloseButton || 'Hide form')}">
          <span>${esc(q.formCloseButton || 'Hide form')}</span>${icon('chevronDown', { size: 18, className: 'form-toggle__chevron' })}
        </button>
      </div>
      <div class="form-panel" id="enquiry-form">
        ${tallyEmbed(ctx, settings.tally.enquiryForm, { title: q.formTitle })}
      </div>
    </div>`
      : `<div class="quote__form">
      ${tallyEmbed(ctx, settings.tally.enquiryForm, { title: q.formTitle })}
    </div>`}
    <div class="quote__aside">
      <div class="consult" id="site-visit">
        <h3 class="quote__h">${esc(sv.heading)}</h3>
        ${sv.intro ? `<p>${esc(sv.intro)}</p>` : ''}
        ${siteVisitButton(ctx)}
        ${sv.note ? `<p class="consult__note">${esc(sv.note)}</p>` : ''}
      </div>
      <div class="chat" id="contact">
        <h3 class="quote__h">${esc(c.heading)}</h3>
        ${c.intro ? `<p>${esc(c.intro)}</p>` : ''}
        <div class="chat__actions">
          ${button({ href: whatsappHref(settings), label: c.whatsappButton, iconLeft: 'whatsapp', variant: 'outline', attrs: 'target="_blank" rel="noopener"' })}
          ${button({ href: telHref(settings), label: settings.contact.phoneDisplay, iconLeft: 'phone', variant: 'outline' })}
        </div>
      </div>
    </div>
  </div>
</section>`;
}

/** Checkatrade's official "Review us on Checkatrade" button (their script draws it where it sits). */
function checkatradeButton(settings) {
  const c = settings.checkatrade || {};
  if (!c.uniqueName || !/^[a-z0-9_-]+$/i.test(c.uniqueName)) return '';
  const config = { companyId: String(c.companyId || ''), uniqueName: c.uniqueName, theme: ['white', 'blue', 'red'].includes(c.theme) ? c.theme : 'white' };
  const reviewUrl = `https://www.checkatrade.com/give-feedback/trades/${encodeURIComponent(c.uniqueName)}`;
  return `<div class="reviews__checkatrade">
      <script>window._checkatradeConfig = ${JSON.stringify(config).replace(/</g, '\\u003c')};</script>
      <script src="https://www.checkatrade.com/static/js/widget.js"></script>
      <noscript><a href="${esc(reviewUrl)}" target="_blank" rel="noopener">Review us on Checkatrade</a></noscript>
    </div>`;
}

export function reviewsSection(ctx) {
  const t = ctx.text.reviews;
  const items = ctx.reviews.filter((r) => r && r.text);
  const slides = items.length ? items : [null];
  return `<section class="section reviews" id="reviews" aria-labelledby="reviews-title">
  <div class="container reviews__inner">
    ${sectionHeading({ eyebrow: t.eyebrow, heading: t.heading, intro: t.intro, id: 'reviews-title', className: 'reviews__head' })}
    <div class="testimonials" data-testimonials aria-roledescription="carousel" aria-label="Customer reviews">
      <div class="testimonials__track" aria-live="polite">
        ${slides.map((r, i) => reviewCard(r, t, { index: i, total: slides.length })).join('\n')}
      </div>
      ${slides.length > 1 ? `<div class="testimonials__controls">
        <button type="button" class="testimonials__arrow" data-t-prev aria-label="Previous review">${icon('chevronLeft', { size: 20 })}</button>
        <div class="testimonials__dots" role="group" aria-label="Choose a review">${slides.map((_, i) => `<button type="button" class="testimonials__dot" data-t-go="${i}" aria-label="Review ${i + 1} of ${slides.length}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('')}</div>
        <button type="button" class="testimonials__arrow" data-t-next aria-label="Next review">${icon('chevronRight', { size: 20 })}</button>
      </div>` : ''}
    </div>
    ${ctx.settings.reviewsLink ? `<p class="reviews__link"><a class="text-link" href="${esc(ctx.settings.reviewsLink)}" target="_blank" rel="noopener">${esc(t.leaveReview)}${icon('arrowRight', { size: 16 })}</a></p>` : ''}
    ${checkatradeButton(ctx.settings)}
  </div>
</section>`;
}
