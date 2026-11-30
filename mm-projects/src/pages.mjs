// Page definitions: which sections appear on each page, in order.
import { esc, fill } from './lib/html.mjs';
import { icon } from './lib/icons.mjs';
import { documentShell } from './components/layout.mjs';
import { button, sectionHeading, img } from './components/ui.mjs';
import { hero, studioSection, servicesSection, projectsSection, beforeAfterSection, aboutSection, quoteSection, reviewsSection } from './components/sections.mjs';

export function homePage(ctx) {
  const { settings } = ctx;
  return documentShell(ctx, {
    title: settings.seo.homeTitle,
    description: settings.seo.homeDescription,
    path: '',
    body: [hero(ctx), studioSection(ctx), quoteSection(ctx), projectsSection(ctx), beforeAfterSection(ctx), servicesSection(ctx), reviewsSection(ctx), aboutSection(ctx)].filter(Boolean).join('\n'),
  });
}

function pageBanner({ eyebrow, heading, intro }) {
  return `<section class="page-banner">
  <div class="container">
    ${eyebrow ? `<p class="eyebrow eyebrow--light">${esc(eyebrow)}</p>` : ''}
    <h1 class="page-banner__title">${esc(heading)}</h1>
    ${intro ? `<p class="page-banner__intro">${esc(intro)}</p>` : ''}
  </div>
</section>`;
}

