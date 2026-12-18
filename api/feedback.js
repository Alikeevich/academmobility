// Vercel Serverless Function: POST /api/feedback
// Принимает сообщение из формы «Оставить отзыв» и пересылает его на почту.
//
// Способ отправки:
//  - если в настройках Vercel задан RESEND_API_KEY — письмо отправляется через Resend (resend.com);
//  - иначе — через FormSubmit (formsubmit.co), регистрация не нужна, но первое письмо
//    придёт как «Activate Form», его нужно один раз подтвердить.
// Получатель: FEEDBACK_EMAIL из настроек Vercel или адрес ниже.

const DEFAULT_RECIPIENT = 'alikkenzheb@gmail.com';
const UPSTREAM_TIMEOUT_MS = 12000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function validate(body) {
  const kind = body.kind === 'question' ? 'question' : 'review';
  const name = clean(body.name, 100);
  const email = clean(body.email, 150);
  const message = clean(body.message, 3000);
  const language = ['ru', 'kk', 'en'].includes(body.language) ? body.language : 'ru';
  const ratingNum = Number(body.rating);
  const rating = Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 0;

  if (!name || !EMAIL_RE.test(email) || message.length < 5) return null;
  return { kind, name, email, message, language, rating };
}

function buildFields(data) {
  const isReview = data.kind === 'review';
  const subject = `${isReview ? 'Новый отзыв' : 'Новый вопрос'} с сайта InterGlobal от ${data.name}`;
  const rows = [
    ['Тип', isReview ? 'Отзыв' : 'Вопрос'],
    ['Имя', data.name],
    ['Email', data.email],
    ...(isReview && data.rating ? [['Оценка', `${data.rating} из 5`]] : []),
    ['Сообщение', data.message],
    ['Язык сайта', data.language.toUpperCase()],
  ];
  return { subject, rows };
}

async function sendViaResend(data, to, apiKey) {
  const { subject, rows } = buildFields(data);
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html =
    '<table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">' +
    rows
      .map(([k, v]) => `<tr><td style="font-weight:bold;vertical-align:top;border-bottom:1px solid #eee">${escapeHtml(k)}</td>` +
        `<td style="border-bottom:1px solid #eee;white-space:pre-wrap">${escapeHtml(String(v))}</td></tr>`)
      .join('') +
    '</table>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM || 'InterGlobal <onboarding@resend.dev>',
      to: [to],
      reply_to: data.email,
      subject,
      text,
      html,
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (res.ok) return { ok: true };
  console.error('Resend error', res.status, await res.text().catch(() => ''));
  return { ok: false, error: 'upstream' };
}

async function sendViaFormSubmit(data, to, siteOrigin) {
  const { subject, rows } = buildFields(data);
  const payload = { _subject: subject, _template: 'table', _captcha: 'false', email: data.email };
  for (const [k, v] of rows) if (k !== 'Email') payload[k] = String(v);

  const res = await fetch(`https://formsubmit.co/ajax/${to}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      // FormSubmit привязывает форму к сайту по этим заголовкам
      Origin: siteOrigin,
      Referer: `${siteOrigin}/`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  const json = await res.json().catch(() => ({}));
  if (res.ok && (json.success === true || json.success === 'true')) return { ok: true };

  const msg = String(json.message || '');
  console.error('FormSubmit error', res.status, msg);
  if (/activat/i.test(msg)) return { ok: false, error: 'activation' };
  return { ok: false, error: 'upstream' };
}

function siteOriginFrom(req) {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\//.test(origin)) return origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return host ? `https://${host}` : 'https://localhost';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== 'object') return res.status(400).json({ ok: false, error: 'invalid' });

  // Скрытое поле-ловушка: его заполняют только боты. Делаем вид, что всё отправлено.
  if (clean(body._honey, 200)) return res.status(200).json({ ok: true });

  const data = validate(body);
  if (!data) return res.status(400).json({ ok: false, error: 'invalid' });

  const to = process.env.FEEDBACK_EMAIL || DEFAULT_RECIPIENT;
  try {
    const result = process.env.RESEND_API_KEY
      ? await sendViaResend(data, to, process.env.RESEND_API_KEY)
      : await sendViaFormSubmit(data, to, siteOriginFrom(req));
    return res.status(result.ok ? 200 : 502).json(result);
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('Feedback send failed', err);
    return res.status(timedOut ? 504 : 502).json({ ok: false, error: timedOut ? 'timeout' : 'upstream' });
  }
}
