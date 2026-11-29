import { isValidLocale, localeDirection, type SupportedLocale } from "../locales";
// label, confirmation question, button and completed state stay in one language.
const COPY: Record<SupportedLocale, readonly [string, string, string, string]> = {
  ar: ["إلغاء الاشتراك من الرسائل التسويقية", "هل تريد إيقاف الرسائل التسويقية عبر البريد الإلكتروني؟", "تأكيد إلغاء الاشتراك", "تم إلغاء اشتراكك في الرسائل التسويقية عبر البريد الإلكتروني."],
  tr: ["Pazarlama e-postalarından aboneliği iptal et", "Pazarlama e-postalarını almayı durdurmak istiyor musunuz?", "Abonelik iptalini onayla", "Pazarlama e-postası aboneliğiniz iptal edildi."],
  en: ["Unsubscribe from marketing emails", "Stop receiving marketing emails?", "Confirm unsubscribe", "You have unsubscribed from marketing emails."],
  fr: ["Se désabonner des e-mails marketing", "Souhaitez-vous ne plus recevoir d’e-mails marketing ?", "Confirmer le désabonnement", "Vous êtes désabonné des e-mails marketing."],
  de: ["Marketing-E-Mails abbestellen", "Möchten Sie keine Marketing-E-Mails mehr erhalten?", "Abmeldung bestätigen", "Sie haben Marketing-E-Mails abbestellt."],
  es: ["Darse de baja de los correos de marketing", "¿Quieres dejar de recibir correos de marketing?", "Confirmar baja", "Te has dado de baja de los correos de marketing."],
  id: ["Berhenti berlangganan email pemasaran", "Apakah Anda ingin berhenti menerima email pemasaran?", "Konfirmasi berhenti", "Anda telah berhenti berlangganan email pemasaran."],
  pt: ["Cancelar a subscrição de e-mails de marketing", "Pretende deixar de receber e-mails de marketing?", "Confirmar cancelamento", "A sua subscrição de e-mails de marketing foi cancelada."],
};
export function emailUnsubscribeCopy(input?: string | null) {
  const language = String(input ?? "ar").toLowerCase().split(/[-_]/)[0].replace(/^nb$/, "no");
  const locale = isValidLocale(language) ? language : "en";
  const [label, question, button, done] = COPY[locale];
  return { locale, dir: localeDirection(locale), label, question, button, done };
}
