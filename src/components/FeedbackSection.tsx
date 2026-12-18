import { useState, FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Send, Star, Loader2, CheckCircle2, AlertTriangle, MessageSquareText } from 'lucide-react';
import { Language } from '../types/language';

// Форма отправляет сообщение на функцию сайта /api/feedback (папка api/ в корне проекта),
// а она уже пересылает письмо получателю. Адрес получателя и способ отправки
// настраиваются там, а не здесь.
const FEEDBACK_ENDPOINT = '/api/feedback';
const REQUEST_TIMEOUT_MS = 20000;
// Публичный контакт центра для запасного варианта «напишите нам на почту»
const CONTACT_EMAIL = 'bzhumakeldina@gmail.com';

type Kind = 'review' | 'question';
type Status = 'idle' | 'sending' | 'success' | 'error' | 'activation';

const t = {
  title: { ru: 'Оставить отзыв', kk: 'Пікір қалдыру', en: 'Leave Feedback' },
  subtitle: {
    ru: 'Поделитесь впечатлениями или задайте вопрос. Сообщение придёт сотрудникам центра, ответим на указанную почту.',
    kk: 'Әсеріңізбен бөлісіңіз немесе сұрақ қойыңыз. Хабарлама орталық қызметкерлеріне жетеді, көрсетілген поштаға жауап береміз.',
    en: 'Share your impressions or ask a question. Your message goes to the center staff and we will reply to your email.'
  },
  kindReview: { ru: 'Отзыв', kk: 'Пікір', en: 'Review' },
  kindQuestion: { ru: 'Вопрос', kk: 'Сұрақ', en: 'Question' },
  name: { ru: 'Ваше имя', kk: 'Атыңыз', en: 'Your name' },
  email: { ru: 'Email для ответа', kk: 'Жауапқа арналған email', en: 'Email for reply' },
  rating: { ru: 'Оценка (необязательно)', kk: 'Баға (міндетті емес)', en: 'Rating (optional)' },
  message: { ru: 'Сообщение', kk: 'Хабарлама', en: 'Message' },
  messagePlaceholder: {
    ru: 'Напишите, что вам понравилось или что можно улучшить',
    kk: 'Не ұнағанын немесе нені жақсартуға болатынын жазыңыз',
    en: 'Tell us what you liked or what could be improved'
  },
  questionPlaceholder: {
    ru: 'Опишите ваш вопрос',
    kk: 'Сұрағыңызды сипаттаңыз',
    en: 'Describe your question'
  },
  send: { ru: 'Отправить', kk: 'Жіберу', en: 'Send' },
  sending: { ru: 'Отправляем...', kk: 'Жіберілуде...', en: 'Sending...' },
  successTitle: { ru: 'Спасибо! Сообщение отправлено.', kk: 'Рахмет! Хабарлама жіберілді.', en: 'Thank you! Your message has been sent.' },
  successText: {
    ru: 'Если вы задали вопрос, мы ответим на вашу почту.',
    kk: 'Егер сұрақ қойсаңыз, поштаңызға жауап береміз.',
    en: 'If you asked a question, we will reply to your email.'
  },
  another: { ru: 'Отправить ещё одно', kk: 'Тағы біреуін жіберу', en: 'Send another' },
  activation: {
    ru: 'Форма ещё не подключена: получателю нужно подтвердить почту по ссылке из письма «Activate Form». После этого отправьте сообщение ещё раз.',
    kk: 'Форма әлі қосылмаған: алушы «Activate Form» хатындағы сілтеме арқылы поштаны растауы керек. Содан кейін хабарламаны қайта жіберіңіз.',
    en: 'The form is not connected yet: the recipient must confirm the email via the "Activate Form" letter. Then send the message again.'
  },
  error: {
    ru: 'Не удалось отправить сообщение. Попробуйте ещё раз или напишите нам на',
    kk: 'Хабарламаны жіберу мүмкін болмады. Қайталап көріңіз немесе бізге жазыңыз:',
    en: 'Could not send the message. Please try again or email us at'
  }
};