export function servicesPage(ctx) {
  const { settings, text, services } = ctx;
  const t = text.servicesPage;
  const rows = services
    .map((s, i) => `<article class="service-row${i % 2 ? ' service-row--flip' : ''}" id="${esc(s.id)}" aria-labelledby="${esc(s.id)}-title">
  <div class="service-row__media">${img(ctx, { src: s.image, alt: s.imageAlt, sizes: '(min-width: 1024px) 560px, 100vw' })}<span class="service-card__icon">${icon(s.icon, { size: 18 })}</span></div>
  <div class="service-row__body">
    <h2 id="${esc(s.id)}-title">${esc(s.title)}</h2>
    <p class="service-row__summary">${esc(s.summary)}</p>
    <p>${esc(s.details)}</p>
    <h3>${esc(t.listHeading)}</h3>
    <ul class="tick-list" role="list">${s.includes.map((x) => `<li>${icon('check', { size: 18 })}<span>${esc(x)}</span></li>`).join('')}</ul>
    ${button({ href: 'index.html#quote', label: text.hero.button, arrow: true })}
  </div>
</article>`)
    .join('\n');
  return documentShell(ctx, {
    title: settings.seo.servicesTitle,
    description: settings.seo.servicesDescription,
    path: 'services.html',
    body: `${pageBanner(t)}
<div class="section services-page"><div class="container">
  <nav class="jump-links" aria-label="Services on this page"><ul role="list">${services.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.title)}</a></li>`).join('')}</ul></nav>
  ${rows}
</div></div>
<section class="cta-band">
  <div class="container cta-band__inner">
    <div><h2>${esc(t.ctaHeading)}</h2><p>${esc(t.ctaText)}</p></div>
    ${button({ href: 'index.html#quote', label: text.hero.button, arrow: true })}
  </div>
</section>`,
  });
}

export function privacyPage(ctx) {
  const { settings, privacy } = ctx;
  const f = (s) => esc(fill(s, settings));
  const sections = privacy.sections
    .map((s) => `<section>
  <h2>${f(s.heading)}</h2>
  ${(s.paragraphs || []).map((p) => `<p>${f(p)}</p>`).join('\n')}
  ${s.list && s.list.length ? `<ul>${s.list.map((li) => `<li>${f(li)}</li>`).join('')}</ul>` : ''}
  ${[].concat(s.after || []).map((p) => `<p>${f(p)}</p>`).join('\n')}
</section>`)
    .join('\n');
  return documentShell(ctx, {
    title: `${privacy.title} | ${settings.business.name}`,
    description: `How ${settings.business.name} collects and uses personal information.`,
    path: 'privacy.html',
    body: `${pageBanner({ heading: privacy.title, intro: `Last updated: ${privacy.lastUpdated}` })}
<div class="section"><div class="container prose">
  <p class="prose__lead">${f(privacy.intro)}</p>
  ${sections}
</div></div>`,
  });
}

export function notFoundPage(ctx) {
  return documentShell(ctx, {
    title: `Page not found | ${ctx.settings.business.name}`,
    description: 'This page could not be found.',
    path: '404.html',
    noindex: true,
    body: `${pageBanner({ heading: 'Page not found', intro: 'Sorry, that page does not exist or has moved.' })}
<div class="section"><div class="container">${button({ href: 'index.html', label: 'Back to the homepage', arrow: true })}</div></div>`,
  });
}

// Media Wall Design Studio. Hidden (not linked, not indexed) until "live" is ticked in Business settings.
export function designPage(ctx) {
  const { settings } = ctx;
  const v = ctx.studioVersion;
  const ic = (d, size = 20) => `<svg class="mw-i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    cube: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
    layers: '<path d="m12 4 8 4-8 4-8-4z"/><path d="m4 12 8 4 8-4M4 16l8 4 8-4"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    ruler: '<path d="M3 15.5 15.5 3 21 8.5 8.5 21z"/><path d="m7 12 2 2M10 9l2 2M13 6l2 2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  };
  const img = ctx.imageSizes['images/studio/media-wall-hero.jpg'] || { width: 1302, height: 645 };
  return documentShell(ctx, {
    title: `Design Studio | ${settings.business.name}`,
    description: 'Design your own bespoke media or feature wall and see it come to life as you choose.',
    path: 'design.html',
    noindex: !ctx.studioLive,
    head: `<link rel="stylesheet" href="assets/studio-${v}/studio.css">
<script type="module" src="assets/studio-${v}/studio.js"></script>`,
    body: `<section class="mw-hero" aria-labelledby="mw-title">
  <picture class="mw-hero__media"><source type="image/webp" srcset="images/studio/media-wall-hero.webp"><img src="images/studio/media-wall-hero.jpg" alt="" width="${img.width}" height="${img.height}" fetchpriority="high"></picture>
  <div class="container mw-hero__inner">
    <p class="eyebrow eyebrow--light">MM Projects Design Studio</p>
    <h1 class="mw-hero__title" id="mw-title">Your Wall. Your Way.</h1>
    <p class="mw-hero__intro">Design your own bespoke media or feature wall. Explore premium materials, customise your layout and see your ideas come to life as you go.</p>
    <a class="btn btn--primary mw-hero__btn" href="#mw">Start Designing${ic('<path d="M5 12h14M13 6l6 6-6 6"/>', 18)}</a>
    <ul class="mw-features" role="list">
      <li>${ic(I.cube, 22)}<span>Live preview</span></li>
      <li>${ic(I.layers, 22)}<span>Premium materials</span></li>
      <li>${ic(I.pencil, 22)}<span>Made to measure</span></li>
    </ul>
  </div>
</section>
<section class="mw" id="mw" aria-label="Design your media wall" data-api="${esc(ctx.studioApi || '')}" data-phone="${esc(settings.contact.phoneDisplay || '')}" data-site="${esc(settings.siteUrl || '')}" data-business="${esc(settings.business.name)}" data-privacy="privacy.html">
  <h2 class="mw-heading"><span>Design your media wall</span></h2>
  <div class="mw__grid">
    <nav class="mw-nav" id="mw-tabs" role="tablist" aria-label="Design steps" aria-orientation="vertical"></nav>
    <div class="mw-view" id="mw-preview">
      <div class="mw-stage" id="mw-stage">
        <svg class="mw-overlay" id="mw-overlay" aria-hidden="true"></svg>
        <div class="mw-loading" id="mw-loading"><span class="mw-spinner" aria-hidden="true"></span><p>Setting up your room…</p></div>
      </div>
      <div class="mw-toolbar" role="toolbar" aria-label="Preview controls">
        <div class="mw-tgroup">
          <button type="button" class="mw-tbtn" id="mw-undo" aria-label="Undo" title="Undo" disabled>${ic(I.undo)}</button>
          <button type="button" class="mw-tbtn" id="mw-redo" aria-label="Redo" title="Redo" disabled>${ic(I.redo)}</button>
        </div>
        <div class="mw-tgroup">
          <button type="button" class="mw-tbtn" id="mw-zoom-out" aria-label="Zoom out" title="Zoom out">${ic(I.minus)}</button>
          <button type="button" class="mw-tbtn mw-tbtn--num" id="mw-zoom-fit" aria-label="Fit the whole wall" title="Fit the whole wall"><span id="mw-zoom-level">100%</span></button>
          <button type="button" class="mw-tbtn" id="mw-zoom-in" aria-label="Zoom in" title="Zoom in">${ic(I.plus)}</button>
        </div>
        <div class="mw-tgroup mw-tgroup--end">
          <button type="button" class="mw-tbtn" id="mw-measure" aria-pressed="false" aria-label="Show measurements" title="Show measurements">${ic(I.ruler)}</button>
          <div class="mw-seg-mini" role="radiogroup" aria-label="Lighting">
            <button type="button" role="radio" class="mw-tbtn" data-light="day" aria-checked="true" aria-label="Daytime" title="Daytime">${ic(I.sun)}</button>
            <button type="button" role="radio" class="mw-tbtn" data-light="evening" aria-checked="false" aria-label="Evening" title="Evening">${ic(I.moon)}</button>
          </div>
          <button type="button" class="mw-tbtn" id="mw-full" aria-label="Full screen" title="Full screen">${ic(I.expand)}</button>
        </div>
      </div>
    </div>
    <div class="mw-panel" id="mw-panel">
      <div class="mw-body" id="mw-body" role="tabpanel"></div>
      <div class="mw-toast" id="mw-toast" role="status" aria-live="polite" hidden></div>
      <div class="mw-foot" id="mw-foot"></div>
    </div>
  </div>
  <p class="mw-disclaimer">Designs are for inspiration and planning, and are subject to a site survey, final measurements and installation requirements. Pictures are computer-generated.</p>
</section>`,
  });
}
