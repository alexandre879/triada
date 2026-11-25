/* ==========================================================================
   TRIADA — store data
   Edit this file to change contacts, prices, products and texts.
   Everything marked  // TODO  is a placeholder that needs your real info.
   ========================================================================== */
import { RU } from './i18n-ru.js';

const TRIADA = (() => {

  const CONFIG = {
    brand: 'ტრიადა',
    brandLatin: 'TRIAD',
    tiktok: 'https://www.tiktok.com/@triada25',
    tiktokHandle: '@triada25',
    facebook: 'https://www.facebook.com/61564148285577',   // the shop's Facebook page
    instagram: 'https://www.instagram.com/triad_georgia/',
    instagramHandle: '@triad_georgia',
    whatsapp: '995592007786',  // WhatsApp +995 592 00 77 86 (no +, no spaces); the server's SHOP_WHATSAPP overrides it
    phone: '',                 // TODO e.g. '+995 555 12 34 56'
    email: '',                 // TODO e.g. 'info@triadasell.com'
    address: { ka: 'თბილისი, საქართველო', en: 'Tbilisi, Georgia', ru: 'Тбилиси, Грузия' }, // TODO exact workshop address
    hours: { ka: 'ორშ–შაბ 10:00–19:00', en: 'Mon–Sat 10:00–19:00', ru: 'Пн–Сб 10:00–19:00' },   // TODO
    legalName: '',             // TODO registered business name, shown on the Terms page
    legalId: '',               // TODO identification code (საიდენტიფიკაციო კოდი)
    currency: '₾',
    engravingFee: 5,           // TODO personalization price (₾)
    freeShipFrom: 0,           // free delivery from this amount (₾); 0 = off — filled from the server
    shipping: { tbilisi_express: 10, tbilisi: 6, regions: 8, village: 13, township: 13, pickup: 0 }, // ₾, from the server
    courier: { name: '', phone: '' }, // the courier company (hotline shown once an order is handed over)
    videoMaxMb: 28,            // review video size limit
    imageMaxMb: 15,            // "your own design" picture size limit (from the server)
    beltSizes: [110, 115, 120, 125, 130, 135, 140, 145, 150],
    maxEngraving: 12,
    paymentProviders: [],      // filled from the server: banks enabled for card payments
    // store links for the native apps, shown on /app once they exist (apk = file hosted on our site, e.g. '/download/triada.apk')
    app: { android: '', ios: '', apk: '' },
    requireLogin: true,        // filled from the server: placing an order needs a phone sign-in
    assistant: false,          // filled from the server: the AI assistant is on (ANTHROPIC_API_KEY set)
    paymentMethods: ['cod'],   // filled from the server: cod = cash hand to hand, transfer = bank transfer, card = online
    // checkout map (the server can switch the tile service); bounds = Georgia (south, west, north, east)
    map: { tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', bounds: [41.0, 39.9, 43.7, 46.8] },
    stats: { followers: '10.4K', likes: '162.7K', videos: '125' } // from TikTok, Nov 2026
  };

  const COLORS = {
    black:    { hex: '#1f1b19', ka: 'შავი',             en: 'Black', ru: 'Чёрный' },
    espresso: { hex: '#3d2519', ka: 'მუქი ყავისფერი',   en: 'Espresso', ru: 'Эспрессо' },
    cognac:   { hex: '#8c4b22', ka: 'კონიაკისფერი',      en: 'Cognac', ru: 'Коньячный' },
    tan:      { hex: '#b87a40', ka: 'ღია ყავისფერი',     en: 'Tan', ru: 'Светло-коричневый' },
    forest:   { hex: '#2f4c37', ka: 'მწვანე',            en: 'Forest green', ru: 'Зелёный' },
    burgundy: { hex: '#6b1f2c', ka: 'ბორდო',             en: 'Burgundy', ru: 'Бордовый' },
    red:      { hex: '#a12428', ka: 'წითელი',            en: 'Red', ru: 'Красный' },
    navy:     { hex: '#1f2b47', ka: 'მუქი ლურჯი',        en: 'Navy', ru: 'Тёмно-синий' },
    lavender: { hex: '#9a8cc0', ka: 'იასამნისფერი',      en: 'Lavender', ru: 'Лавандовый' },
    walnut:   { hex: '#6a4428', ka: 'კაკალი',            en: 'Walnut', ru: 'Орех', wood: true },
    oak:      { hex: '#a8763f', ka: 'მუხა',              en: 'Oak', ru: 'Дуб', wood: true },
    wenge:    { hex: '#3b2a20', ka: 'ვენგე',             en: 'Wenge', ru: 'Венге', wood: true }
  };

  const CATEGORIES = [
    { id: 'belts',       art: 'belt',       color: 'cognac',   ka: 'ქამრები',         en: 'Belts', ru: 'Ремни' },
    { id: 'wallets',     art: 'wallet',     color: 'forest',   ka: 'საფულეები',       en: 'Wallets', ru: 'Кошельки' },
    { id: 'accessories', art: 'cardholder', color: 'burgundy', ka: 'აქსესუარები',     en: 'Accessories', ru: 'Аксессуары' },
    { id: 'nardi',       art: 'nardi',      color: 'walnut',   ka: 'ნარდი',           en: 'Nardi', ru: 'Нарды' },
    { id: 'bags',        art: 'bag',        color: 'black',    ka: 'ჩანთები',         en: 'Bags', ru: 'Сумки' },
    { id: 'sets',        art: 'giftset',    color: 'espresso', ka: 'სასაჩუქრე ნაკრები', en: 'Gift sets', ru: 'Подарочные наборы' }
  ];

  const leatherCare = {
    ka: 'შეინახეთ მშრალ ადგილას. დაბინძურების შემთხვევაში გაწმინდეთ მშრალი რბილი ქსოვილით. 2–3 თვეში ერთხელ დაიტანეთ ტყავის კრემი — ტყავი დროთა განმავლობაში უფრო ლამაზ ელფერს იძენს.',
    en: 'Keep dry. Wipe with a soft dry cloth. Condition with leather cream every 2–3 months — the leather develops a richer patina over time.', ru: 'Храните в сухом месте. Протирайте мягкой сухой тканью. Раз в 2–3 месяца обрабатывайте кремом для кожи — со временем кожа приобретает благородную патину.'
  };
  const woodCare = {
    ka: 'მოერიდეთ პირდაპირ მზეს და ტენიან გარემოს. გაწმინდეთ მშრალი ქსოვილით.',
    en: 'Avoid direct sun and humidity. Wipe with a dry cloth.', ru: 'Берегите от прямого солнца и влаги. Протирайте сухой тканью.'
  };

  // price: ₾. Only the belts' 25₾ comes from TikTok — the rest are TODO placeholders.
  const PRODUCTS = [
    {
      id: 'belt-classic', cat: 'belts', art: 'belt', price: 25, sizes: true, personal: true,
      colors: ['black', 'espresso', 'cognac', 'tan', 'forest', 'burgundy', 'navy'],
      badges: ['promo', 'bestseller'], pop: 96, added: 3, photo: 'tt-green-belts.jpg',
      name: { ka: 'კლასიკური ტყავის ქამარი', en: 'Classic Leather Belt', ru: 'Классический кожаный ремень' },
      short: {
        ka: 'ნატურალური ტყავი, მყარი ბალთა და ხელით დამუშავებული კიდეები. ყოველდღიური ქამარი, რომელიც წლობით გაგიძლებს.',
        en: 'Genuine leather, a solid buckle and hand-finished edges. An everyday belt built to last for years.', ru: 'Натуральная кожа, прочная пряжка и края, обработанные вручную. Ремень на каждый день, который прослужит годами.'
      },
      details: {
        ka: ['100% ნატურალური ტყავი', 'სიგანე: 3.5 სმ', 'ზომები: 110–150 სმ', 'მეტალის ბალთა', 'დამზადებულია საქართველოში'],
        en: ['100% genuine leather', 'Width: 3.5 cm', 'Sizes: 110–150 cm', 'Metal buckle', 'Made in Georgia'], ru: ['100% натуральная кожа', 'Ширина: 3,5 см', 'Размеры: 110–150 см', 'Металлическая пряжка', 'Сделано в Грузии']
      },
      care: leatherCare
    },
    {
      id: 'belt-croc', cat: 'belts', art: 'beltCroc', price: 25, sizes: true, personal: true,
      colors: ['espresso', 'cognac', 'black', 'burgundy'],
      badges: ['promo'], pop: 82, added: 4, photo: 'tt-croc-belts.jpg',
      name: { ka: 'ქამარი კროკოდილის ტექსტურით', en: 'Croc-Embossed Belt', ru: 'Ремень с тиснением под крокодила' },
      short: {
        ka: 'ტყავი კროკოდილის ტექსტურის რელიეფით — გამორჩეული დეტალი კლასიკური სტილისთვის.',
        en: 'Leather with a crocodile-texture emboss — a standout detail for a classic look.', ru: 'Кожа с рельефом под крокодила — яркая деталь классического образа.'
      },
      details: {
        ka: ['ნატურალური ტყავი რელიეფური დამუშავებით', 'სიგანე: 3.5 სმ', 'ზომები: 110–150 სმ', 'მეტალის ბალთა'],
        en: ['Genuine embossed leather', 'Width: 3.5 cm', 'Sizes: 110–150 cm', 'Metal buckle'], ru: ['Натуральная кожа с тиснением', 'Ширина: 3,5 см', 'Размеры: 110–150 см', 'Металлическая пряжка']
      },
      care: leatherCare
    },
    {
      id: 'belt-buffalo', cat: 'belts', art: 'beltBuffalo', price: 45, sizes: true, personal: true,
      colors: ['black', 'espresso', 'cognac'],
      badges: ['new'], pop: 90, added: 6, photo: 'tt-buffalo.jpg',
      name: { ka: 'კამეჩის ტყავის ქამარი', en: 'Buffalo Leather Belt', ru: 'Ремень из буйволиной кожи' },
      short: {
        ka: 'სქელი და მკვრივი კამეჩის ტყავი — ძლიერი ხასიათის ქამარი, რომელიც დროთა განმავლობაში სულ უფრო ლამაზდება.',
        en: 'Thick, dense buffalo leather — a belt with real character that only gets better with age.', ru: 'Толстая плотная буйволиная кожа — ремень с характером, который с годами становится только лучше.'
      },
      details: {
        ka: ['კამეჩის (ბუფალოს) ნატურალური ტყავი', 'სიგანე: 4 სმ', 'ზომები: 110–150 სმ', 'ანტიკური ბალთა'],
        en: ['Genuine buffalo leather', 'Width: 4 cm', 'Sizes: 110–150 cm', 'Antique-finish buckle'], ru: ['Натуральная буйволиная кожа', 'Ширина: 4 см', 'Размеры: 110–150 см', 'Пряжка под старину']
      },
      care: leatherCare
    },
    {
      id: 'wallet-bifold', cat: 'wallets', art: 'wallet', price: 45, personal: true,
      colors: ['black', 'espresso', 'cognac', 'forest', 'burgundy', 'lavender', 'navy'],
      badges: ['bestseller'], pop: 100, added: 5, photo: 'tt-wallets.jpg',
      name: { ka: 'კლასიკური საფულე', en: 'Classic Bifold Wallet', ru: 'Классический кошелёк' },
      short: {
        ka: 'კომპაქტური, ორად მოკეცილი საფულე ბარათების ოთხი უჯრით და კუპიურების განყოფილებით.',
        en: 'A compact bifold with four card slots and a full-length note pocket.', ru: 'Компактный кошелёк-книжка с четырьмя отделениями для карт и отделением для купюр.'
      },
      details: {
        ka: ['ნატურალური ტყავი', '4 ბარათის უჯრა + კუპიურების განყოფილება', 'ზომა: 11 × 9 სმ', 'ხელით ნაკერი'],
        en: ['Genuine leather', '4 card slots + note pocket', 'Size: 11 × 9 cm', 'Hand-stitched'], ru: ['Натуральная кожа', '4 отделения для карт + отделение для купюр', 'Размер: 11 × 9 см', 'Ручная прошивка']
      },
      care: leatherCare
    },
    {
      id: 'wallet-croc', cat: 'wallets', art: 'walletCroc', price: 55, personal: true,
      colors: ['espresso', 'cognac', 'black'],
      badges: ['new'], pop: 92, added: 7, photo: 'tt-wallets.jpg',
      name: { ka: 'საფულე კროკოს ტექსტურით', en: 'Croc-Textured Wallet', ru: 'Кошелёк с текстурой крокодила' },
      short: {
        ka: 'ჩვენი ყველაზე ნანახი TikTok-ის სიახლე — კლასიკური საფულე კროკოდილის ტექსტურის ტყავისგან.',
        en: 'Our most-watched TikTok drop — the classic bifold in crocodile-textured leather.', ru: 'Самая популярная новинка нашего TikTok — классический кошелёк из кожи с текстурой крокодила.'
      },
      details: {
        ka: ['რელიეფური ნატურალური ტყავი', '4 ბარათის უჯრა + კუპიურების განყოფილება', 'ზომა: 11 × 9 სმ'],
        en: ['Genuine embossed leather', '4 card slots + note pocket', 'Size: 11 × 9 cm'], ru: ['Натуральная кожа с тиснением', '4 отделения для карт + отделение для купюр', 'Размер: 11 × 9 см']
      },
      care: leatherCare
    },
    {
      id: 'wallet-long', cat: 'wallets', art: 'walletLong', price: 65, personal: true,
      colors: ['black', 'burgundy', 'espresso', 'forest', 'red'],
      badges: [], pop: 70, added: 2, photo: 'tt-colors.jpg',
      name: { ka: 'გრძელი საფულე ღილით', en: 'Long Snap Wallet', ru: 'Длинный кошелёк на кнопке' },
      short: {
        ka: 'ფართო საფულე ღილიანი ჩამკეტით — ადგილი ბარათებისთვის, კუპიურებისთვის და ხურდისთვის.',
        en: 'A roomy long wallet with a snap closure — space for cards, notes and coins.', ru: 'Вместительный длинный кошелёк на кнопке — место для карт, купюр и мелочи.'
      },
      details: {
        ka: ['ნატურალური ტყავი', '8 ბარათის უჯრა, ხურდის ჯიბე', 'ზომა: 19 × 10 სმ', 'მეტალის ღილი'],
        en: ['Genuine leather', '8 card slots, coin pocket', 'Size: 19 × 10 cm', 'Metal snap'], ru: ['Натуральная кожа', '8 отделений для карт, карман для мелочи', 'Размер: 19 × 10 см', 'Металлическая кнопка']
      },
      care: leatherCare
    },
    {
      id: 'cardholder', cat: 'accessories', art: 'cardholder', price: 20, personal: true,
      colors: ['black', 'cognac', 'forest', 'lavender', 'burgundy', 'navy', 'tan'],
      badges: [], pop: 86, added: 4, photo: 'tt-colors.jpg',
      name: { ka: 'ბარათის ქეისი', en: 'Card Holder', ru: 'Картхолдер' },
      short: {
        ka: 'მსუბუქი და თხელი — 4–6 ბარათი და მოკეცილი კუპიურა ჯიბეში თითქმის შეუმჩნევლად.',
        en: 'Slim and light — 4–6 cards and a folded note, barely noticeable in your pocket.', ru: 'Тонкий и лёгкий — 4–6 карт и сложенная купюра, почти незаметный в кармане.'
      },
      details: {
        ka: ['ნატურალური ტყავი', '3 ჯიბე', 'ზომა: 10 × 7 სმ'],
        en: ['Genuine leather', '3 pockets', 'Size: 10 × 7 cm'], ru: ['Натуральная кожа', '3 кармана', 'Размер: 10 × 7 см']
      },
      care: leatherCare
    },
    {
      id: 'passport', cat: 'accessories', art: 'passport', price: 35, personal: true,
      colors: ['black', 'espresso', 'cognac', 'burgundy', 'navy', 'forest'],
      badges: [], pop: 60, added: 1, photo: 'tt-colors.jpg',
      name: { ka: 'პასპორტის ყდა', en: 'Passport Cover', ru: 'Обложка для паспорта' },
      short: {
        ka: 'დაიცავით პასპორტი სტილით — იდეალური საჩუქარი მოგზაურისთვის, სახელის ქარგვით.',
        en: 'Protect your passport in style — the perfect traveller’s gift, with your name on it.', ru: 'Защитите паспорт со вкусом — идеальный подарок путешественнику, с вашим именем.'
      },
      details: {
        ka: ['ნატურალური ტყავი', '2 ბარათის უჯრა შიგნით', 'ზომა: 14 × 10 სმ'],
        en: ['Genuine leather', '2 inner card slots', 'Size: 14 × 10 cm'], ru: ['Натуральная кожа', '2 отделения для карт внутри', 'Размер: 14 × 10 см']
      },
      care: leatherCare
    },
    {
      id: 'keychain', cat: 'accessories', art: 'keychain', price: 12, personal: true,
      colors: ['black', 'cognac', 'tan', 'forest', 'burgundy', 'navy', 'lavender', 'red'],
      badges: [], pop: 66, added: 2, photo: 'tt-croc-hide.jpg',
      name: { ka: 'ტყავის ბრელოკი', en: 'Leather Key Fob', ru: 'Кожаный брелок' },
      short: {
        ka: 'პატარა საჩუქარი დიდი ყურადღებით — ტყავის ბრელოკი ინიციალებით.',
        en: 'A small gift with big thought — a leather key fob with your initials.', ru: 'Маленький подарок с большим вниманием — кожаный брелок с вашими инициалами.'
      },
      details: {
        ka: ['ნატურალური ტყავი', 'მეტალის რგოლი', 'სიგრძე: 10 სმ'],
        en: ['Genuine leather', 'Metal key ring', 'Length: 10 cm'], ru: ['Натуральная кожа', 'Металлическое кольцо', 'Длина: 10 см']
      },
      care: leatherCare
    },
    {
      id: 'bag-cross', cat: 'bags', art: 'bag', price: 120, personal: true,
      colors: ['forest', 'black', 'cognac', 'burgundy'],
      badges: [], pop: 74, added: 3, photo: 'tt-wallets.jpg',
      name: { ka: 'მხარზე გადასაკიდი ჩანთა', en: 'Leather Crossbody Bag', ru: 'Кожаная сумка через плечо' },
      short: {
        ka: 'კომპაქტური ჩანთა რეგულირებადი სახელურით — ტელეფონი, საფულე და გასაღებები ერთ ადგილას.',
        en: 'A compact bag with an adjustable strap — phone, wallet and keys in one place.', ru: 'Компактная сумка с регулируемым ремнём — телефон, кошелёк и ключи в одном месте.'
      },
      details: {
        ka: ['ნატურალური ტყავი', 'რეგულირებადი სახელური', 'ზომა: 22 × 16 × 6 სმ', 'მაგნიტური ჩამკეტი'],
        en: ['Genuine leather', 'Adjustable strap', 'Size: 22 × 16 × 6 cm', 'Magnetic closure'], ru: ['Натуральная кожа', 'Регулируемый ремень', 'Размер: 22 × 16 × 6 см', 'Магнитная застёжка']
      },
      care: leatherCare
    },
    {
      id: 'nardi-borjgali', cat: 'nardi', art: 'nardi', price: 180, personal: true,
      colors: ['walnut', 'oak', 'wenge'],
      badges: ['gift'], pop: 78, added: 5, photo: 'tt-nardi.jpg',
      name: { ka: 'ნარდი „ბორჯღალი“', en: 'Borjgali Nardi Set', ru: 'Нарды «Борджгали»' },
      short: {
        ka: 'ხის ნარდი ბორჯღალის ორნამენტით და ტყავის ჩანთით. საჩუქარი, რომელიც თაობიდან თაობას გადაეცემა.',
        en: 'A wooden backgammon set with a Borjgali ornament and a leather carry case. A gift passed down through generations.', ru: 'Деревянные нарды с орнаментом борджгали и кожаным чехлом. Подарок, который передают из поколения в поколение.'
      },
      details: {
        ka: ['ნატურალური ხე, ორნამენტის გრავირება', 'კომპლექტში: ქვები და კამათლები', 'ტყავის ჩასადები ჩანთა', 'ზომა: 50 × 25 სმ (დაკეცილი)'],
        en: ['Solid wood, engraved ornament', 'Includes checkers and dice', 'Leather carry case', 'Size: 50 × 25 cm (closed)'], ru: ['Натуральное дерево, гравировка орнамента', 'В комплекте шашки и кости', 'Кожаный чехол', 'Размер: 50 × 25 см (в сложенном виде)']
      },
      care: woodCare
    },
    {
      id: 'nardi-custom', cat: 'nardi', art: 'nardiCustom', price: 250, personal: true, personalIncluded: true,
      colors: ['wenge', 'walnut', 'oak'],
      badges: ['gift'], pop: 72, added: 6, photo: 'tt-nardi.jpg',
      name: { ka: 'ნარდი პერსონალური გრავირებით', en: 'Custom-Engraved Nardi', ru: 'Нарды с персональной гравировкой' },
      short: {
        ka: 'თქვენი სახელი, გვარი ან ლოგო ნარდის ზედაპირზე — გრავირება ფასში შედის.',
        en: 'Your name, family name or logo engraved on the lid — engraving is included in the price.', ru: 'Ваше имя, фамилия или логотип на крышке нард — гравировка входит в цену.'
      },
      details: {
        ka: ['ნატურალური ხე', 'პერსონალური გრავირება ფასში შედის', 'ტყავის ჩასადები ჩანთა', 'მზადდება 3–5 დღეში'],
        en: ['Solid wood', 'Personal engraving included', 'Leather carry case', 'Made to order in 3–5 days'], ru: ['Натуральное дерево', 'Персональная гравировка входит в цену', 'Кожаный чехол', 'Изготовление за 3–5 дней']
      },
      care: woodCare
    },
    {
      id: 'gift-set', cat: 'sets', art: 'giftset', price: 69, personal: true,
      colors: ['black', 'espresso', 'cognac', 'forest'],
      badges: ['gift'], pop: 68, added: 4, photo: 'tt-colors.jpg',
      name: { ka: 'სასაჩუქრე ნაკრები', en: 'Gift Set', ru: 'Подарочный набор' },
      short: {
        ka: 'საფულე + ბარათის ქეისი + ბრელოკი ერთ ფერში, სასაჩუქრე შეფუთვით. ცალ-ცალკე ყიდვაზე იაფია.',
        en: 'Wallet + card holder + key fob in one colour, gift-boxed. Cheaper than buying them separately.', ru: 'Кошелёк + картхолдер + брелок в одном цвете, в подарочной коробке. Дешевле, чем по отдельности.'
      },
      details: {
        ka: ['კლასიკური საფულე', 'ბარათის ქეისი', 'ტყავის ბრელოკი', 'სასაჩუქრე ყუთი'],
        en: ['Classic bifold wallet', 'Card holder', 'Leather key fob', 'Gift box'], ru: ['Классический кошелёк', 'Картхолдер', 'Кожаный брелок', 'Подарочная коробка']
      },
      care: leatherCare
    }
  ];

  // Real videos from tiktok.com/@triada25 (play counts as of Nov 2026)
  const TIKTOK = [
    { id: '7701282693010476308', img: 'tt-wallets.jpg',     plays: '21.3K', ka: 'საფულეების ახალი პარტია ჩვენს მაღაზიაში', en: 'A fresh batch of wallets in our shop', ru: 'Новая партия кошельков в нашем магазине' },
    { id: '7679486873919769863', img: 'tt-buffalo.jpg',     plays: '7.4K',  ka: 'კამეჩის, ანუ ბუფალოს ტყავის ქამრებიც გვაქვს', en: 'We make buffalo leather belts too', ru: 'У нас есть и ремни из буйволиной кожи' },
    { id: '7695727571283102997', img: 'tt-machines.jpg',    plays: '5.6K',  ka: 'დანადგარები გვემატება — წარმოებას და ხარისხს ვზრდით', en: 'New machines — scaling up quality and production', ru: 'Новые станки — растут качество и объём производства' },
    { id: '7686069413518314772', img: 'tt-green-belts.jpg', plays: '4.0K',  ka: 'აქცია გრძელდება: ქამრები 25 ლარად', en: 'The promo continues: belts for 25₾', ru: 'Акция продолжается: ремни за 25 ₾' },
    { id: '7687287654886509844', img: 'tt-croc-belts.jpg',  plays: '3.7K',  ka: 'ფერების არჩევანი გაიზრდება — ფასი ისევ 25 ლარია', en: 'More colours coming — still 25₾', ru: 'Цветов станет больше — цена всё та же, 25 ₾' },
    { id: '7685821869181799700', img: 'tt-croc-hide.jpg',   plays: '3.7K',  ka: 'სიახლეები ყოველთვის გვაქვს', en: 'There’s always something new', ru: 'У нас всегда есть новинки' },
    { id: '7678701377735888135', img: 'tt-colors.jpg',      plays: '2.3K',  ka: 'რა დროს გაჩერებაა — ახალი ფერები', en: 'No time to stop — new colours', ru: 'Не время останавливаться — новые цвета' },
    { id: '7681170978835025160', img: 'tt-nardi.jpg',       plays: '1.8K',  ka: 'ნარდების მარაგი შეივსო', en: 'Nardi sets back in stock', ru: 'Нарды снова в наличии' }
  ];

  const FAQ = [
    {
      q: { ka: 'როგორ შევარჩიო ქამრის ზომა?', en: 'How do I choose my belt size?', ru: 'Как выбрать размер ремня?' },
      a: {
        ka: 'გაზომეთ თქვენი ამჟამინდელი ქამარი ბალთიდან იმ ნახვრეტამდე, რომელსაც ყველაზე ხშირად იყენებთ, ან შარვლის წელის ზომას დაუმატეთ 15 სმ. პროდუქტის გვერდზე ზომის კალკულატორიც გვაქვს.',
        en: 'Measure your current belt from the buckle to the hole you use most, or add 15 cm to your trouser waist size. There is a size calculator on every belt page.', ru: 'Измерьте ваш нынешний ремень от пряжки до отверстия, которым пользуетесь чаще всего, или прибавьте 15 см к обхвату талии по брюкам. На странице каждого ремня есть калькулятор размера.'
      }
    },
    {
      q: { ka: 'რამდენ ხანში მივიღებ შეკვეთას?', en: 'How fast is delivery?', ru: 'Как быстро доставка?' },
      a: {
        ka: 'თბილისში — მეორე დღეს (10 ₾) ან კვირის განმავლობაში (6 ₾). რეგიონებში — კვირის განმავლობაში: ქალაქი 8 ₾, სოფელი და დაბა 13 ₾. პერსონალიზებულ ნივთს დამატებით 1–2 დღე სჭირდება. ყოველ ეტაპზე SMS-ით გაცნობებთ.',
        en: 'Tbilisi: next day (10 ₾) or within a week (6 ₾). Regions, within a week: city 8 ₾, village or township 13 ₾. Personalised items need 1–2 extra days. You get an SMS at every step.', ru: 'Тбилиси: на следующий день (10 ₾) или в течение недели (6 ₾). Регионы, в течение недели: город 8 ₾, село или посёлок 13 ₾. Персонализированным изделиям нужно на 1–2 дня больше. На каждом этапе вы получите SMS.'
      }
    },
    {
      q: { ka: 'შესაძლებელია სახელის ან ლოგოს ქარგვა?', en: 'Can you add a name or logo?', ru: 'Можно ли вышить имя или логотип?' },
      a: {
        ka: 'დიახ! ნებისმიერ ნივთზე შეგვიძლია ინიციალების, სახელის, თარიღის ან კომპანიის ლოგოს ქარგვა/გრავირება. სცადეთ ჩვენი პერსონალიზაციის სტუდია.',
        en: 'Yes! We can add initials, a name, a date or your company logo to any item. Try our personalisation studio.', ru: 'Да! На любом изделии можем вышить или выгравировать инициалы, имя, дату или логотип компании. Попробуйте нашу студию персонализации.'
      }
    },
    {
      q: { ka: 'აგზავნით საზღვარგარეთ?', en: 'Do you ship abroad?', ru: 'Доставляете ли вы за границу?' },
      a: {
        ka: 'ჩვენი ნაწარმი უკვე საზღვრებს გასცდა. საერთაშორისო მიწოდებისთვის მოგვწერეთ და ინდივიდუალურად შევათანხმებთ.',
        en: 'Our products have already travelled beyond Georgia. Message us and we’ll arrange international shipping individually.', ru: 'Наши изделия уже путешествуют за пределы Грузии. Напишите нам — договоримся о международной доставке индивидуально.'
      }
    },
    {
      q: { ka: 'შემიძლია ნივთის დაბრუნება?', en: 'Can I return an item?', ru: 'Можно ли вернуть изделие?' },
      a: {
        ka: 'გამოუყენებელი, არაპერსონალიზებული ნივთის დაბრუნება ან გაცვლა შესაძლებელია მიღებიდან 14 დღის განმავლობაში.',
        en: 'Unused, non-personalised items can be returned or exchanged within 14 days of delivery.', ru: 'Неиспользованные изделия без персонализации можно вернуть или обменять в течение 14 дней с момента получения.'
      }
    }
  ];

  const I18N = {
    ru: RU,
    ka: {
      nav_home: 'მთავარი', nav_shop: 'მაღაზია', nav_personalize: 'პერსონალიზაცია', nav_corporate: 'კომპანიებისთვის', nav_about: 'ჩვენ შესახებ',
      announce: ['ქამრები 25 ₾ — აქცია გრძელდება', 'ზომები 110–150 სმ', 'სახელის ქარგვა ნებისმიერ ნივთზე', 'თბილისში მიწოდება მეორე დღეს', 'მხოლოდ ქართული წარმოება 🇬🇪'],
      search: 'ძიება', search_ph: 'მოძებნე: ქამარი, საფულე, ნარდი…', search_none: 'ვერაფერი მოიძებნა', search_all: 'ყველა შედეგის ნახვა',
      cart: 'კალათა', wishlist: 'რჩეულები', menu: 'მენიუ', close: 'დახურვა', lang_switch: 'English',

      hero_eyebrow: 'ხელნაკეთი ტყავი · საქართველო',
      hero_title: 'მხოლოდ ქართული.<br><em>არაფერი ქართულის გარდა.</em>',
      hero_sub: 'ხელნაკეთი ქამრები, საფულეები და ნარდი ნატურალური ტყავისგან — პირდაპირ ჩვენი სახელოსნოდან, თქვენი სახელის ქარგვით.',
      hero_cta: 'კატალოგის ნახვა', hero_cta2: 'შექმენი შენი',
      hero_card_label: 'ყველა ქამარი', hero_tt_label: 'მოწონება TikTok-ზე',
      social_follow: 'გამოგვყევით',
      // "your own design" (/design)
      nav_design: 'შენი დიზაინი',
      design_eyebrow: 'ინდივიდუალური შეკვეთა', design_title: 'შენი დიზაინი — ჩვენი ხელით',
      design_sub: 'ატვირთე ლოგო, ესკიზი ან ფოტო და მოგვწერე, რა გინდა. ფასს ინდივიდუალურად შევაფასებთ — შეკვეთა მხოლოდ შენი დადასტურების შემდეგ.',
      design_steps: ['გამოგზავნე დიზაინი', 'მიიღე ფასი 1–2 სამუშაო დღეში', 'დაადასტურე და შეუკვეთე', 'დაგიმზადებთ და მოგიტანთ'],
      design_step_item: '1. რა დავამზადოთ?', design_other: 'სხვა ნივთი', design_other_hint: 'აღწერე ქვემოთ',
      design_step_design: '2. შენი დიზაინი', design_upload: 'ატვირთე სურათი',
      design_upload_hint: (n, mb) => `ლოგო, ესკიზი ან ფოტო — მაქსიმუმ ${n} სურათი, თითო ${mb} MB-მდე (JPG, PNG, HEIC)`,
      design_remove: 'წაშლა', design_desc: 'რა გინდა?', design_desc_ph: 'მაგ.: კომპანიის ლოგო ქამრის ბოლოზე, ოქროსფერი ძაფით; ზომა 115 სმ',
      design_color: 'ფერი', design_color_any: 'არ აქვს მნიშვნელობა', design_qty: 'რაოდენობა',
      design_step_contact: '3. კონტაქტი', design_rights: 'ვადასტურებ, რომ ამ სურათების გამოყენების უფლება მაქვს',
      design_send: 'დიზაინის გაგზავნა', design_sending: p => `იგზავნება… ${p}%`, design_note: 'ახლა არაფერს იხდი — ჯერ ფასს გამოგიგზავნით.',
      design_err_too_many: 'მაქსიმუმ 3 სურათი', design_err_too_large: mb => `სურათი ძალიან დიდია (მაქს. ${mb} MB)`, design_err_type: 'ეს ფაილი სურათი არ არის',
      design_sent_title: 'დიზაინი მივიღეთ!',
      design_sent_text: n => `მოთხოვნის ნომერი: ${n}. ფასს 1–2 სამუშაო დღეში გამოგიგზავნით SMS-ით ან WhatsApp-ით. მოთხოვნა შენახულია ამ მოწყობილობაზე — სტატუსს ნებისმიერ დროს ნახავ.`,
      design_open: 'მოთხოვნის ნახვა', design_another: 'კიდევ ერთი დიზაინი', design_mine: 'შენი დიზაინები',
      design_req: n => `დიზაინი ${n}`,
      design_status_new: 'ფასს ვაფასებთ', design_status_quoted: 'ფასი მზადაა', design_status_accepted: 'შეკვეთილია',
      design_status_declined: 'გაუქმებულია', design_status_rejected: 'ვერ დავამზადებთ',
      design_new_text: 'შენი დიზაინი მიღებულია. ფასს 1–2 სამუშაო დღეში გამოგიგზავნით SMS-ით ან WhatsApp-ით და აქაც გამოჩნდება.',
      design_rejected_text: 'სამწუხაროდ, ამ დიზაინს ვერ დავამზადებთ. დაგიკავშირდებით მიზეზის ასახსნელად ან ალტერნატივის შესათავაზებლად.',
      design_declined_text: 'შენ უარი თქვი ამ შეთავაზებაზე. ახალი დიზაინის გამოგზავნა ნებისმიერ დროს შეგიძლია.',
      design_ordered_text: n => `შეკვეთა ${n} გაფორმებულია — სტატუსს შეკვეთის გვერდზე ნახავ.`, design_view_order: 'შეკვეთის ნახვა',
      design_your_pictures: 'შენი სურათები', design_price_each: 'ფასი ერთ ცალზე', design_make_days: d => `დამზადება: ${d} დღე`,
      design_from_workshop: 'სახელოსნოდან', design_confirm_title: 'დაადასტურე და შეუკვეთე', design_confirm: 'დადასტურება და შეკვეთა',
      design_decline: 'არა, მადლობა', design_decline_confirm: 'ნამდვილად გსურს ამ შეთავაზებაზე უარის თქმა?',
      design_not_found: 'მოთხოვნა ვერ მოიძებნა — გახსენი ბმული, რომელიც SMS-ით ან WhatsApp-ით მიიღე.',
      design_cta_title: 'გაქვს შენი დიზაინი ან ლოგო?', design_cta_text: 'ატვირთე და დაგიმზადებთ — ფასს ინდივიდუალურად შევაფასებთ.',
      design_cta: 'გამოგზავნე დიზაინი', design_pdp_link: 'გინდა შენი დიზაინით? ატვირთე ლოგო ან ესკიზი',
      stat_followers: 'გამომწერი TikTok-ზე', stat_likes: 'მოწონება', stat_videos: 'ვიდეო სახელოსნოდან', stat_georgian: 'ქართული წარმოება',

      ticker: ['ნატურალური ტყავი', 'ხელნაკეთი', 'ქარგვა თქვენი სახელით', 'კორპორატიული შეკვეთები', 'მიწოდება მთელ საქართველოში', 'მხოლოდ ქართული'],

      cats_title: 'აირჩიე კატეგორია', cats_sub: 'ყველაფერი, რასაც ჩვენს სახელოსნოში ვქმნით',
      best_title: 'ყველაზე პოპულარული', best_sub: 'რაც TikTok-ზე ყველაზე მეტად მოგეწონათ', view_all: 'ყველას ნახვა',

      promo_eyebrow: 'აქცია გრძელდება',
      promo_title: 'ყველა ქამარი', promo_text: 'კლასიკური და კროკოდილის ტექსტურის ქამრები, ზომები 110-დან 150 სმ-მდე. ფერების არჩევანი სულ იზრდება.',
      promo_cta: 'ქამრების ნახვა',

      pers_eyebrow: 'პერსონალიზაცია',
      pers_title: 'შენი სახელი — შენს ნივთზე',
      pers_text: 'ჩაწერე ტექსტი და ნახე შედეგი მყისიერად. ინიციალები, სახელი, თარიღი ან კომპანიის ლოგო — ნებისმიერ ნივთზე.',
      pers_points: ['ქარგვა ან ლაზერული გრავირება', 'მზადდება 1–2 დღეში', 'იდეალური საჩუქარი'],
      pers_try: 'სცადე აქ', pers_cta: 'გახსენი სტუდია', pers_fee: x => `+${x} ₾ ნებისმიერ ნივთზე`,

      pillars_title: 'ტრიადა — სამი პრინციპი',
      pillars: [
        { t: 'ქართული ტყავის ნაწარმი', d: 'ყველა ნივთი იჭრება, იკერება და მუშავდება ჩვენს სახელოსნოში, საქართველოში.' },
        { t: 'ქარგვის სერვისი', d: 'ნებისმიერი ნივთი შეიძლება გახდეს უნიკალური — თქვენი სახელით, ინიციალებით ან ლოგოთი.' },
        { t: 'საცალო და კორპორატიული', d: 'ვყიდით ცალობით და ვთანამშრომლობთ კომპანიებთან. საბითუმო გაყიდვები მალე.' }
      ],

      tt_title: 'ჩვენი სახელოსნო TikTok-ზე', tt_sub: 'ყოველი ნივთის შექმნის პროცესს ვაზიარებთ — უყურე, როგორ იბადება ქამარი.', tt_follow: 'გამოგვიწერე',

      story_eyebrow: 'სახელოსნოდან', story_title: 'ვზრდით წარმოებას, რომ უხარვეზო ნივთი მოგივიდეთ',
      story_text: 'ახალი დანადგარები, მაღალი ხარისხის ტყავი და მეტი ფერი — ჩვენი ნაწარმი უკვე საზღვრებსაც გასცდა. ვშრომობთ, რომ საქართველოში ქართული იყიდებოდეს.',
      story_cta: 'ჩვენი ისტორია',
      collection: 'კოლექცია', bestsellers: 'ბესტსელერები', philosophy: 'ფილოსოფია', help: 'დახმარება', from_price: n => `${n} ₾-დან`,
      motto: '„შევიძინოთ მხოლოდ ქართული, არაფერი ქართულის გარდა!“',

      faq_title: 'ხშირად დასმული კითხვები',

      // product
      badge_promo: 'აქცია', badge_new: 'ახალი', badge_bestseller: 'ბესტსელერი', badge_gift: 'საჩუქრად',
      color: 'ფერი', size: 'ზომა (სიგრძე)', size_guide: 'ზომის კალკულატორი', qty: 'რაოდენობა',
      choose_size: 'აირჩიე ზომა', choose_size_err: 'გთხოვთ, აირჩიოთ ზომა',
      add_to_cart: 'კალათაში დამატება', buy_now: 'ახლავე ყიდვა', added: 'დაემატა კალათაში',
      personalize_add: 'დაამატე სახელი / ინიციალები', personalize_included: 'გრავირება ფასში შედის',
      personalize_text: 'ტექსტი', personalize_ph: 'მაგ. GIORGI ან ნ.ბ.', font: 'შრიფტი',
      font_classic: 'კლასიკური', font_modern: 'თანამედროვე', font_block: 'ბლოკური',
      chars_left: n => `დარჩა ${n} სიმბოლო`,
      preview_note: 'გამოსახულება საორიენტაციოა — თითოეული ნივთი ხელით მზადდება.',
      trust_genuine: 'ნატურალური ტყავი', trust_handmade: 'ხელნაკეთი საქართველოში', trust_delivery: 'თბილისში — მეორე დღეს', trust_returns: '14 დღე დაბრუნებისთვის',
      tab_desc: 'აღწერა', tab_details: 'დეტალები', tab_care: 'მოვლა', tab_shipping: 'მიწოდება და დაბრუნება',
      shipping_text: s => `თბილისში — მეორე დღეს (${s.tbilisi_express} ₾) ან კვირის განმავლობაში (${s.tbilisi} ₾). რეგიონებში — კვირის განმავლობაში: ქალაქი ${s.regions} ₾, სოფელი ${s.village} ₾, დაბა ${s.township} ₾. გამოუყენებელი, არაპერსონალიზებული ნივთის დაბრუნება შესაძლებელია 14 დღის განმავლობაში.`,
      shipping_free: x => `${x} ₾-დან მიწოდება უფასოა.`,
      related: 'შეიძლება მოგეწონოს',
      view_main: 'ნივთი', view_detail: 'დეტალი', view_photo: 'სახელოსნოდან', view_preview: 'პერსონალიზაციის პრევიუ',
      from_workshop: 'კადრი ჩვენი TikTok-იდან',
      not_found: 'გვერდი ვერ მოიძებნა', not_found_text: 'შესაძლოა ბმული შეიცვალა. სცადეთ მაღაზიიდან.',

      // size guide
      sg_title: 'ქამრის ზომის შერჩევა',
      sg_text: 'ჩაწერეთ შარვლის წელის გარშემოწერილობა (სმ) — ჩვენ შემოგთავაზებთ ზომას. ან გაზომეთ ამჟამინდელი ქამარი ბალთიდან ყველაზე ხშირად გამოყენებულ ნახვრეტამდე.',
      sg_waist: 'წელის ზომა (სმ)', sg_result: n => `გირჩევთ: <strong>${n} სმ</strong>`, sg_table_belt: 'ქამარი', sg_table_waist: 'წელი', sg_apply: 'ამ ზომის არჩევა',

      // shop
      shop_title: 'მაღაზია', shop_sub: 'ქართული ტყავის ნაწარმი — ხელნაკეთი, ხარისხიანი, თქვენთვის.',
      cat_all: 'ყველა', sort: 'დალაგება', sort_popular: 'პოპულარული', sort_new: 'სიახლეები', sort_price_asc: 'ფასი: ზრდადობით', sort_price_desc: 'ფასი: კლებადობით',
      results: n => `${n} ნივთი`, clear: 'გასუფთავება', filter_color: 'ფერი', no_results: 'ამ ფილტრებით ნივთი ვერ მოიძებნა.',
      search_for: q => `ძიება: „${q}“`,
      quick_add: 'კალათაში', choose_options: 'აირჩიე ზომა',

      // cart
      cart_empty: 'კალათა ცარიელია', cart_empty_text: 'დაამატე რამე ლამაზი — მაგალითად, 25-ლარიანი ქამარი.',
      continue: 'ყიდვის გაგრძელება', subtotal: 'ჯამი', checkout: 'შეკვეთის გაფორმება', remove: 'წაშლა',
      free_left: x => `კიდევ <strong>${x} ₾</strong> და მიწოდება უფასოა`, free_ok: 'მიწოდება უფასოა 🎉',
      personalization: 'პერსონალიზაცია', size_short: 'ზომა', color_short: 'ფერი', text_short: 'ტექსტი',
      shipping_calc: 'მიწოდება გამოითვლება შემდეგ ეტაპზე',

      // checkout
      co_title: 'შეკვეთის გაფორმება', co_contact: 'საკონტაქტო ინფორმაცია', co_first: 'სახელი', co_last: 'გვარი', co_phone: 'ტელეფონი', co_email: 'ელ-ფოსტა (არასავალდებულო)',
      co_delivery: 'მიწოდება', ship_tbilisi_express: 'თბილისი — ექსპრესი', ship_tbilisi_express_d: 'მეორე დღეს', ship_tbilisi: 'თბილისი — სტანდარტული', ship_tbilisi_d: 'კვირის განმავლობაში',
      ship_regions: 'რეგიონი — ქალაქი', ship_regions_d: 'კვირის განმავლობაში', ship_village: 'რეგიონი — სოფელი', ship_village_d: 'კვირის განმავლობაში',
      ship_township: 'რეგიონი — დაბა', ship_township_d: 'კვირის განმავლობაში', ship_pickup: 'თვითგატანა სახელოსნოდან', ship_pickup_d: 'შეკვეთის მზადყოფნისთანავე',
      ship_group_tbilisi: 'თბილისი', ship_group_regions: 'რეგიონები, სოფლები და დაბები', ship_group_pickup: 'თვითგატანა', co_settlement: 'სოფელი / დაბა',
      co_city: 'ქალაქი', co_address: 'მისამართი', co_note: 'კომენტარი (არასავალდებულო)',
      co_payment: 'გადახდა', pay_cod: 'ნაღდი ფულით', pay_cod_d: 'ხელიდან ხელში — კურიერთან ან სახელოსნოში, თვითგატანისას', pay_transfer: 'საბანკო გადარიცხვა', pay_transfer_d: 'რეკვიზიტებს გამოგიგზავნით', pay_card: 'ბარათით ონლაინ', pay_card_d: 'მალე',
      co_summary: 'შეკვეთის შეჯამება', shipping: 'მიწოდება', total: 'სულ', free: 'უფასო', co_place: 'შეკვეთის დადასტურება',
      co_terms_title: 'წესები და პირობები', co_terms_a: 'გავეცანი და ვეთანხმები ', co_terms_link: 'წესებსა და პირობებს', co_terms_b: '',
      co_terms_points: ['ფასი, ქარგვა და მიწოდების ღირებულება ჩანს დადასტურებამდე.', 'გამოუყენებელი, არაპერსონალიზებული ნივთის დაბრუნება ან გაცვლა — მიღებიდან 14 დღეში.', 'პერსონალიზებული ნივთი (ქარგვით ან გრავირებით) არ ბრუნდება, თუ წუნი არ აქვს.'],
      co_terms_required: 'შეკვეთისთვის საჭიროა წესებსა და პირობებზე თანხმობა', co_terms_read: 'სრული ტექსტი', co_terms_accept_btn: 'ვეთანხმები',
      err_required: 'შეავსეთ ეს ველი', err_phone: 'შეიყვანეთ სწორი ნომერი (მაგ. 555 12 34 56)', err_fix: 'გთხოვთ, შეასწოროთ მონიშნული ველები',
      err_email: 'შეიყვანეთ სწორი ელ-ფოსტა', err_too_long: 'ტექსტი ძალიან გრძელია',
      err_network: 'სერვერთან კავშირი ვერ დამყარდა. სცადეთ თავიდან.', err_items: 'ზოგიერთი ნივთი აღარ არის ხელმისაწვდომი — გადახედეთ კალათას.',
      err_rate: 'ძალიან ბევრი მცდელობა. სცადეთ ცოტა ხანში.', err_server: 'დაფიქსირდა შეცდომა. სცადეთ თავიდან.',
      co_sending: 'იგზავნება…', co_back: 'მაღაზიაში დაბრუნება', co_empty: 'შეკვეთის გასაფორმებლად კალათაში ნივთი დაამატეთ.',
      track_title: 'შეკვეთის სტატუსი', track_sub: 'შეიყვანეთ შეკვეთის ნომერი და ტელეფონი, რომელიც გამოიყენეთ.',
      track_number: 'შეკვეთის ნომერი', track_btn: 'შემოწმება', track_not_found: 'შეკვეთა ვერ მოიძებნა. შეამოწმეთ ნომერი და ტელეფონი.',
      footer_track: 'შეკვეთის შემოწმება', order_items: 'ნივთები', order_placed: 'განთავსდა', order_cancelled: 'შეკვეთა გაუქმებულია',

      // order
      thanks: 'გმადლობთ! შეკვეთა მიღებულია', order_no: 'შეკვეთის ნომერი',
      order_next: 'ჩვენი გუნდი მალე დაგიკავშირდებათ შეკვეთის დასადასტურებლად. სწრაფი დადასტურებისთვის გამოგვიგზავნეთ შეკვეთა WhatsApp-ით.',
      send_wa: 'გაგზავნე WhatsApp-ით', back_home: 'მთავარზე დაბრუნება', order_missing: 'შეკვეთა ვერ მოიძებნა.',
      wa_new_order: 'ახალი შეკვეთა', wa_name: 'სახელი', wa_phone: 'ტელეფონი', wa_address: 'მისამართი', wa_payment: 'გადახდა', wa_note: 'კომენტარი',

      // studio
      studio_eyebrow: 'პერსონალიზაციის სტუდია', studio_title: 'შექმენი საკუთარი ნივთი',
      studio_sub: 'აირჩიე ნივთი, ფერი და ტექსტი — შედეგს მყისიერად ნახავ.', studio_item: 'ნივთი', studio_add: 'დაამატე კალათაში',

      // corporate
      corp_eyebrow: 'კომპანიებთან თანამშრომლობა', corp_title: 'კორპორატიული საჩუქრები თქვენი ლოგოთი',
      corp_sub: 'ქამრები, საფულეები, ბარათის ქეისები და ნარდი თქვენი კომპანიის ლოგოს ქარგვით ან გრავირებით. პარტნიორებისთვის, თანამშრომლებისთვის და ღონისძიებებისთვის.',
      corp_cta: 'მოთხოვნის გაგზავნა',
      corp_steps_title: 'როგორ ვმუშაობთ',
      corp_steps: [
        { t: 'გამოგვიგზავნეთ ლოგო', d: 'მოგვწერეთ რაოდენობა, ნივთები და ვადა.' },
        { t: 'მოვამზადებთ ნიმუშს', d: 'შეთანხმებამდე ნახავთ ნიმუშს თქვენი ლოგოთი.' },
        { t: 'ვაწარმოებთ და მოგაწვდით', d: 'საკუთარ სახელოსნოში, დათქმულ ვადაში.' }
      ],
      corp_tiers_title: 'ფასდაკლება რაოდენობის მიხედვით', tier_qty: 'რაოდენობა', tier_disc: 'ფასდაკლება', tier_pcs: 'ცალი',
      corp_products_title: 'პოპულარული კორპორატიული საჩუქრები',
      corp_wholesale: 'საბითუმო გაყიდვები მალე! დაგვიტოვეთ კონტაქტი და პირველი შეიტყობთ.',
      corp_form_title: 'მოთხოვნის ფორმა', corp_company: 'კომპანია', corp_person: 'საკონტაქტო პირი', corp_interest: 'რა გაინტერესებთ?', corp_qty: 'სავარაუდო რაოდენობა', corp_msg: 'შეტყობინება',
      corp_types: ['კორპორატიული საჩუქრები', 'საბითუმო შესყიდვა', 'ლოგოს ქარგვა', 'სხვა'],
      corp_send: 'მოთხოვნის გაგზავნა', corp_sent: 'გმადლობთ! მოთხოვნა მზადაა გასაგზავნად.',

      // about
      about_eyebrow: 'ჩვენ შესახებ', about_title: 'ტრიადა — ქართული ტყავის სახელოსნო',
      about_lead: 'ჩვენ ვქმნით ტყავის ნაწარმს საქართველოში — ტყავის შერჩევიდან ბოლო ნაკერამდე. ჩვენი დევიზი მარტივია: შევიძინოთ მხოლოდ ქართული, არაფერი ქართულის გარდა!',
      about_blocks: [
        { img: 'tt-croc-hide.jpg', t: 'ტყავი', d: 'ვარჩევთ მაღალი ხარისხის ნატურალურ ტყავს — მათ შორის კამეჩის და რელიეფური, კროკოდილის ტექსტურის ტყავს.' },
        { img: 'tt-machines.jpg', t: 'წარმოება', d: 'სახელოსნოს ახალი დანადგარები გვემატება, რომ თითოეული ნივთი იდეალური და უხარვეზო იყოს.' },
        { img: 'tt-wallets.jpg', t: 'მაღაზია', d: 'ჩვენს მაღაზიაში ნახავთ ქამრებს, საფულეებს, ჩანთებს და ნარდს — და შეგიძლიათ ადგილზევე შეუკვეთოთ ქარგვა.' }
      ],
      timeline_title: 'ჩვენი გზა',
      timeline: [
        { y: '2020', t: 'TikTok-ზე პირველი ვიდეოები სახელოსნოდან' },
        { y: '10.4K', t: 'ადამიანი ადევნებს თვალს ჩვენს საქმეს' },
        { y: 'დღეს', t: 'ახალი დანადგარები, მეტი ფერი და ნაწარმი საზღვრებს მიღმა' },
        { y: 'მალე', t: 'საბითუმო გაყიდვები და, შესაძლოა, ახალი ფილიალი' }
      ],


      // pages & navigation
      nav_help: 'დახმარება', nav_track: 'შეკვეთის სტატუსი', more_info: 'დაწვრილებით', learn_more: 'დაწვრილებით',
      back_to_shop: 'მაღაზიაში დაბრუნება', faq_more: 'ყველა კითხვა და პასუხი',
      // shop page
      filters: 'ფილტრები', price: 'ფასი', price_any: 'ნებისმიერი', only_personal: 'ქარგვის შესაძლებლობით',
      price_range: (a, b) => (b ? `${a}–${b} ₾` : `${a} ₾+`), search_in_shop: 'მოძებნე მაღაზიაში…', clear_filters: 'ფილტრების მოხსნა',
      // product page
      copy_link: 'ბმულის კოპირება', link_copied: 'ბმული დაკოპირდა', complete_set: 'დაასრულე ნაკრები', recently: 'ახლახან ნანახი',
      // studio
      studio_pick: 'აირჩიე ნივთი', studio_hint: 'ცვლილებები მყისიერად ჩანს — დამატების შემდეგ ტექსტი შეკვეთაში შეინახება.',
      // help centre
      help_title: 'დახმარება', help_sub: 'ყველაფერი მიწოდების, გადახდის, დაბრუნებისა და ზომების შესახებ.',
      help_delivery: 'მიწოდება', help_payment: 'გადახდა', help_returns: 'დაბრუნება და გაცვლა', help_size: 'ქამრის ზომა',
      help_care: 'ტყავის მოვლა', help_faq: 'ხშირი კითხვები', help_contact: 'კონტაქტი',
      help_delivery_th: ['მიწოდების ტიპი', 'ვადა', 'ფასი'],
      help_free_note: x => `${x} ₾-ზე მეტი შეკვეთისას კურიერით მიწოდება უფასოა (ფასდაკლების შემდეგ).`,
      help_personal_note: 'პერსონალიზებულ (ქარგვით ან გრავირებით) ნივთს მზადებისთვის დამატებით 1–2 სამუშაო დღე სჭირდება.',
      help_payment_text: ['ნაღდი ფულით, ხელიდან ხელში — კურიერთან მიწოდებისას ან სახელოსნოში, თვითგატანისას.', 'საბანკო გადარიცხვა — შეკვეთის დადასტურების შემდეგ გამოგიგზავნით რეკვიზიტებს.'],
      help_paypal: c => `PayPal — PayPal-ის ანგარიშით ან ბარათით, PayPal-ის დაცულ გვერდზე. PayPal-ს ლარი არ აქვს, ამიტომ თანხა ჩამოიჭრება ${c === 'EUR' ? 'ევროში' : 'აშშ დოლარში'}, ეროვნული ბანკის დღევანდელი კურსით.`,
      help_returns_text: ['გამოუყენებელი, არაპერსონალიზებული ნივთის დაბრუნება ან გაცვლა შესაძლებელია მიღებიდან 14 დღის განმავლობაში.', 'პერსონალიზებული ნივთი (ქარგვით ან გრავირებით) ინდივიდუალურად მზადდება და დაბრუნებას არ ექვემდებარება, თუ მას ქარხნული წუნი არ აქვს.', 'წუნის შემთხვევაში ნივთს უფასოდ შეგიცვლით ან თანხას დაგიბრუნებთ.', 'დაბრუნებისთვის მოგვწერეთ შეკვეთის ნომრით.'],
      help_care_text: ['შეინახეთ მშრალ ადგილას, პირდაპირი მზისგან მოშორებით.', 'დაბინძურებისას გაწმინდეთ მშრალი რბილი ქსოვილით.', '2–3 თვეში ერთხელ დაიტანეთ ტყავის კრემი.', 'ნატურალურ ტყავს დროთა განმავლობაში ლამაზი პატინა უჩნდება — ეს მისი ხასიათია.'],
      help_contact_text: 'გაქვთ კითხვა? მოგვწერეთ WhatsApp-ით, TikTok-ზე, Facebook-ზე ან Instagram-ზე — ვპასუხობთ სამუშაო საათებში.',
      track_cta: 'შეამოწმე შეკვეთის სტატუსი',
      // card payments
      pay_card_desc: 'Visa · Mastercard · Apple Pay · Google Pay — ბანკის დაცულ გვერდზე',
      help_card_on: names => `ბარათით ონლაინ — Visa, Mastercard, Apple Pay ან Google Pay, ${names}-ის დაცულ გადახდის გვერდზე.`,
      choose_bank: 'რომელი ბანკის გვერდზე გსურთ გადახდა?', any_card_note: 'ნებისმიერი ბანკის ბარათი მიიღება.',
      co_pay: 'გადახდა', co_redirecting: 'ბანკის გვერდზე გადასვლა…',
      err_payment: 'ბანკთან კავშირი ვერ მოხერხდა. შეკვეთა შენახულია — სცადეთ გადახდა ცოტა ხანში.',
      pay_status: 'გადახდა', pay_status_unpaid: 'გადასახდელი', pay_status_pending: 'ელოდება გადახდას', pay_status_paid: 'გადახდილია',
      pay_status_failed: 'გადახდა ვერ შესრულდა', pay_status_refunded: 'თანხა დაბრუნებულია', pay_status_partially_refunded: 'თანხა ნაწილობრივ დაბრუნებულია',
      pay_checking: 'ვამოწმებთ გადახდას ბანკთან…', pay_ok_title: 'გადახდა მიღებულია', pay_failed_title: 'გადახდა ვერ შესრულდა',
      pay_failed_text: 'ბანკმა გადახდა ვერ დაადასტურა. შეკვეთა შენახულია — შეგიძლიათ სცადოთ თავიდან.',
      pay_pending_text: 'ბანკი ჯერ ამუშავებს გადახდას. სტატუსი ავტომატურად განახლდება.',
      pay_now: 'გადახდა ბარათით', pay_retry: 'ხელახლა ცდა', secure_payment: 'ბარათის მონაცემები შეგყავთ ბანკის დაცულ გვერდზე — ჩვენ მათ ვერ ვხედავთ.',
      test_bank_note: 'სატესტო რეჟიმი — ნამდვილი თანხა არ ჩამოიჭრება',
      // PayPal (it has no lari: charged in dollars/euros at the National Bank rate)
      paypal_d: 'PayPal-ის ანგარიშით ან ბარათით, PayPal-ის დაცულ გვერდზე',
      paypal_quote: x => `PayPal-ზე გადაიხდით დაახლოებით ${x}`,
      paypal_rate_note: c => `PayPal-ს ლარი არ აქვს, ამიტომ თანხა ჩამოიჭრება ${c === 'EUR' ? 'ევროში' : 'აშშ დოლარში'} — საქართველოს ეროვნული ბანკის დღევანდელი კურსით. ზუსტ თანხას PayPal-ის გვერდზე ნახავთ, გადახდამდე.`,
      paypal_secure: 'გადახდა ხდება PayPal-ის დაცულ გვერდზე — თქვენს ბარათს ან PayPal-ის პაროლს ჩვენ ვერ ვხედავთ.',
      paypal_test_note: 'სატესტო რეჟიმი (PayPal Sandbox) — ნამდვილი თანხა არ ჩამოიჭრება',
      paypal_go: 'PayPal-ით გადახდა',
      paypal_failed_text: 'PayPal-მა გადახდა ვერ დაადასტურა. შეკვეთა შენახულია — სცადეთ თავიდან ან PayPal-ზე აირჩიეთ სხვა ბარათი.',
      pay_cancelled_title: 'გადახდა გაუქმდა',
      pay_cancelled_text: 'თანხა არ ჩამოგეჭრათ. შეკვეთა შენახულია — შეგიძლიათ გადაიხადოთ ახლა ან მოგვიანებით.',
      // promo codes
      promo_code: 'პრომო კოდი', promo_ph: 'მაგ. TIKTOK10', promo_apply: 'გამოყენება', promo_remove: 'მოხსნა',
      promo_applied: x => `კოდი ${x} გამოყენებულია`, discount: 'ფასდაკლება',
      coupon_invalid: 'ასეთი კოდი არ არსებობს', coupon_expired: 'კოდის ვადა ამოიწურა', coupon_inactive: 'კოდი აღარ მოქმედებს',
      coupon_not_started: 'კოდი ჯერ არ მოქმედებს', coupon_used_up: 'კოდის ლიმიტი ამოიწურა',
      coupon_min_subtotal: x => `კოდი მოქმედებს ${x} ₾-დან`,
      // legal
      footer_terms: 'წესები და პირობები', footer_privacy: 'კონფიდენციალურობა', legal_updated: 'განახლდა',
      // wishlist
      wish_title: 'რჩეულები', wish_empty: 'რჩეულების სია ცარიელია', wish_empty_text: 'დააჭირე ♡ ნებისმიერ ნივთზე, რომ შეინახო.',

      // footer
      footer_tagline: 'ქართული ტყავის ნაწარმი. ხელნაკეთი, ხარისხიანი, ჩვენი.',
      footer_shop: 'მაღაზია', footer_help: 'დახმარება', footer_contact: 'კონტაქტი',
      footer_delivery: 'მიწოდება', footer_returns: 'დაბრუნება', footer_faq: 'კითხვები', footer_size: 'ზომების გზამკვლევი',
      footer_pay_cod: 'ნაღდი ფულით მიტანისას',
      footer_rights: 'ყველა უფლება დაცულია.',
      // mobile app (/app)
      nav_app: 'აპლიკაცია', app_title: 'ტრიადა შენს ტელეფონში',
      app_banner_title: 'აპლიკაცია', app_banner_sub: 'შეკვეთა ერთ შეხებაზე', app_banner_get: 'გადმოწერა',
      app_sub: 'დააყენე აპლიკაცია — გაიხსნება მთავარი ეკრანიდან ერთი შეხებით, სრულ ეკრანზე, და შეკვეთის სტატუსიც ყოველთვის ხელთ გექნება.',
      app_install: 'აპლიკაციის დაყენება', app_installed: 'აპლიკაცია დაყენებულია — გახსენი მთავარი ეკრანიდან',
      app_desktop: 'გახსენი ეს გვერდი ტელეფონზე:', app_apk: 'Android-ის ფაილის (APK) ჩამოტვირთვა',
      app_ios: 'iPhone / iPad', app_android: 'Android',
      app_ios_steps: ['გახსენი ეს გვერდი Safari-ში', 'შეეხე „გაზიარების“ ღილაკს (კვადრატი ისრით)', 'აირჩიე „მთავარ ეკრანზე დამატება“ (Add to Home Screen)'],
      app_android_steps: ['გახსენი ეს გვერდი Chrome-ში', 'შეეხე მენიუს ⋮ ზედა მარჯვენა კუთხეში', 'აირჩიე „აპლიკაციის დაყენება“ (Install app)'],
      app_perk1: 'მთელი კოლექცია და კალათა ერთ შეხებაზე', app_perk2: 'შეკვეთის სტატუსი ნებისმიერ დროს', app_perk3: 'მსუბუქია და ყოველთვის განახლებული',
      load_error: 'გვერდი ვერ ჩაიტვირთა', load_error_text: 'შეამოწმეთ ინტერნეტთან კავშირი და სცადეთ თავიდან.', retry: 'თავიდან ცდა',
      // account: sign in with phone + SMS code
      sign_in: 'შესვლა', sign_in_title: 'შესვლა ტელეფონის ნომრით',
      sign_in_sub: 'პაროლი არ გჭირდებათ — გამოგიგზავნით ერთჯერად კოდს SMS-ით.',
      sign_in_order: 'შეკვეთის დასადასტურებლად შედით ტელეფონის ნომრით — გამოგიგზავნით ერთჯერად კოდს SMS-ით.',
      sign_in_privacy: 'ნომერს ვიყენებთ მხოლოდ შესვლისა და შეკვეთის შესახებ შეტყობინებებისთვის.',
      send_code: 'კოდის გაგზავნა', code_title: 'შეიყვანეთ კოდი', code_label: 'SMS კოდი', verify: 'დადასტურება',
      code_sent: n => `6-ნიშნა კოდი გამოგზავნილია ნომერზე ${n}.`, change_number: 'ნომრის შეცვლა',
      resend: 'კოდის თავიდან გაგზავნა', resend_in: s => `ახალი კოდი — ${s} წამში`, dev_code: c => `სატესტო რეჟიმი (SMS არ იგზავნება): კოდი ${c}`,
      auth_err_phone: 'შეიყვანეთ მობილურის ნომერი (მაგ. 555 12 34 56)', auth_err_wait: s => `ახალი კოდის მოთხოვნა შეგიძლიათ ${s} წამში`,
      auth_err_too_many_codes: 'ძალიან ბევრი კოდი მოითხოვეთ. სცადეთ მოგვიანებით.', auth_err_sms: 'SMS ვერ გაიგზავნა. სცადეთ ცოტა ხანში ან მოგვწერეთ.',
      auth_err_wrong_code: 'კოდი არასწორია', auth_err_expired: 'კოდს ვადა გაუვიდა — მოითხოვეთ ახალი',
      auth_err_too_many_attempts: 'ბევრი არასწორი მცდელობა — მოითხოვეთ ახალი კოდი', auth_err_disabled: 'ანგარიში შეჩერებულია. დაგვიკავშირდით.',
      auth_again: 'სესია დასრულდა — გთხოვთ, ხელახლა შეხვიდეთ და კიდევ ერთხელ დააჭიროთ შეკვეთას.',
      acc_title: 'ჩემი ანგარიში', acc_hello: n => (n ? `გამარჯობა, ${n}` : 'გამარჯობა'), acc_orders: 'ჩემი შეკვეთები', acc_no_orders: 'ჯერ შეკვეთა არ გაქვთ.',
      acc_details: 'ჩემი მონაცემები', acc_details_sub: 'შეკვეთისას ეს მონაცემები ავტომატურად შეივსება.', acc_save: 'შენახვა', acc_saved: 'შენახულია',
      acc_signout: 'გასვლა', acc_signout_all: 'ყველა მოწყობილობიდან გასვლა', acc_items: n => `${n} ნივთი`,
      acc_signed_out_text: 'შედით ტელეფონის ნომრით — ნახავთ ყველა შეკვეთას და ახალს უფრო სწრაფად გააფორმებთ.',
      co_verified: 'დადასტურებული ნომერი', co_signin_note: 'შეკვეთისას ნომერს SMS კოდით დავადასტურებთ.',
      track_signed_in: 'ყველა თქვენი შეკვეთა — „ჩემს ანგარიშში“',
      share: 'გაზიარება',
      lb_open: 'ფოტოს გადიდება', lb_prev: 'წინა ფოტო', lb_next: 'შემდეგი ფოტო',
      trust_free_ship: n => `უფასო მიწოდება ${n} ₾-დან`, trust_all_georgia: 'მიწოდება მთელ საქართველოში', trust_cod: 'გადახდა მიტანისას', trust_label: 'რატომ ტრიადა',
      co_secure_footer: 'დაცული შეკვეთა — თქვენი მონაცემები მხოლოდ მიწოდებისთვის გამოიყენება', co_items: n => `${n} ნივთი`,
      gift_title: 'ეს საჩუქარია', gift_sub: 'ყუთში ფასს არ ჩავდებთ; შეგიძლიათ ბარათიც დაურთოთ', gift_message: 'ბარათის ტექსტი (არასავალდებულო)', gift_ph: 'მაგ. გილოცავ დაბადების დღეს! — ნინო',
      order_cancel: 'შეკვეთის გაუქმება', order_cancel_confirm: 'ნამდვილად გსურთ შეკვეთის გაუქმება?', order_again: 'ხელახლა შეკვეთა',
      order_not_cancellable: 'შეკვეთა უკვე დადასტურებულია — გასაუქმებლად დაგვიკავშირდით.',
      rev_title: 'შეფასებები', rev_none: 'ჯერ შეფასება არ არის — იყავით პირველი!', rev_count: n => `${n} შეფასება`, rev_stars: n => `${n} ვარსკვლავი`,
      rev_your_rating: 'თქვენი შეფასება', rev_write: 'შეაფასეთ ნივთი', rev_edit: 'თქვენი შეფასება', rev_text: 'კომენტარი (არასავალდებულო)',
      rev_text_ph: 'როგორ მოგეწონათ ხარისხი, ფერი, ზომა?', rev_need_rating: 'აირჩიეთ ვარსკვლავები', rev_publish: 'გამოქვეყნება', rev_update: 'განახლება',
      rev_delete: 'წაშლა', rev_thanks: 'მადლობა შეფასებისთვის!', rev_buyer: 'მყიდველი', rev_verified: 'დადასტურებული შენაძენი',
      rev_bought: c => `ფერი: ${c}`, rev_reply: 'ტრიადას პასუხი', rev_more: 'მეტი შეფასება',
      rev_signin_text: 'იყიდეთ ეს ნივთი? შედით და შეაფასეთ.', rev_only_buyers: 'შეფასების დატოვება შეუძლიათ მყიდველებს, როცა შეკვეთა გამოიგზავნება.',
      acc_to_review: 'შეაფასეთ შენაძენი', acc_to_review_sub: 'თქვენი აზრი სხვა მყიდველებს დაეხმარება.', acc_review_btn: 'შეფასება',
      map_title: 'მონიშნე რუკაზე', map_sub: 'არასავალდებულოა, მაგრამ კურიერი ზუსტად მოგაგნებთ.',
      map_hint: 'გადაადგილე რუკა, რომ ნიშანი შენს კართან აღმოჩნდეს', map_pinned: 'მდებარეობა მონიშნულია', map_locate: 'ჩემი მდებარეობა',
      map_locating: 'ვეძებთ…', map_denied: 'მდებარეობაზე წვდომა არ არის — გადაადგილე რუკა ხელით.', map_outside: 'მიწოდება მხოლოდ საქართველოში.',
      map_clear: 'მონიშვნის მოხსნა', map_invalid: 'მონიშნეთ წერტილი საქართველოში', map_view: 'რუკაზე ნახვა', map_label: 'რუკა მისამართის მოსანიშნად',
      product_code: 'კოდი', product_code_copy: 'კოდი დაკოპირდა',
      order_courier_title: 'შეკვეთა გადაეცა კურიერს', order_courier_hotline: 'კურიერის ცხელი ხაზი', order_tracking: 'გზავნილის კოდი',
      order_track_parcel: 'გზავნილის თვალყურის დევნება', order_live: 'სტატუსი ავტომატურად ახლდება · ყოველ ეტაპზე SMS-ს მიიღებთ',
      rev_video_add: 'ვიდეოს დამატება', rev_video_hint: n => `MP4, MOV ან WebM, მაქს. ${n} MB · საიტზე გამოჩნდება შემოწმების შემდეგ`,
      rev_video_remove: 'ვიდეოს წაშლა', rev_video_pending: 'ვიდეო ელოდება დამტკიცებას', rev_video_label: 'მყიდველის ვიდეო',
      rev_video_too_large: n => `ვიდეო ძალიან დიდია (მაქს. ${n} MB)`, rev_video_invalid: 'ეს ფაილი ვიდეო არ არის (MP4, MOV, WebM)',
      rev_uploading: 'იტვირთება…',
      my_orders_device: 'შენახულია ამ მოწყობილობაზე', my_orders_forget: 'სიის წაშლა',
      my_orders_forget_confirm: 'წავშალოთ შეკვეთების სია ამ მოწყობილობიდან? თავად შეკვეთები არ გაუქმდება.',
      my_orders_saved: 'შეკვეთა შეინახა „ჩემ შეკვეთებში“ — სტატუსს ნებისმიერ დროს ნახავთ.',
      cm: 'სმ',
      ai_open: 'ჰკითხეთ AI ასისტენტს', ai_title: 'ტრიადას ასისტენტი', ai_sub: 'AI · პასუხობს წამებში',
      ai_hint: 'გაქვთ კითხვა? ჰკითხეთ AI-ს',
      ai_hello: 'გამარჯობა! მე ტრიადას AI ასისტენტი ვარ. დაგეხმარებით ნივთის, ზომის ან საჩუქრის შერჩევაში, გეტყვით მიწოდებისა და გადახდის შესახებ ან შეკვეთის სტატუსს შეგიმოწმებთ.',
      ai_chips: ['როგორ შევარჩიო ქამრის ზომა?', 'რა ვაჩუქო მამაკაცს?', 'რა ღირს მიწოდება?', 'სად არის ჩემი შეკვეთა?'],
      ai_chip_product: 'მომიყევით ამ ნივთზე',
      ai_placeholder: 'დაწერეთ შეკითხვა…', ai_send: 'გაგზავნა', ai_stop: 'შეჩერება', ai_new: 'ახალი საუბარი',
      ai_thinking: 'ვფიქრობ…', ai_view: 'ნახვა', ai_retry: 'ხელახლა ცდა',
      ai_note: 'AI შეიძლება შეცდეს — ფასები და შეკვეთის დეტალები გადაამოწმეთ საიტზე.',
      ai_err_busy: 'ახლა ბევრი შეკითხვაა — სცადეთ ცოტა ხანში.',
      ai_err_limit: 'ძალიან ბევრი შეტყობინება — სცადეთ ცოტა ხანში.',
      ai_err_unavailable: 'ასისტენტი დროებით მიუწვდომელია. მოგვწერეთ და გიპასუხებთ.',
      ai_err_refused: 'ამაზე ვერ გიპასუხებთ. სხვა რამით შემიძლია დაგეხმაროთ?',
      ai_err_network: 'კავშირი ვერ დამყარდა. შეამოწმეთ ინტერნეტი და სცადეთ ხელახლა.'
    },

    en: {
      nav_home: 'Home', nav_shop: 'Shop', nav_personalize: 'Personalise', nav_corporate: 'For companies', nav_about: 'About',
      announce: ['Belts 25 ₾ — promo continues', 'Sizes 110–150 cm', 'Name embroidery on any item', 'Next-day delivery in Tbilisi', 'Made only in Georgia 🇬🇪'],
      search: 'Search', search_ph: 'Search belts, wallets, nardi…', search_none: 'Nothing found', search_all: 'See all results',
      cart: 'Cart', wishlist: 'Wishlist', menu: 'Menu', close: 'Close', lang_switch: 'ქართული',

      hero_eyebrow: 'Handmade leather · Georgia',
      hero_title: 'Only Georgian.<br><em>Nothing but Georgian.</em>',
      hero_sub: 'Handmade belts, wallets and nardi in genuine leather — straight from our workshop, personalised with your name.',
      hero_cta: 'Shop the collection', hero_cta2: 'Make it yours',
      hero_card_label: 'Every belt', hero_tt_label: 'likes on TikTok',
      social_follow: 'Follow us',
      nav_design: 'Your design',
      design_eyebrow: 'Made to order', design_title: 'Your design, made by hand',
      design_sub: 'Upload a logo, sketch or photo and tell us what you’d like. We’ll price it individually — nothing is ordered until you confirm.',
      design_steps: ['Send your design', 'Get a price within 1–2 working days', 'Confirm and order', 'We make it and deliver'],
      design_step_item: '1. What should we make?', design_other: 'Something else', design_other_hint: 'describe it below',
      design_step_design: '2. Your design', design_upload: 'Upload a picture',
      design_upload_hint: (n, mb) => `A logo, sketch or photo — up to ${n} pictures, ${mb} MB each (JPG, PNG, HEIC)`,
      design_remove: 'Remove', design_desc: 'What would you like?', design_desc_ph: 'e.g. our company logo on the belt tip in gold thread; size 115 cm',
      design_color: 'Colour', design_color_any: 'Any', design_qty: 'Quantity',
      design_step_contact: '3. Contact', design_rights: 'I confirm I have the right to use these pictures',
      design_send: 'Send my design', design_sending: p => `Sending… ${p}%`, design_note: 'Nothing to pay now — we’ll send you the price first.',
      design_err_too_many: 'Up to 3 pictures', design_err_too_large: mb => `Picture too large (max ${mb} MB)`, design_err_type: 'This file isn’t a picture',
      design_sent_title: 'We’ve got your design!',
      design_sent_text: n => `Request number: ${n}. We’ll send you the price within 1–2 working days by SMS or WhatsApp. The request is saved on this device — check its status any time.`,
      design_open: 'View my request', design_another: 'Send another design', design_mine: 'Your designs',
      design_req: n => `Design ${n}`,
      design_status_new: 'Being priced', design_status_quoted: 'Price ready', design_status_accepted: 'Ordered',
      design_status_declined: 'Cancelled', design_status_rejected: 'Can’t be made',
      design_new_text: 'We’ve received your design. We’ll send you the price within 1–2 working days by SMS or WhatsApp, and it will appear here too.',
      design_rejected_text: 'Sorry, we can’t make this design. We’ll get in touch to explain why or suggest an alternative.',
      design_declined_text: 'You declined this offer. You can send a new design any time.',
      design_ordered_text: n => `Order ${n} is placed — follow it on the order page.`, design_view_order: 'View order',
      design_your_pictures: 'Your pictures', design_price_each: 'Price per item', design_make_days: d => `Made in ${d} days`,
      design_from_workshop: 'From the workshop', design_confirm_title: 'Confirm and order', design_confirm: 'Confirm and order',
      design_decline: 'No, thanks', design_decline_confirm: 'Decline this offer?',
      design_not_found: 'Request not found — open the link you received by SMS or WhatsApp.',
      design_cta_title: 'Have your own design or logo?', design_cta_text: 'Upload it and we’ll make it — priced individually.',
      design_cta: 'Send a design', design_pdp_link: 'Want it with your own design? Upload a logo or sketch',
      stat_followers: 'TikTok followers', stat_likes: 'likes', stat_videos: 'workshop videos', stat_georgian: 'made in Georgia',

      ticker: ['Genuine leather', 'Handmade', 'Your name embroidered', 'Corporate orders', 'Delivery across Georgia', 'Only Georgian'],

      cats_title: 'Shop by category', cats_sub: 'Everything we make in our workshop',
      best_title: 'Most loved', best_sub: 'The pieces you liked most on TikTok', view_all: 'View all',

      promo_eyebrow: 'The promo continues',
      promo_title: 'Every belt', promo_text: 'Classic and croc-embossed belts in sizes 110 to 150 cm. And the colour range keeps growing.',
      promo_cta: 'Shop belts',

      pers_eyebrow: 'Personalisation',
      pers_title: 'Your name, on your piece',
      pers_text: 'Type your text and see it instantly. Initials, a name, a date or your company logo — on any item.',
      pers_points: ['Embroidery or laser engraving', 'Ready in 1–2 days', 'The perfect gift'],
      pers_try: 'Try it here', pers_cta: 'Open the studio', pers_fee: x => `+${x} ₾ on any item`,

      pillars_title: 'Triad — three principles',
      pillars: [
        { t: 'Georgian leather goods', d: 'Every piece is cut, stitched and finished in our own workshop in Georgia.' },
        { t: 'Embroidery service', d: 'Make any item unique — with your name, initials or logo.' },
        { t: 'Retail & corporate', d: 'We sell piece by piece and partner with companies. Wholesale is coming soon.' }
      ],

      tt_title: 'Our workshop on TikTok', tt_sub: 'We share how every piece is made — watch a belt come to life.', tt_follow: 'Follow us',

      story_eyebrow: 'From the workshop', story_title: 'Growing our production so every piece reaches you flawless',
      story_text: 'New machines, premium leather and more colours — and our products have already travelled beyond Georgia. We work so that Georgia buys Georgian.',
      story_cta: 'Our story',
      collection: 'Collection', bestsellers: 'Bestsellers', philosophy: 'Philosophy', help: 'Help', from_price: n => `from ${n} ₾`,
      motto: '“Buy only Georgian — nothing but Georgian!”',

      faq_title: 'Frequently asked questions',

      badge_promo: 'Promo', badge_new: 'New', badge_bestseller: 'Bestseller', badge_gift: 'Gift idea',
      color: 'Colour', size: 'Size (length)', size_guide: 'Size calculator', qty: 'Quantity',
      choose_size: 'Choose a size', choose_size_err: 'Please choose a size',
      add_to_cart: 'Add to cart', buy_now: 'Buy now', added: 'Added to cart',
      personalize_add: 'Add a name / initials', personalize_included: 'Engraving included',
      personalize_text: 'Text', personalize_ph: 'e.g. GIORGI or N.B.', font: 'Font',
      font_classic: 'Classic', font_modern: 'Modern', font_block: 'Block',
      chars_left: n => `${n} characters left`,
      preview_note: 'Preview is illustrative — every piece is made by hand.',
      trust_genuine: 'Genuine leather', trust_handmade: 'Handmade in Georgia', trust_delivery: 'Next day in Tbilisi', trust_returns: '14-day returns',
      tab_desc: 'Description', tab_details: 'Details', tab_care: 'Care', tab_shipping: 'Delivery & returns',
      shipping_text: s => `Tbilisi: next day (${s.tbilisi_express} ₾) or within a week (${s.tbilisi} ₾). Regions, within a week: city ${s.regions} ₾, village ${s.village} ₾, township ${s.township} ₾. Unused, non-personalised items can be returned within 14 days.`,
      shipping_free: x => `Free delivery from ${x} ₾.`,
      related: 'You may also like',
      view_main: 'Product', view_detail: 'Detail', view_photo: 'Workshop', view_preview: 'Personalisation preview',
      from_workshop: 'Frame from our TikTok',
      not_found: 'Page not found', not_found_text: 'The link may have changed. Try the shop.',

      sg_title: 'Find your belt size',
      sg_text: 'Enter your trouser waist (cm) and we’ll suggest a size. Or measure your current belt from the buckle to the hole you use most.',
      sg_waist: 'Waist (cm)', sg_result: n => `We recommend: <strong>${n} cm</strong>`, sg_table_belt: 'Belt', sg_table_waist: 'Waist', sg_apply: 'Choose this size',

      shop_title: 'Shop', shop_sub: 'Georgian leather goods — handmade, built well, made for you.',
      cat_all: 'All', sort: 'Sort', sort_popular: 'Most popular', sort_new: 'Newest', sort_price_asc: 'Price: low to high', sort_price_desc: 'Price: high to low',
      results: n => `${n} item${n === 1 ? '' : 's'}`, clear: 'Clear', filter_color: 'Colour', no_results: 'No items match these filters.',
      search_for: q => `Search: “${q}”`,
      quick_add: 'Add', choose_options: 'Choose size',

      cart_empty: 'Your cart is empty', cart_empty_text: 'Add something beautiful — like a 25 ₾ belt.',
      continue: 'Continue shopping', subtotal: 'Subtotal', checkout: 'Checkout', remove: 'Remove',
      free_left: x => `Add <strong>${x} ₾</strong> more for free delivery`, free_ok: 'You’ve got free delivery 🎉',
      personalization: 'Personalisation', size_short: 'Size', color_short: 'Colour', text_short: 'Text',
      shipping_calc: 'Delivery is calculated at checkout',

      co_title: 'Checkout', co_contact: 'Contact details', co_first: 'First name', co_last: 'Last name', co_phone: 'Phone', co_email: 'Email (optional)',
      co_delivery: 'Delivery', ship_tbilisi_express: 'Tbilisi — express', ship_tbilisi_express_d: 'Next day', ship_tbilisi: 'Tbilisi — standard', ship_tbilisi_d: 'Within a week',
      ship_regions: 'Regions — city', ship_regions_d: 'Within a week', ship_village: 'Regions — village', ship_village_d: 'Within a week',
      ship_township: 'Regions — township', ship_township_d: 'Within a week', ship_pickup: 'Pick up from the workshop', ship_pickup_d: 'As soon as it’s ready',
      ship_group_tbilisi: 'Tbilisi', ship_group_regions: 'Regions, villages & townships', ship_group_pickup: 'Pick-up', co_settlement: 'Village / township',
      co_city: 'City', co_address: 'Address', co_note: 'Note (optional)',
      co_payment: 'Payment', pay_cod: 'Cash', pay_cod_d: 'Hand to hand — to the courier, or at the workshop on pick-up', pay_transfer: 'Bank transfer', pay_transfer_d: 'We’ll send you the details', pay_card: 'Card online', pay_card_d: 'Coming soon',
      co_summary: 'Order summary', shipping: 'Delivery', total: 'Total', free: 'Free', co_place: 'Place order',
      co_terms_title: 'Terms and Conditions', co_terms_a: 'I have read and accept the ', co_terms_link: 'Terms and Conditions', co_terms_b: '',
      co_terms_points: ['The price, embroidery and delivery cost are shown before you confirm.', 'Unused, non-personalised items can be returned or exchanged within 14 days of delivery.', 'Personalised (embroidered or engraved) items can’t be returned unless faulty.'],
      co_terms_required: 'Please accept the Terms and Conditions to place your order', co_terms_read: 'Read in full', co_terms_accept_btn: 'I accept',
      err_required: 'Please fill in this field', err_phone: 'Enter a valid number (e.g. 555 12 34 56)', err_fix: 'Please fix the highlighted fields',
      err_email: 'Enter a valid email', err_too_long: 'This is too long',
      err_network: 'Could not reach the server. Please try again.', err_items: 'Some items are no longer available — please review your cart.',
      err_rate: 'Too many attempts. Please try again shortly.', err_server: 'Something went wrong. Please try again.',
      co_sending: 'Sending…', co_back: 'Back to shop', co_empty: 'Add something to your cart to check out.',
      track_title: 'Order status', track_sub: 'Enter your order number and the phone number you used.',
      track_number: 'Order number', track_btn: 'Check', track_not_found: 'Order not found. Check the number and phone.',
      footer_track: 'Track an order', order_items: 'Items', order_placed: 'Placed', order_cancelled: 'This order was cancelled',

      thanks: 'Thank you! Your order is in', order_no: 'Order number',
      order_next: 'Our team will contact you shortly to confirm. For a faster confirmation, send us your order on WhatsApp.',
      send_wa: 'Send via WhatsApp', back_home: 'Back to home', order_missing: 'Order not found.',
      wa_new_order: 'New order', wa_name: 'Name', wa_phone: 'Phone', wa_address: 'Address', wa_payment: 'Payment', wa_note: 'Note',

      studio_eyebrow: 'Personalisation studio', studio_title: 'Design your own piece',
      studio_sub: 'Pick an item, a colour and your text — see the result instantly.', studio_item: 'Item', studio_add: 'Add to cart',

      corp_eyebrow: 'Corporate partnerships', corp_title: 'Corporate gifts with your logo',
      corp_sub: 'Belts, wallets, card holders and nardi with your company logo, embroidered or engraved. For partners, teams and events.',
      corp_cta: 'Send a request',
      corp_steps_title: 'How it works',
      corp_steps: [
        { t: 'Send us your logo', d: 'Tell us the items, quantity and deadline.' },
        { t: 'We make a sample', d: 'You see a sample with your logo before you commit.' },
        { t: 'We produce & deliver', d: 'In our own workshop, on the agreed date.' }
      ],
      corp_tiers_title: 'Volume discounts', tier_qty: 'Quantity', tier_disc: 'Discount', tier_pcs: 'pcs',
      corp_products_title: 'Popular corporate gifts',
      corp_wholesale: 'Wholesale is coming soon! Leave your details and be the first to know.',
      corp_form_title: 'Request form', corp_company: 'Company', corp_person: 'Contact person', corp_interest: 'What are you interested in?', corp_qty: 'Estimated quantity', corp_msg: 'Message',
      corp_types: ['Corporate gifts', 'Wholesale', 'Logo embroidery', 'Other'],
      corp_send: 'Send request', corp_sent: 'Thank you! Your request is ready to send.',

      about_eyebrow: 'About us', about_title: 'Triad — a Georgian leather workshop',
      about_lead: 'We make leather goods in Georgia — from choosing the hide to the last stitch. Our motto is simple: buy only Georgian, nothing but Georgian!',
      about_blocks: [
        { img: 'tt-croc-hide.jpg', t: 'Leather', d: 'We select premium genuine leather — including buffalo hide and crocodile-texture embossed leather.' },
        { img: 'tt-machines.jpg', t: 'Production', d: 'We keep adding new machines to the workshop so every piece comes out perfect and flawless.' },
        { img: 'tt-wallets.jpg', t: 'Shop', d: 'Visit our shop for belts, wallets, bags and nardi — and order embroidery on the spot.' }
      ],
      timeline_title: 'Our journey',
      timeline: [
        { y: '2020', t: 'Our first workshop videos on TikTok' },
        { y: '10.4K', t: 'people follow our work' },
        { y: 'Today', t: 'New machines, more colours, and products beyond Georgia' },
        { y: 'Soon', t: 'Wholesale — and maybe a new branch' }
      ],


      // pages & navigation
      nav_help: 'Help', nav_track: 'Order status', more_info: 'More info', learn_more: 'Learn more',
      back_to_shop: 'Back to shop', faq_more: 'All questions & answers',
      // shop page
      filters: 'Filters', price: 'Price', price_any: 'Any', only_personal: 'Can be personalised',
      price_range: (a, b) => (b ? `${a}–${b} ₾` : `${a} ₾+`), search_in_shop: 'Search the shop…', clear_filters: 'Clear filters',
      // product page
      copy_link: 'Copy link', link_copied: 'Link copied', complete_set: 'Complete the set', recently: 'Recently viewed',
      // studio
      studio_pick: 'Choose an item', studio_hint: 'Changes show instantly — your text is saved with the order when you add it to the cart.',
      // help centre
      help_title: 'Help', help_sub: 'Everything about delivery, payment, returns and sizing.',
      help_delivery: 'Delivery', help_payment: 'Payment', help_returns: 'Returns & exchanges', help_size: 'Belt sizing',
      help_care: 'Leather care', help_faq: 'FAQ', help_contact: 'Contact',
      help_delivery_th: ['Method', 'Time', 'Price'],
      help_free_note: x => `Courier delivery is free on orders over ${x} ₾ (after discounts).`,
      help_personal_note: 'Personalised items (embroidered or engraved) need 1–2 extra working days.',
      help_payment_text: ['Cash, hand to hand — to the courier on delivery, or at the workshop on pick-up.', 'Bank transfer — we send the details once your order is confirmed.'],
      help_paypal: c => `PayPal — with your PayPal balance or a card, on PayPal’s secure page. PayPal has no Georgian lari, so you’re charged in ${c === 'EUR' ? 'euros' : 'US dollars'} at today’s National Bank of Georgia rate.`,
      help_returns_text: ['Unused, non-personalised items can be returned or exchanged within 14 days of delivery.', 'Personalised items (embroidered or engraved) are made just for you and can’t be returned unless they are faulty.', 'If an item is faulty we replace it or refund you free of charge.', 'To start a return, message us with your order number.'],
      help_care_text: ['Keep dry and away from direct sunlight.', 'Wipe with a soft dry cloth when needed.', 'Condition with leather cream every 2–3 months.', 'Genuine leather develops a beautiful patina over time — that’s its character.'],
      help_contact_text: 'Have a question? Message us on WhatsApp, TikTok, Facebook or Instagram — we reply during opening hours.',
      track_cta: 'Check your order status',
      // card payments
      pay_card_desc: 'Visa · Mastercard · Apple Pay · Google Pay — on the bank’s secure page',
      help_card_on: names => `Card online — Visa, Mastercard, Apple Pay or Google Pay on ${names}’s secure payment page.`,
      choose_bank: 'Which bank’s payment page would you like to use?', any_card_note: 'Cards from any bank are accepted.',
      co_pay: 'Pay', co_redirecting: 'Taking you to the bank…',
      err_payment: 'We couldn’t reach the bank. Your order is saved — please try paying again shortly.',
      pay_status: 'Payment', pay_status_unpaid: 'Unpaid', pay_status_pending: 'Awaiting payment', pay_status_paid: 'Paid',
      pay_status_failed: 'Payment failed', pay_status_refunded: 'Refunded', pay_status_partially_refunded: 'Partially refunded',
      pay_checking: 'Checking your payment with the bank…', pay_ok_title: 'Payment received', pay_failed_title: 'Payment didn’t go through',
      pay_failed_text: 'The bank didn’t confirm the payment. Your order is saved — you can try again.',
      pay_pending_text: 'The bank is still processing the payment. This page updates automatically.',
      pay_now: 'Pay by card', pay_retry: 'Try again', secure_payment: 'You enter your card on the bank’s secure page — we never see it.',
      test_bank_note: 'Test mode — no real money is charged',
      paypal_d: 'With your PayPal balance or a card, on PayPal’s secure page',
      paypal_quote: x => `You’ll pay about ${x} on PayPal`,
      paypal_rate_note: c => `PayPal doesn’t support the Georgian lari, so you’re charged in ${c === 'EUR' ? 'euros' : 'US dollars'} at today’s National Bank of Georgia rate. PayPal shows the exact amount before you pay.`,
      paypal_secure: 'You pay on PayPal’s secure page — we never see your card or PayPal password.',
      paypal_test_note: 'Test mode (PayPal sandbox) — no real money is charged',
      paypal_go: 'Pay with PayPal',
      paypal_failed_text: 'PayPal didn’t confirm the payment. Your order is saved — try again, or choose another card on PayPal.',
      pay_cancelled_title: 'Payment cancelled',
      pay_cancelled_text: 'Nothing was charged. Your order is saved — you can pay now or later.',
      // promo codes
      promo_code: 'Promo code', promo_ph: 'e.g. TIKTOK10', promo_apply: 'Apply', promo_remove: 'Remove',
      promo_applied: x => `Code ${x} applied`, discount: 'Discount',
      coupon_invalid: 'This code doesn’t exist', coupon_expired: 'This code has expired', coupon_inactive: 'This code is no longer active',
      coupon_not_started: 'This code isn’t active yet', coupon_used_up: 'This code has reached its limit',
      coupon_min_subtotal: x => `This code applies from ${x} ₾`,
      // legal
      footer_terms: 'Terms & conditions', footer_privacy: 'Privacy', legal_updated: 'Updated',
      wish_title: 'Wishlist', wish_empty: 'Your wishlist is empty', wish_empty_text: 'Tap ♡ on any item to save it here.',

      footer_tagline: 'Georgian leather goods. Handmade, well made, ours.',
      footer_shop: 'Shop', footer_help: 'Help', footer_contact: 'Contact',
      footer_delivery: 'Delivery', footer_returns: 'Returns', footer_faq: 'FAQ', footer_size: 'Size guide',
      footer_pay_cod: 'Cash on delivery',
      footer_rights: 'All rights reserved.',
      // mobile app (/app)
      nav_app: 'Mobile app', app_title: 'Triada on your phone',
      app_banner_title: 'The Triada app', app_banner_sub: 'Shop and track orders in one tap', app_banner_get: 'Get',
      app_sub: 'Install the app — it opens from your home screen in one tap, full screen, with your order status always at hand.',
      app_install: 'Install the app', app_installed: 'The app is installed — open it from your home screen',
      app_desktop: 'Open this page on your phone:', app_apk: 'Download for Android (APK)',
      app_ios: 'iPhone / iPad', app_android: 'Android',
      app_ios_steps: ['Open this page in Safari', 'Tap the Share button (square with an arrow)', 'Choose “Add to Home Screen”'],
      app_android_steps: ['Open this page in Chrome', 'Tap the ⋮ menu (top right)', 'Choose “Install app”'],
      app_perk1: 'The whole collection and your cart, one tap away', app_perk2: 'Order status any time', app_perk3: 'Light, and always up to date',
      load_error: 'This page didn’t load', load_error_text: 'Check your internet connection and try again.', retry: 'Try again',
      // account: sign in with phone + SMS code
      sign_in: 'Sign in', sign_in_title: 'Sign in with your phone',
      sign_in_sub: 'No password needed — we’ll text you a one-time code.',
      sign_in_order: 'To confirm your order, sign in with your phone — we’ll text you a one-time code.',
      sign_in_privacy: 'We only use your number to sign you in and to update you about your orders.',
      send_code: 'Send code', code_title: 'Enter the code', code_label: 'SMS code', verify: 'Confirm',
      code_sent: n => `We sent a 6-digit code to ${n}.`, change_number: 'Change number',
      resend: 'Send a new code', resend_in: s => `New code in ${s}s`, dev_code: c => `Test mode (no SMS is sent): code ${c}`,
      auth_err_phone: 'Enter a mobile number (e.g. 555 12 34 56)', auth_err_wait: s => `You can request a new code in ${s}s`,
      auth_err_too_many_codes: 'Too many codes requested. Please try again later.', auth_err_sms: 'We couldn’t send the SMS. Try again shortly or message us.',
      auth_err_wrong_code: 'That code isn’t right', auth_err_expired: 'This code has expired — request a new one',
      auth_err_too_many_attempts: 'Too many wrong tries — request a new code', auth_err_disabled: 'This account is suspended. Please contact us.',
      auth_again: 'Your session ended — please sign in again and press “Place order” once more.',
      acc_title: 'My account', acc_hello: n => (n ? `Hello, ${n}` : 'Hello'), acc_orders: 'My orders', acc_no_orders: 'No orders yet.',
      acc_details: 'My details', acc_details_sub: 'We fill these in for you at checkout.', acc_save: 'Save', acc_saved: 'Saved',
      acc_signout: 'Sign out', acc_signout_all: 'Sign out on all devices', acc_items: n => `${n} item${n === 1 ? '' : 's'}`,
      acc_signed_out_text: 'Sign in with your phone to see all your orders and check out faster.',
      co_verified: 'Verified number', co_signin_note: 'We’ll confirm your number with an SMS code when you order.',
      track_signed_in: 'All your orders are in “My account”',
      share: 'Share',
      lb_open: 'Enlarge photo', lb_prev: 'Previous photo', lb_next: 'Next photo',
      trust_free_ship: n => `Free delivery from ${n} ₾`, trust_all_georgia: 'Delivery across Georgia', trust_cod: 'Pay on delivery', trust_label: 'Why Triada',
      co_secure_footer: 'Secure checkout — your details are used only for delivery', co_items: n => `${n} item${n === 1 ? '' : 's'}`,
      gift_title: 'This is a gift', gift_sub: 'We won’t put the price in the box; you can add a card', gift_message: 'Card message (optional)', gift_ph: 'e.g. Happy birthday! — Nino',
      order_cancel: 'Cancel order', order_cancel_confirm: 'Do you really want to cancel this order?', order_again: 'Order again',
      order_not_cancellable: 'This order is already confirmed — please contact us to cancel it.',
      rev_title: 'Reviews', rev_none: 'No reviews yet — be the first!', rev_count: n => `${n} review${n === 1 ? '' : 's'}`, rev_stars: n => `${n} star${n === 1 ? '' : 's'}`,
      rev_your_rating: 'Your rating', rev_write: 'Review this item', rev_edit: 'Your review', rev_text: 'Comment (optional)',
      rev_text_ph: 'How do you like the quality, colour, size?', rev_need_rating: 'Choose the stars', rev_publish: 'Publish', rev_update: 'Update',
      rev_delete: 'Delete', rev_thanks: 'Thanks for your review!', rev_buyer: 'Customer', rev_verified: 'Verified purchase',
      rev_bought: c => `Colour: ${c}`, rev_reply: 'Reply from Triada', rev_more: 'More reviews',
      rev_signin_text: 'Bought this? Sign in to review it.', rev_only_buyers: 'Reviews can be left by customers once their order has been shipped.',
      acc_to_review: 'Rate your purchases', acc_to_review_sub: 'Your opinion helps other customers.', acc_review_btn: 'Review',
      map_title: 'Pin it on the map', map_sub: 'Optional — it helps the courier find your door.',
      map_hint: 'Move the map so the pin sits on your door', map_pinned: 'Location pinned', map_locate: 'Use my location',
      map_locating: 'Locating…', map_denied: 'Location access is off — move the map by hand.', map_outside: 'We deliver within Georgia only.',
      map_clear: 'Remove pin', map_invalid: 'Choose a point in Georgia', map_view: 'View on map', map_label: 'Map for pinning your address',
      product_code: 'Code', product_code_copy: 'Code copied',
      order_courier_title: 'Handed to the courier', order_courier_hotline: 'Courier hotline', order_tracking: 'Tracking code',
      order_track_parcel: 'Track the parcel', order_live: 'Status updates automatically · you get an SMS at every step',
      rev_video_add: 'Add a video', rev_video_hint: n => `MP4, MOV or WebM, up to ${n} MB · shown once we’ve checked it`,
      rev_video_remove: 'Remove video', rev_video_pending: 'Your video is waiting for approval', rev_video_label: 'Customer video',
      rev_video_too_large: n => `The video is too large (max ${n} MB)`, rev_video_invalid: 'That file isn’t a video (MP4, MOV, WebM)',
      rev_uploading: 'Uploading…',
      my_orders_device: 'Saved on this device', my_orders_forget: 'Remove list',
      my_orders_forget_confirm: 'Remove the order list from this device? The orders themselves stay as they are.',
      my_orders_saved: 'Saved under “My orders” — check its status any time.',
      cm: 'cm',
      ai_open: 'Ask the AI assistant', ai_title: 'Triada assistant', ai_sub: 'AI · answers in seconds',
      ai_hint: 'Questions? Ask our AI',
      ai_hello: 'Hi! I’m Triada’s AI assistant. I can help you choose an item, a size or a gift, explain delivery and payment, or check on your order.',
      ai_chips: ['How do I pick my belt size?', 'Gift ideas for him?', 'How much is delivery?', 'Where is my order?'],
      ai_chip_product: 'Tell me about this item',
      ai_placeholder: 'Ask a question…', ai_send: 'Send', ai_stop: 'Stop', ai_new: 'New chat',
      ai_thinking: 'Thinking…', ai_view: 'View', ai_retry: 'Try again',
      ai_note: 'AI can make mistakes — check prices and order details on the site.',
      ai_err_busy: 'Lots of questions right now — please try again shortly.',
      ai_err_limit: 'Too many messages — please try again in a little while.',
      ai_err_unavailable: 'The assistant is unavailable right now. Message us and we’ll answer.',
      ai_err_refused: 'I can’t help with that one. Anything else I can do for you?',
      ai_err_network: 'Couldn’t connect. Check your internet and try again.'
    }
  };

  // Order lifecycle — the server only accepts these keys
  const ORDER_STATUSES = {
    // the three steps of an order (+ cancelled)
    new:       { ka: 'შეკვეთა მიღებულია',      en: 'Order received',  ru: 'Заказ получен',     color: '#2c48dc' },
    confirmed: { ka: 'შეკვეთა დადასტურებულია', en: 'Order confirmed', ru: 'Заказ подтверждён', color: '#8c4b22' },
    shipped:   { ka: 'შეკვეთა გამოგზავნილია',  en: 'Order shipped',   ru: 'Заказ отправлен',   color: '#2f7a3c' },
    cancelled: { ka: 'გაუქმებული',             en: 'Cancelled',       ru: 'Отменён',           color: '#b42318' }
  };
  const PAYMENT_METHODS = ['cod', 'transfer'];          // 'card' is added once a bank gateway is connected
  // delivery options, grouped as the customer sees them at checkout
  const SHIPPING_GROUPS = [['tbilisi', ['tbilisi_express', 'tbilisi']], ['regions', ['regions', 'village', 'township']], ['pickup', ['pickup']]];
  const SHIPPING_METHODS = SHIPPING_GROUPS.flatMap(([, methods]) => methods);
  const ENGRAVING_FONTS = ['classic', 'modern', 'block'];

  const CORP_TIERS = [
    { qty: '10–49', disc: '10%' },  // TODO confirm discounts
    { qty: '50–99', disc: '15%' },
    { qty: '100+', disc: '20%' }
  ];

  return { CONFIG, COLORS, CATEGORIES, PRODUCTS, TIKTOK, FAQ, I18N, CORP_TIERS, ORDER_STATUSES, PAYMENT_METHODS, SHIPPING_METHODS, SHIPPING_GROUPS, ENGRAVING_FONTS };
})();

export const {
  CONFIG, COLORS, CATEGORIES, PRODUCTS, TIKTOK, FAQ, I18N, CORP_TIERS,
  ORDER_STATUSES, PAYMENT_METHODS, SHIPPING_METHODS, SHIPPING_GROUPS, ENGRAVING_FONTS
} = TRIADA;