export default function FeedbackSection({ language }: { language: Language }) {
  const [kind, setKind] = useState<Kind>('review');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [message, setMessage] = useState('');
  const [honey, setHoney] = useState(''); // ловушка для спам-ботов, людям не видна
  const [status, setStatus] = useState<Status>('idle');

  const resetForm = () => {
    setName('');
    setEmail('');
    setRating(0);
    setMessage('');
    setStatus('idle');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ kind, name, email, rating, message, language, _honey: honey }),
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setStatus('success');
      else setStatus(data.error === 'activation' ? 'activation' : 'error');
    } catch {
      // сеть недоступна или сервер не ответил за REQUEST_TIMEOUT_MS
      setStatus('error');
    } finally {
      window.clearTimeout(timer);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:border-uni-primary focus:outline-none focus:ring-2 focus:ring-uni-primary/20 transition';

  return (
    <section id="feedback" className="py-20 bg-uni-gray border-t border-gray-100">
      <div className="max-w-3xl mx-auto px-6">
        <div className="text-center mb-10">
          <div className="inline-flex p-3 rounded-full bg-uni-primary/10 text-uni-primary mb-4">
            <MessageSquareText className="w-6 h-6" />
          </div>
          <h2 className="text-3xl font-serif font-bold text-gray-900 mb-3">{t.title[language]}</h2>
          <p className="text-gray-500 max-w-xl mx-auto">{t.subtitle[language]}</p>
        </div>

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 md:p-10"
        >
          {status === 'success' ? (
            <div className="text-center py-8" role="status">
              <CheckCircle2 className="w-14 h-14 text-green-600 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-900 mb-2">{t.successTitle[language]}</h3>
              <p className="text-gray-500 mb-8">{t.successText[language]}</p>
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-3 rounded-lg font-bold text-uni-primary border border-uni-primary/30 hover:bg-uni-primary/5 transition"
              >
                {t.another[language]}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Тип сообщения */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-lg" role="radiogroup">
                {(['review', 'question'] as Kind[]).map(k => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    onClick={() => setKind(k)}
                    className={`py-2.5 rounded-md text-sm font-bold transition ${
                      kind === k ? 'bg-white text-uni-primary shadow-sm' : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    {k === 'review' ? t.kindReview[language] : t.kindQuestion[language]}
                  </button>
                ))}
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <label className="block">
                  <span className="block text-sm font-medium text-gray-700 mb-1.5">{t.name[language]}</span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="name"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className="block text-sm font-medium text-gray-700 mb-1.5">{t.email[language]}</span>
                  <input
                    type="email"
                    required
                    maxLength={150}
                    autoComplete="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>

              {kind === 'review' && (
                <div>
                  <span className="block text-sm font-medium text-gray-700 mb-1.5">{t.rating[language]}</span>
                  <div className="flex items-center gap-1" onMouseLeave={() => setHoverRating(0)}>
                    {[1, 2, 3, 4, 5].map(n => {
                      const active = n <= (hoverRating || rating);
                      return (
                        <button
                          key={n}
                          type="button"
                          aria-label={`${n} / 5`}
                          onClick={() => setRating(rating === n ? 0 : n)}
                          onMouseEnter={() => setHoverRating(n)}
                          className="p-1 transition-transform hover:scale-110"
                        >
                          <Star className={`w-7 h-7 ${active ? 'fill-uni-accent text-uni-accent' : 'text-gray-300'}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="block">
                <span className="block text-sm font-medium text-gray-700 mb-1.5">{t.message[language]}</span>
                <textarea
                  required
                  minLength={5}
                  maxLength={3000}
                  rows={5}
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  placeholder={kind === 'review' ? t.messagePlaceholder[language] : t.questionPlaceholder[language]}
                  className={`${inputClass} resize-y`}
                />
              </label>

              {/* Скрытое поле-ловушка для ботов */}
              <input
                type="text"
                name="_honey"
                tabIndex={-1}
                autoComplete="off"
                value={honey}
                onChange={e => setHoney(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />

              {(status === 'error' || status === 'activation') && (
                <div className="flex items-start gap-3 rounded-lg bg-red-50 border border-red-100 p-4 text-sm text-red-800" role="alert">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                  {status === 'activation' ? (
                    <span>{t.activation[language]}</span>
                  ) : (
                    <span>
                      {t.error[language]}{' '}
                      <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold underline">{CONTACT_EMAIL}</a>
                    </span>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={status === 'sending'}
                className="w-full bg-uni-primary hover:bg-red-800 disabled:opacity-70 disabled:cursor-wait text-white py-4 rounded-lg font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-uni-primary/20"
              >
                {status === 'sending' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {t.sending[language]}
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    {t.send[language]}
                  </>
                )}
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </section>
  );
}
