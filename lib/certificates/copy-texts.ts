import type { SupportedLocale } from "../locales";
import { LOCALE_SEO } from "../seo";

/**
 * Yedicihan's built-in wording for the thank-you certificate and the donation
 * receipt, in the 8 site languages.
 *
 * Minber al-Aqsa keeps these lines in its i18n `certificates` namespace; that
 * wording (verses, supplications, legal notes, foundation titles) is Minber's
 * own and is not ported (porting guide, Rule 1). These are neutral defaults:
 * every line stays editable per language from /dashboard/certificates, which
 * stores overrides in `GlobalSettings.certificateCopy`.
 *
 * The organization name follows `LOCALE_SEO[locale].siteName`.
 */

export interface CertificateTexts {
  thanks: {
    title: string;
    nameLabel: string;
    body: string;
    duaText: string;
    motto: string;
  };
  receipt: {
    docTitle: string;
    taxLabel: string;
    receiptNoLabel: string;
    dateLabel: string;
    methodLabel: string;
    statusLabel: string;
    statusPaid: string;
    donorLabel: string;
    donorRefLabel: string;
    emptyTitle: string;
    emptyHint: string;
    colItem: string;
    colType: string;
    colAmount: string;
    kindDonation: string;
    totalLabel: string;
    wordsLabel: string;
    signatureLabel: string;
    accountantLabel: string;
    verifyLabel: string;
    legalNote: string;
    pairNote: string;
  };
  /** Labels the documents compute from the donation itself. */
  labels: {
    methodCard: string;
    methodBankTransfer: string;
    methodPaypal: string;
    methodCash: string;
    kindProject: string;
    kindExtra: string;
    teamSupport: string;
    fees: string;
    /** Attachment / download names, without the `.pdf` extension. */
    thanksFile: string;
    receiptFile: string;
  };
}

