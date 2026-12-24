import type {
  BrandAsset,
  BrandColor,
  BrandFont,
  BrandGuideline,
  BrandMessageFramework,
  BrandProfile,
} from "./brand-types";

export const brandProfiles: BrandProfile[] = [
  {
    id: "brand_yedicihan",
    key: "yedicihan",
    name: "Yedicihan Derneği",
    description: "هوية الجمعية الخيرية التشغيلية الأساسية للوحة التحكم الحالية.",
    mission: "إيصال حملات إغاثة موثوقة مع دليل واضح للمتبرع وتحديثات ميدانية عملية.",
    vision: "رحلة تبرع يكون فيها كل تبرع سهل الإعطاء، سهل الثقة، ومرتبطًا بوضوح بالأثر.",
    contentVoice: "دافئ، موثوق، مباشر، مركّز على الإغاثة، وقائم على الدليل.",
    messagePhilosophy: "أبقِ المتبرع قريبًا من الميدان دون مبالغة؛ اعرض الدليل والإيصال والخطوة التالية بوضوح.",
    primaryLocale: "tr",
    supportedLocales: ["tr", "ar", "en"],
    website: "yedicihan.org",
    isActive: true,
    status: "FOUNDATION",
    verificationNote: "ملف اللوحة النشط؛ لا تزال ملفات الشعار/الأصول الرسمية بحاجة إلى تأكيد الرفع النهائي.",
  },
];

export const brandAssets: BrandAsset[] = [
  {
    id: "asset_goz_primary_logo",
    profileId: "brand_yedicihan",
    title: "الشعار الأساسي",
    type: "LOGO",
    format: "SVG",
    fileUrl: null,
    previewUrl: null,
    usage: "اللوحة الرئيسية وإيصالات التبرع وترويسات الحملات الرسمية.",
    locale: "all",
    notes: "بحاجة إلى تأكيد: ارفع ملف الشعار/المتجه المعتمد.",
    downloadable: false,
    createdBy: "brand-foundation",
    status: "TO_VERIFY",
  },
  {
    id: "asset_goz_receipt_template",
    profileId: "brand_yedicihan",
    title: "قالب إيصال التبرع",
    type: "CERTIFICATE",
    format: "PDF",
    fileUrl: null,
    previewUrl: null,
    usage: "رحلة الإيصال والشكر والدليل بعد التبرع.",
    locale: "tr",
    notes: "بحاجة إلى تأكيد: اربط بقالب شهادة حقيقي.",
    downloadable: false,
    createdBy: "brand-foundation",
    status: "TO_VERIFY",
  },
];

export const brandColors: BrandColor[] = [
  { id: "color_goz_blue", profileId: "brand_yedicihan", name: "أزرق الثقة", hex: "#025EB8", rgb: "2, 94, 184", usage: "PRIMARY", description: "لون الهوية الأساسي ولون التمييز في اللوحة.", order: 1 },
  { id: "color_goz_navy", profileId: "brand_yedicihan", name: "كحلي داكن", hex: "#10212B", rgb: "16, 33, 43", usage: "TEXT", description: "العناوين ولوحات الثقة والأسطح الجادة في اللوحة.", order: 2 },
  { id: "color_goz_ivory", profileId: "brand_yedicihan", name: "خلفية دافئة", hex: "#FFFDF8", rgb: "255, 253, 248", usage: "BACKGROUND", description: "خلفية ناعمة لصفحات الهوية الموجهة للمتبرعين.", order: 3 },
];

export const brandFonts: BrandFont[] = [
  { id: "font_goz_ui", profileId: "brand_yedicihan", name: "System UI", usage: "واجهة اللوحة", fallback: "Inter, Arial, sans-serif", source: "system", notes: "مستقر لشاشات اللوحة الداخلية." },
];

