// Media Wall Studio: "Send your design" on the Review step.
// Sends the design, contact details and up to 8 room photos to MM Projects.
// No prices are shown or calculated here: every wall is quoted after a survey.

export const BUDGETS = ['Under £2,000', '£2,000 to £4,000', '£4,000 to £7,000', '£7,000 to £10,000', 'Over £10,000', 'Not sure yet'];
export const TIMEFRAMES = ['As soon as possible', 'Within 1 month', '1 to 3 months', '3 to 6 months', 'Just exploring ideas'];
const MAX_PHOTOS = 8;
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/;
const POSTCODE_RE = /^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$/;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function newRef() {
  const b = new Uint8Array(15);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Form state kept between redraws of the panel (in memory only). */
export function newForm() {
  return { name: '', email: '', phone: '', postcode: '', budget: '', timeframe: '', notes: '', consent: false, website: '', photos: [], errors: {}, status: '', message: '', ref: null, started: Date.now(), sent: null, show: false };
}

export function tidyPostcode(v) {
  const s = String(v || '').toUpperCase().replace(/\s+/g, '').slice(0, 8);
  return s.length >= 5 ? `${s.slice(0, -3)} ${s.slice(-3)}` : s;
}

export function validate(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Please enter your name';
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Please enter a valid email address';
  const digits = f.phone.replace(/\D/g, '');
  if (!/^[+0-9 ()-]{7,30}$/.test(f.phone.trim()) || digits.length < 9 || digits.length > 15) e.phone = 'Please enter a valid phone number';
  if (!POSTCODE_RE.test(tidyPostcode(f.postcode))) e.postcode = 'Please enter a valid UK postcode';
  if (!BUDGETS.includes(f.budget)) e.budget = 'Please choose a budget';
  if (!TIMEFRAMES.includes(f.timeframe)) e.timeframe = 'Please choose a timeframe';
  if (!f.consent) e.consent = 'Please tick to agree so we can contact you';
  return e;
}

const field = (f, name, label, input, hint = '') => `<div class="mw-ff${f.errors[name] ? ' has-error' : ''}">
  <label for="e-${name}">${label}</label>${input}
  ${f.errors[name] ? `<p class="mw-ff__err" id="e-${name}-err">${esc(f.errors[name])}</p>` : hint ? `<p class="mw-hint">${hint}</p>` : ''}
</div>`;
const described = (f, name) => (f.errors[name] ? ` aria-invalid="true" aria-describedby="e-${name}-err"` : '');

/** The Review step's send section. */
export function enquiryHtml(f, { privacyUrl = 'privacy.html', phone = '' } = {}) {
  if (f.sent && !f.show) {
    return `<div class="mw-sent" role="status">
      <span class="mw-sent__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
      <h3 class="mw-h3">Thanks${f.sent.name ? `, ${esc(f.sent.name.split(' ')[0])}` : ''}. Your design is with us.</h3>
      <p>We’ll look over it and be in touch, usually within 2 working days, to talk it through and arrange a free site survey.${f.sent.reference ? ` Your reference is <strong>MW-${esc(String(f.sent.reference).padStart(4, '0'))}</strong>.` : ''}</p>
      ${f.sent.photosFailed ? `<p class="mw-ff__err">Some photos didn’t upload. Don’t worry, you can send them when we call${phone ? ` or text them to ${esc(phone)}` : ''}.</p>` : ''}
      <div class="mw-sent__btns">
        <button type="button" class="btn btn--outline" data-action="pdf">Download my design (PDF)</button>
        <button type="button" class="mw-link" data-action="send-again">Changed your design? Send the new version</button>
      </div>
    </div>`;
  }
  const busy = f.status === 'sending';
  return `<form class="mw-form" id="mw-enquiry" novalidate>
    <p class="mw-hint mw-form__intro">Send it to us for a free, no-obligation quote. We’ll review your design, call you to talk it through and arrange a free site survey. Every wall is made to measure, so prices are confirmed after the survey.</p>
    <div class="mw-form__grid">
      ${field(f, 'name', 'Your name', `<input id="e-name" name="name" autocomplete="name" maxlength="100" value="${esc(f.name)}"${described(f, 'name')}>`)}
      ${field(f, 'email', 'Email', `<input id="e-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="200" value="${esc(f.email)}"${described(f, 'email')}>`)}
      ${field(f, 'phone', 'Phone', `<input id="e-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="30" value="${esc(f.phone)}"${described(f, 'phone')}>`)}
      ${field(f, 'postcode', 'Postcode', `<input id="e-postcode" name="postcode" autocomplete="postal-code" autocapitalize="characters" maxlength="8" value="${esc(f.postcode)}"${described(f, 'postcode')}>`)}
      ${field(f, 'budget', 'Rough budget', `<select id="e-budget" name="budget"${described(f, 'budget')}><option value="">Choose…</option>${BUDGETS.map((b) => `<option${b === f.budget ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`)}
      ${field(f, 'timeframe', 'When would you like it?', `<select id="e-timeframe" name="timeframe"${described(f, 'timeframe')}><option value="">Choose…</option>${TIMEFRAMES.map((t) => `<option${t === f.timeframe ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`)}
    </div>
    ${field(f, 'notes', 'Anything else? <span class="mw-opt">(optional)</span>', `<textarea id="e-notes" name="notes" rows="3" maxlength="2000" placeholder="For example, sockets to move, your TV model, or ideas you like">${esc(f.notes)}</textarea>`)}
    <div class="mw-ff">
      <span class="mw-label" id="e-photos-l">Photos of your room <span class="mw-opt">(optional, up to ${MAX_PHOTOS})</span></span>
      <ul class="mw-photos" role="list">${f.photos.map((p, i) => `<li class="mw-photo"><img src="${p.url}" alt="Photo ${i + 1}"><button type="button" class="mw-photo__x" data-remove-photo="${i}" aria-label="Remove photo ${i + 1}">×</button></li>`).join('')}
        ${f.photos.length < MAX_PHOTOS ? `<li><label class="mw-photo mw-photo--add"><input type="file" id="e-photos" accept="image/*" multiple aria-labelledby="e-photos-l" class="mw-visually-hidden"><span aria-hidden="true">+</span><span>Add photos</span></label></li>` : ''}
      </ul>
      ${f.errors.photos ? `<p class="mw-ff__err">${esc(f.errors.photos)}</p>` : '<p class="mw-hint">A straight-on photo of the wall helps us most.</p>'}
    </div>
    <div class="mw-hp" aria-hidden="true"><label for="e-website">Leave this empty</label><input id="e-website" name="website" tabindex="-1" autocomplete="off" value="${esc(f.website)}"></div>
    <div class="mw-ff${f.errors.consent ? ' has-error' : ''}">
      <label class="mw-check"><input type="checkbox" id="e-consent" name="consent"${f.consent ? ' checked' : ''}${described(f, 'consent')}>
        <span>I’m happy for MM Projects to contact me about my design. We’ll use your details only for this enquiry. See our <a href="${esc(privacyUrl)}" target="_blank" rel="noopener">privacy notice</a>.</span></label>
      ${f.errors.consent ? `<p class="mw-ff__err" id="e-consent-err">${esc(f.errors.consent)}</p>` : ''}
    </div>
    ${f.message ? `<p class="mw-form__msg${f.status === 'error' ? ' is-error' : ''}" role="${f.status === 'error' ? 'alert' : 'status'}">${esc(f.message)}</p>` : ''}
    <div class="mw-form__btns">
      <button type="submit" class="btn btn--primary"${busy ? ' disabled aria-busy="true"' : ''}>${busy ? 'Sending…' : 'Send my design'}</button>
      <button type="button" class="btn btn--outline" data-action="pdf">Download (PDF)</button>
    </div>
  </form>`;
}

/** Shrinks a photo to at most 2000 px (JPEG) so it uploads quickly on a phone. */
export async function preparePhoto(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Please choose photos (JPEG, PNG or HEIC).');
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (blob && blob.size <= MAX_BYTES) return blob;
  } catch { /* the browser can't read it (e.g. HEIC outside Safari): send the original */ }
  const type = String(file.type || '').toLowerCase();
  if (!TYPES.includes(type)) throw new Error('That photo type isn’t supported. Please use JPEG, PNG or HEIC.');
  if (file.size > MAX_BYTES) throw new Error('Each photo must be under 10 MB.');
  return file;
}

async function postJson(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { ok: res.ok, status: res.status, data: data || {} };
}

/**
 * Sends everything. onProgress(text) reports what's happening.
 * Returns { ok, reference, photosFailed } or { ok: false, message, fields }.
 */
export async function sendDesign(api, f, { design, summary, takeoff, preview }, onProgress = () => {}) {
  if (!f.ref) f.ref = newRef();
  onProgress('Sending your design…');
  const body = {
    ref: f.ref,
    contact: { name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), postcode: tidyPostcode(f.postcode) },
    budget: f.budget, timeframe: f.timeframe, notes: f.notes.trim(), consent: f.consent === true,
    design, summary, takeoff, preview,
    photos: f.photos.map((p) => ({ name: p.name, type: p.blob.type, size: p.blob.size })),
    started: f.started, website: f.website,
  };
  let r;
  try { r = await postJson(`${api}/design-enquiry`, body); } catch {
    return { ok: false, message: 'We couldn’t reach our system. Check your connection and try again. Your design is saved on this device.' };
  }
  if (r.status === 422) return { ok: false, message: r.data.error || 'Please check the highlighted details.', fields: r.data.fields || {} };
  if (!r.ok) return { ok: false, message: r.data.error || 'Sorry, something went wrong. Please try again.' };

  let failed = 0;
  const uploads = Array.isArray(r.data.uploads) ? r.data.uploads : [];
  for (let i = 0; i < uploads.length; i += 1) {
    const u = uploads[i];
    const p = f.photos[u.n - 1];
    if (!p || typeof u.url !== 'string') { failed += 1; continue; }
    onProgress(`Uploading photo ${i + 1} of ${uploads.length}…`);
    try {
      const res = await fetch(u.url, { method: 'PUT', body: p.blob, headers: { 'Content-Type': u.type || p.blob.type, 'x-upsert': 'false', ...(r.data.apikey ? { apikey: r.data.apikey } : {}) }, credentials: 'omit' });
      if (!res.ok) failed += 1;
    } catch { failed += 1; }
  }
  if (r.data.confirm) {
    try { await postJson(`${api}/design-enquiry`, { action: 'confirm', ...r.data.confirm }); } catch { /* staff still see the photos as waiting */ }
  }
  return { ok: true, reference: r.data.reference, photosFailed: failed > 0 || uploads.length < f.photos.length };
}
