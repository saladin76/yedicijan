import type { SupportedLocale } from "../locales";
import { RECEIPT_BRANDS } from "../templates/receipt-localization";

/**
 * The message that carries a manually issued document (e-mail and WhatsApp),
 * in Yedicihan's 8 site languages: greeting, document handoff, closing,
 * manual receipt label and cash method. Neutral Yedicihan wording; the
 * signature line is Yedicihan's own name (`RECEIPT_BRANDS`).
 */
export const MANUAL_DOCUMENT_TEXT: Record<SupportedLocale, readonly [string, string, string, string, string]> = {
  ar: ["مرحبًا،", "المستند الصادر لكم من جمعيتنا جاهز. يمكنكم الاحتفاظ به أو تحميله عبر الرابط أدناه.", "شكرًا لدعمكم.", "إيصال يدوي", "نقدًا"],
  en: ["Hello,", "The document our association has issued for you is ready. You may keep it or download it using the link below.", "Thank you for your support.", "Manual receipt", "Cash"],
  fr: ["Bonjour,", "Le document émis pour vous par notre association est prêt. Vous pouvez le conserver ou le télécharger via le lien ci-dessous.", "Merci de votre soutien.", "Reçu manuel", "Espèces"],
  tr: ["Merhaba,", "Derneğimizin sizin için düzenlediği belge hazır. Aşağıdaki bağlantıdan indirebilir ve saklayabilirsiniz.", "Desteğiniz için teşekkür ederiz.", "Manuel makbuz", "Nakit"],
  id: ["Halo,", "Dokumen yang diterbitkan asosiasi kami untuk Anda sudah siap. Anda dapat menyimpannya atau mengunduhnya melalui tautan di bawah.", "Terima kasih atas dukungan Anda.", "Kuitansi manual", "Tunai"],
  pt: ["Olá,", "O documento emitido para si pela nossa associação está pronto. Pode guardá-lo ou descarregá-lo através da ligação abaixo.", "Obrigado pelo seu apoio.", "Recibo manual", "Numerário"],
  es: ["Hola,", "El documento que nuestra asociación ha emitido para ti está listo. Puedes guardarlo o descargarlo desde el enlace siguiente.", "Gracias por tu apoyo.", "Recibo manual", "Efectivo"],
  de: ["Hallo,", "Das von unserem Verein für Sie ausgestellte Dokument ist fertig. Sie können es aufbewahren oder über den folgenden Link herunterladen.", "Vielen Dank für Ihre Unterstützung.", "Manuell ausgestellte Quittung", "Bargeld"],
};

/**
 * The WhatsApp template (Meta) used outside the 24-hour window. Create and
 * approve it under this name from /dashboard/communication/templates before
 * sending documents to new recipients (the body is `manualDocumentTemplate`).
 */
export const MANUAL_DOCUMENT_TEMPLATE = "yc_document_delivery_v1";

export function manualDocumentTemplate(locale: SupportedLocale): string {
  const [greeting, intro, closing] = MANUAL_DOCUMENT_TEXT[locale];
  return `📄 *{{document.title}}*\n\n${greeting} {{document.recipientName}}\n\n${intro}\n\n{{document.serial}} · {{document.date}}\n{{document.url}}\n\n${closing}\n${RECEIPT_BRANDS[locale]}`;
}