export const brandGuidelines: BrandGuideline[] = [
  {
    id: "guide_goz_proof",
    profileId: "brand_yedicihan",
    section: "proof",
    title: "الدليل قبل الضغط",
    body: "يجب أن يعرض نص الحملة تحديثات ميدانية أو إيصالات أو دليلًا تشغيليًا قبل طلب مبلغ أعلى.",
    examples: ["الإيصال متاح بعد التبرع", "يُشارك التحديث الميداني بعد التوزيع"],
    order: 1,
  },
  {
    id: "guide_goz_dignity",
    profileId: "brand_yedicihan",
    section: "donor-dignity",
    title: "احترام كرامة المستفيد",
    body: "تجنّب اللغة التي تُهين متلقّي المساعدة. أظهر الحاجة باحترام مع خطوة تالية واضحة.",
    examples: ["ادعم أسرة بطرد غذائي موثّق", "لا تستخدم عبارات مبالغ فيها من الشفقة"],
    order: 2,
  },
  {
    id: "guide_global_ai",
    profileId: "brand_yedicihan",
    section: "cta",
    title: "مخرجات الذكاء الاصطناعي مسودات فقط",
    body: "قد يقترح الذكاء الاصطناعي نصوصًا وترجمات وفحوص ضوابط، لكنه لا يستطيع النشر أو إرسال الرسائل أو تغيير الميزانيات أو اعتماد الأصول.",
    examples: ["مسودة فقط", "بحاجة إلى اعتماد بشري"],
    order: 3,
  },
];

export const brandMessageFrameworks: BrandMessageFramework[] = [
  {
    id: "framework_goz_friday",
    profileId: "brand_yedicihan",
    name: "رسائل الجمعة",
    type: "FRIDAY",
    locale: "tr",
    structure: ["دعاء قصير", "حاجة موثّقة", "إجراء التبرع", "إشارة الإيصال/الدليل"],
    sampleText: "Cuma iyiliğinizi bugün güvenli bağışla ulaştırın. Bağış sonrası makbuz ve güncelleme paylaşılır.",
    doList: ["اجعلها قصيرة", "اذكر الإيصال", "استخدم زر إجراء واحدًا"],
    dontList: ["لا تَعِد بنتائج محددة دون دليل", "لا تضغط بالشعور بالذنب"],
  },
  {
    id: "framework_goz_thank_you",
    profileId: "brand_yedicihan",
    name: "الشكر",
    type: "THANK_YOU",
    locale: "tr",
    structure: ["امتنان", "ملخص التبرع", "ملاحظة الإيصال", "التحديث التالي"],
    sampleText: "Bağışınız için teşekkür ederiz. Makbuzunuz hazır olduğunda paylaşılacak, saha güncellemesi ayrıca iletilecektir.",
    doList: ["أكّد الثقة", "اشرح خطوة الدليل التالية"],
    dontList: ["لا تضف طلبًا قويًا ثانيًا مباشرة"],
  },
  {
    id: "framework_goz_reactivation",
    profileId: "brand_yedicihan",
    name: "إعادة تفعيل المتبرع",
    type: "DONOR_REACTIVATION",
    locale: "tr",
    structure: ["تقدير دافئ", "مشروع مناسب", "طلب بسيط", "احترام إلغاء الاشتراك"],
    sampleText: "Daha önceki desteğiniz için teşekkür ederiz. Dilerseniz bu ayki yardım çalışmasına güvenli bağışla katılabilirsiniz.",
    doList: ["احترم الدعم السابق", "اجعل إلغاء الاشتراك محترمًا"],
    dontList: ["لا تُخجل المتبرعين غير النشطين", "لا تُلمّح إلى الإلزام"],
  },
  {
    id: "framework_goz_general",
    profileId: "brand_yedicihan",
    name: "حملة عامة",
    type: "GENERAL",
    locale: "tr",
    structure: ["الحاجة", "إشارة الثقة", "المبلغ/الإجراء", "الدليل"],
    sampleText: "Bugün güvenli bağışla sahadaki çalışmaya destek olun. Makbuz ve güncelleme bağış sonrası paylaşılır.",
    doList: ["زر إجراء أساسي واحد", "سطر إيصال واضح"],
    dontList: ["لا تخلط حملات كثيرة في رسالة واحدة"],
  },
];