export const CERTIFICATE_TEXTS: Record<SupportedLocale, CertificateTexts> = {
  ar: {
    thanks: {
      title: "شهادة شكر وتقدير",
      nameLabel: "تُقدَّم هذه الشهادة إلى",
      body: "تقديرًا لتبرعكم الكريم الذي يسهم في إيصال المساعدات الإنسانية إلى المحتاجين. نشكركم على وقوفكم إلى جانبهم.",
      duaText: "مع خالص الشكر والامتنان.",
      motto: "",
    },
    receipt: {
      docTitle: "إيصال تبرع",
      taxLabel: "الرقم الضريبي",
      receiptNoLabel: "رقم الإيصال",
      dateLabel: "تاريخ الإصدار",
      methodLabel: "طريقة الدفع",
      statusLabel: "حالة العملية",
      statusPaid: "مدفوع",
      donorLabel: "المتبرع",
      donorRefLabel: "بيانات التواصل",
      emptyTitle: "لا توجد بنود في هذا الإيصال",
      emptyHint: "يظهر هنا كل بند من بنود التبرع بعد تأكيد الدفع.",
      colItem: "البند",
      colType: "النوع",
      colAmount: "المبلغ",
      kindDonation: "تبرع",
      totalLabel: "الإجمالي",
      wordsLabel: "فقط",
      signatureLabel: "التوقيع المعتمد",
      accountantLabel: "المستلم",
      verifyLabel: "رمز التحقق",
      legalNote: "صدر هذا الإيصال إلكترونيًا ويؤكد استلام التبرع المذكور أعلاه. يرجى الاحتفاظ به.",
      pairNote: "مرفق مع هذا الإيصال نسخة باللغة التركية.",
    },
    labels: {
      methodCard: "بطاقة بنكية",
      methodBankTransfer: "تحويل بنكي",
      methodPaypal: "PayPal",
      methodCash: "نقدًا",
      kindProject: "مشروع",
      kindExtra: "إضافي",
      teamSupport: "دعم الفريق",
      fees: "رسوم المعاملة",
      thanksFile: "شهادة الشكر",
      receiptFile: "إيصال التبرع",
    },
  },
  en: {
    thanks: {
      title: "Certificate of Appreciation",
      nameLabel: "This certificate is presented to",
      body: "In appreciation of your generous donation, which helps us deliver humanitarian aid to people in need. Thank you for standing with them.",
      duaText: "With our sincere thanks and gratitude.",
      motto: "",
    },
    receipt: {
      docTitle: "Donation receipt",
      taxLabel: "Tax number",
      receiptNoLabel: "Receipt no.",
      dateLabel: "Issue date",
      methodLabel: "Payment method",
      statusLabel: "Status",
      statusPaid: "Paid",
      donorLabel: "Donor",
      donorRefLabel: "Contact details",
      emptyTitle: "This receipt has no lines",
      emptyHint: "Each line of the donation appears here once the payment is confirmed.",
      colItem: "Item",
      colType: "Type",
      colAmount: "Amount",
      kindDonation: "Donation",
      totalLabel: "Total",
      wordsLabel: "Only",
      signatureLabel: "Authorised signature",
      accountantLabel: "Received by",
      verifyLabel: "Verification code",
      legalNote: "This receipt was issued electronically and confirms the donation shown above. Please keep it for your records.",
      pairNote: "A Turkish copy of this receipt is attached.",
    },
    labels: {
      methodCard: "Card",
      methodBankTransfer: "Bank transfer",
      methodPaypal: "PayPal",
      methodCash: "Cash",
      kindProject: "Project",
      kindExtra: "Extra",
      teamSupport: "Team support",
      fees: "Transaction fees",
      thanksFile: "Certificate of appreciation",
      receiptFile: "Donation receipt",
    },
  },
  fr: {
    thanks: {
      title: "Certificat de remerciement",
      nameLabel: "Ce certificat est décerné à",
      body: "En reconnaissance de votre généreux don, qui nous aide à apporter une aide humanitaire aux personnes dans le besoin. Merci d’être à leurs côtés.",
      duaText: "Avec nos remerciements les plus sincères.",
      motto: "",
    },
    receipt: {
      docTitle: "Reçu de don",
      taxLabel: "Numéro fiscal",
      receiptNoLabel: "N° de reçu",
      dateLabel: "Date d’émission",
      methodLabel: "Mode de paiement",
      statusLabel: "Statut",
      statusPaid: "Payé",
      donorLabel: "Donateur",
      donorRefLabel: "Coordonnées",
      emptyTitle: "Ce reçu ne contient aucune ligne",
      emptyHint: "Chaque ligne du don apparaît ici une fois le paiement confirmé.",
      colItem: "Élément",
      colType: "Type",
      colAmount: "Montant",
      kindDonation: "Don",
      totalLabel: "Total",
      wordsLabel: "Soit",
      signatureLabel: "Signature autorisée",
      accountantLabel: "Reçu par",
      verifyLabel: "Code de vérification",
      legalNote: "Ce reçu a été émis électroniquement et confirme le don indiqué ci-dessus. Veuillez le conserver.",
      pairNote: "Une copie en turc de ce reçu est jointe.",
    },
    labels: {
      methodCard: "Carte",
      methodBankTransfer: "Virement bancaire",
      methodPaypal: "PayPal",
      methodCash: "Espèces",
      kindProject: "Projet",
      kindExtra: "Supplément",
      teamSupport: "Soutien à l’équipe",
      fees: "Frais de transaction",
      thanksFile: "Certificat de remerciement",
      receiptFile: "Reçu de don",
    },
  },
  tr: {
    thanks: {
      title: "Teşekkür Belgesi",
      nameLabel: "Bu belge aşağıdaki isme takdim edilmiştir",
      body: "İhtiyaç sahiplerine insani yardım ulaştırmamıza katkı sağlayan cömert bağışınız için teşekkür ederiz. Onların yanında olduğunuz için minnettarız.",
      duaText: "En içten teşekkür ve şükranlarımızla.",
      motto: "",
    },
    receipt: {
      docTitle: "Bağış makbuzu",
      taxLabel: "Vergi numarası",
      receiptNoLabel: "Makbuz no",
      dateLabel: "Düzenleme tarihi",
      methodLabel: "Ödeme yöntemi",
      statusLabel: "Durum",
      statusPaid: "Ödendi",
      donorLabel: "Bağışçı",
      donorRefLabel: "İletişim bilgileri",
      emptyTitle: "Bu makbuzda kalem yok",
      emptyHint: "Bağışın her kalemi, ödeme onaylandıktan sonra burada görünür.",
      colItem: "Kalem",
      colType: "Tür",
      colAmount: "Tutar",
      kindDonation: "Bağış",
      totalLabel: "Toplam",
      wordsLabel: "Yalnız",
      signatureLabel: "Yetkili imza",
      accountantLabel: "Teslim alan",
      verifyLabel: "Doğrulama kodu",
      legalNote: "Bu makbuz elektronik olarak düzenlenmiştir ve yukarıda belirtilen bağışın alındığını gösterir. Lütfen saklayınız.",
      pairNote: "Bu makbuzun Türkçe nüshası eklidir.",
    },
    labels: {
      methodCard: "Kart",
      methodBankTransfer: "Banka havalesi",
      methodPaypal: "PayPal",
      methodCash: "Nakit",
      kindProject: "Proje",
      kindExtra: "Ek",
      teamSupport: "Ekip desteği",
      fees: "İşlem ücreti",
      thanksFile: "Teşekkür belgesi",
      receiptFile: "Bağış makbuzu",
    },
  },
  id: {
    thanks: {
      title: "Sertifikat Penghargaan",
      nameLabel: "Sertifikat ini diberikan kepada",
      body: "Sebagai penghargaan atas donasi Anda yang murah hati, yang membantu kami menyalurkan bantuan kemanusiaan kepada mereka yang membutuhkan. Terima kasih telah berdiri bersama mereka.",
      duaText: "Dengan ucapan terima kasih yang tulus.",
      motto: "",
    },
    receipt: {
      docTitle: "Kuitansi donasi",
      taxLabel: "Nomor pajak",
      receiptNoLabel: "No. kuitansi",
      dateLabel: "Tanggal terbit",
      methodLabel: "Metode pembayaran",
      statusLabel: "Status",
      statusPaid: "Lunas",
      donorLabel: "Donatur",
      donorRefLabel: "Kontak",
      emptyTitle: "Kuitansi ini tidak memiliki baris",
      emptyHint: "Setiap baris donasi muncul di sini setelah pembayaran dikonfirmasi.",
      colItem: "Item",
      colType: "Jenis",
      colAmount: "Jumlah",
      kindDonation: "Donasi",
      totalLabel: "Total",
      wordsLabel: "Terbilang",
      signatureLabel: "Tanda tangan resmi",
      accountantLabel: "Diterima oleh",
      verifyLabel: "Kode verifikasi",
      legalNote: "Kuitansi ini diterbitkan secara elektronik dan mengonfirmasi donasi di atas. Mohon simpan untuk arsip Anda.",
      pairNote: "Salinan kuitansi ini dalam bahasa Turki terlampir.",
    },
    labels: {
      methodCard: "Kartu",
      methodBankTransfer: "Transfer bank",
      methodPaypal: "PayPal",
      methodCash: "Tunai",
      kindProject: "Proyek",
      kindExtra: "Tambahan",
      teamSupport: "Dukungan tim",
      fees: "Biaya transaksi",
      thanksFile: "Sertifikat penghargaan",
      receiptFile: "Kuitansi donasi",
    },
  },
  pt: {
    thanks: {
      title: "Certificado de Agradecimento",
      nameLabel: "Este certificado é atribuído a",
      body: "Em reconhecimento do seu generoso donativo, que nos ajuda a levar ajuda humanitária a quem mais precisa. Obrigado por estar ao lado deles.",
      duaText: "Com os nossos sinceros agradecimentos.",
      motto: "",
    },
    receipt: {
      docTitle: "Recibo de donativo",
      taxLabel: "Número fiscal",
      receiptNoLabel: "N.º do recibo",
      dateLabel: "Data de emissão",
      methodLabel: "Método de pagamento",
      statusLabel: "Estado",
      statusPaid: "Pago",
      donorLabel: "Doador",
      donorRefLabel: "Contacto",
      emptyTitle: "Este recibo não tem linhas",
      emptyHint: "Cada linha do donativo aparece aqui depois de o pagamento ser confirmado.",
      colItem: "Item",
      colType: "Tipo",
      colAmount: "Montante",
      kindDonation: "Donativo",
      totalLabel: "Total",
      wordsLabel: "Por extenso",
      signatureLabel: "Assinatura autorizada",
      accountantLabel: "Recebido por",
      verifyLabel: "Código de verificação",
      legalNote: "Este recibo foi emitido eletronicamente e confirma o donativo indicado acima. Guarde-o para os seus registos.",
      pairNote: "Segue em anexo uma cópia deste recibo em turco.",
    },
    labels: {
      methodCard: "Cartão",
      methodBankTransfer: "Transferência bancária",
      methodPaypal: "PayPal",
      methodCash: "Numerário",
      kindProject: "Projeto",
      kindExtra: "Extra",
      teamSupport: "Apoio à equipa",
      fees: "Taxas da transação",
      thanksFile: "Certificado de agradecimento",
      receiptFile: "Recibo de donativo",
    },
  },
  es: {
    thanks: {
      title: "Certificado de Agradecimiento",
      nameLabel: "Este certificado se otorga a",
      body: "En reconocimiento a tu generosa donación, que nos ayuda a llevar ayuda humanitaria a quienes más la necesitan. Gracias por estar a su lado.",
      duaText: "Con nuestro más sincero agradecimiento.",
      motto: "",
    },
    receipt: {
      docTitle: "Recibo de donación",
      taxLabel: "Número fiscal",
      receiptNoLabel: "N.º de recibo",
      dateLabel: "Fecha de emisión",
      methodLabel: "Método de pago",
      statusLabel: "Estado",
      statusPaid: "Pagado",
      donorLabel: "Donante",
      donorRefLabel: "Contacto",
      emptyTitle: "Este recibo no tiene líneas",
      emptyHint: "Cada línea de la donación aparece aquí cuando se confirma el pago.",
      colItem: "Concepto",
      colType: "Tipo",
      colAmount: "Importe",
      kindDonation: "Donación",
      totalLabel: "Total",
      wordsLabel: "Son",
      signatureLabel: "Firma autorizada",
      accountantLabel: "Recibido por",
      verifyLabel: "Código de verificación",
      legalNote: "Este recibo se emitió electrónicamente y confirma la donación indicada arriba. Consérvalo para tus registros.",
      pairNote: "Se adjunta una copia de este recibo en turco.",
    },
    labels: {
      methodCard: "Tarjeta",
      methodBankTransfer: "Transferencia bancaria",
      methodPaypal: "PayPal",
      methodCash: "Efectivo",
      kindProject: "Proyecto",
      kindExtra: "Adicional",
      teamSupport: "Apoyo al equipo",
      fees: "Comisiones de la transacción",
      thanksFile: "Certificado de agradecimiento",
      receiptFile: "Recibo de donación",
    },
  },
  de: {
    thanks: {
      title: "Dankesurkunde",
      nameLabel: "Diese Urkunde wird verliehen an",
      body: "In Anerkennung Ihrer großzügigen Spende, mit der wir Menschen in Not humanitäre Hilfe leisten können. Danke, dass Sie an ihrer Seite stehen.",
      duaText: "Mit unserem aufrichtigen Dank.",
      motto: "",
    },
    receipt: {
      docTitle: "Spendenquittung",
      taxLabel: "Steuernummer",
      receiptNoLabel: "Quittungsnr.",
      dateLabel: "Ausstellungsdatum",
      methodLabel: "Zahlungsart",
      statusLabel: "Status",
      statusPaid: "Bezahlt",
      donorLabel: "Spender",
      donorRefLabel: "Kontakt",
      emptyTitle: "Diese Quittung enthält keine Positionen",
      emptyHint: "Jede Position der Spende erscheint hier, sobald die Zahlung bestätigt ist.",
      colItem: "Position",
      colType: "Art",
      colAmount: "Betrag",
      kindDonation: "Spende",
      totalLabel: "Gesamt",
      wordsLabel: "In Worten",
      signatureLabel: "Autorisierte Unterschrift",
      accountantLabel: "Entgegengenommen von",
      verifyLabel: "Prüfcode",
      legalNote: "Diese Quittung wurde elektronisch ausgestellt und bestätigt die oben genannte Spende. Bitte bewahren Sie sie auf.",
      pairNote: "Eine türkische Ausfertigung dieser Quittung liegt bei.",
    },
    labels: {
      methodCard: "Karte",
      methodBankTransfer: "Banküberweisung",
      methodPaypal: "PayPal",
      methodCash: "Bargeld",
      kindProject: "Projekt",
      kindExtra: "Zusatz",
      teamSupport: "Teamunterstützung",
      fees: "Transaktionsgebühren",
      thanksFile: "Dankesurkunde",
      receiptFile: "Spendenquittung",
    },
  },
};

/** The texts for a locale, falling back to Arabic (the site default) for anything unknown. */
export function certificateTexts(locale: string): CertificateTexts {
  return CERTIFICATE_TEXTS[locale as SupportedLocale] ?? CERTIFICATE_TEXTS.ar;
}

/** The organization name printed on the documents: the site name of that language. */
export function certificateOrgName(locale: string): string {
  return (LOCALE_SEO as Record<string, { siteName: string } | undefined>)[locale]?.siteName ?? LOCALE_SEO.ar.siteName;
}
