import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const ka = {
  tab_home: 'მთავარი', tab_shop: 'მაღაზია', tab_cart: 'კალათა', tab_account: 'ანგარიში',
  hero_eyebrow: 'ხელნაკეთი ტყავი · საქართველო', hero_title: 'მხოლოდ ქართული.\nარაფერი ქართულის გარდა.',
  hero_sub: 'ქამრები, საფულეები, ჩანთები და ნარდი ნატურალური ტყავისგან — თქვენი სახელის ქარგვით.',
  hero_cta: 'კატალოგის ნახვა', categories: 'კატეგორიები', bestsellers: 'ბესტსელერები', see_all: 'ყველა', all: 'ყველა',
  search: 'ძებნა', no_results: 'ვერაფერი მოიძებნა', from: n => `${n} ₾-დან`, offline: 'ინტერნეტთან კავშირი არ არის — ნაჩვენებია ბოლოს ნანახი კატალოგი.',
  badge_promo: 'აქცია', badge_new: 'ახალი', badge_bestseller: 'ბესტსელერი', badge_gift: 'საჩუქრად',
  color: 'ფერი', size: 'ზომა (სიგრძე)', size_cm: n => `${n} სმ`, choose_size: 'აირჩიეთ ზომა',
  engraving: 'სახელის ან ინიციალების ქარგვა', engraving_ph: 'მაგ. NIKA', engraving_fee: n => `+${n} ₾`, engraving_included: 'ფასში შედის',
  qty: 'რაოდენობა', add_to_cart: 'კალათაში დამატება', added: 'დაემატა კალათაში', details: 'დეტალები', care: 'მოვლა',
  cart_title: 'კალათა', cart_empty: 'კალათა ცარიელია', cart_empty_sub: 'დაამატეთ ნივთები მაღაზიიდან.', go_shop: 'მაღაზიაში გადასვლა',
  subtotal: 'ჯამი', discount: 'ფასდაკლება', shipping: 'მიწოდება', total: 'სულ', free: 'უფასო', checkout: 'შეკვეთის გაფორმება',
  promo: 'პრომო კოდი', apply: 'გამოყენება', remove: 'წაშლა', promo_applied: c => `კოდი ${c} გამოყენებულია`,
  coupon_invalid: 'ასეთი კოდი არ არსებობს', coupon_expired: 'კოდს ვადა გაუვიდა', coupon_used_up: 'კოდი ამოიწურა',
  coupon_inactive: 'კოდი არ არის აქტიური', coupon_min_subtotal: n => `კოდი მოქმედებს ${n} ₾-დან`,
  free_left: n => `კიდევ ${n} ₾ და მიწოდება უფასოა`,
  co_title: 'შეკვეთის გაფორმება', co_contact: 'საკონტაქტო ინფორმაცია', first: 'სახელი', last: 'გვარი', email: 'ელ-ფოსტა (არასავალდებულო)',
  co_delivery: 'მიწოდება', city: 'ქალაქი', address: 'მისამართი', note: 'კომენტარი (არასავალდებულო)',
  ship_tbilisi_express: 'თბილისი — ექსპრესი', ship_tbilisi_express_d: 'მეორე დღეს', ship_tbilisi: 'თბილისი — სტანდარტული', ship_tbilisi_d: 'კვირის განმავლობაში',
  ship_regions: 'რეგიონი — ქალაქი', ship_regions_d: 'კვირის განმავლობაში', ship_village: 'რეგიონი — სოფელი', ship_village_d: 'კვირის განმავლობაში',
  ship_township: 'რეგიონი — დაბა', ship_township_d: 'კვირის განმავლობაში', ship_group_tbilisi: 'თბილისი', ship_group_regions: 'რეგიონები, სოფლები და დაბები',
  settlement: 'სოფელი / დაბა', terms_a: 'გავეცანი და ვეთანხმები ', terms_link: 'წესებსა და პირობებს', terms_required: 'შეკვეთისთვის საჭიროა წესებსა და პირობებზე თანხმობა',
  courier_title: 'შეკვეთა გადაეცა კურიერს', courier_hotline: 'კურიერის ცხელი ხაზი', tracking: 'გზავნილის კოდი', track_parcel: 'გზავნილის თვალყურის დევნება',
  ship_pickup: 'თვითგატანა სახელოსნოდან', ship_pickup_d: 'შეკვეთის მზადყოფნისთანავე',
  co_payment: 'გადახდა', pay_cod: 'გადახდა მიტანისას', pay_cod_d: 'ნაღდით ან ბარათით კურიერთან',
  pay_transfer: 'საბანკო გადარიცხვა', pay_transfer_d: 'რეკვიზიტებს გამოგიგზავნით', pay_card: 'ბარათით ონლაინ', pay_card_d: 'Visa · Mastercard — ბანკის დაცული გვერდი',
  place: 'შეკვეთის დადასტურება', pay_now: 'გადახდა', locate: 'ჩემი მდებარეობის მონიშვნა', located: 'მდებარეობა მონიშნულია — კურიერი ზუსტად მოგაგნებთ',
  locate_denied: 'მდებარეობაზე წვდომა არ არის. ჩაწერეთ მისამართი ხელით.', locate_outside: 'მიწოდება მხოლოდ საქართველოში.', locating: 'ვეძებთ…',
  required: 'შეავსეთ ეს ველი', fix: 'გთხოვთ, შეავსოთ მონიშნული ველები', verified: 'დადასტურებული ნომერი',
  err_network: 'ინტერნეტთან კავშირი ვერ მოხერხდა. სცადეთ თავიდან.', err_server: 'რაღაც შეფერხდა. სცადეთ ცოტა ხანში.',
  err_rate: 'ძალიან ბევრი მცდელობა. სცადეთ ცოტა ხანში.', err_payment: 'ბანკთან კავშირი ვერ მოხერხდა. სცადეთ თავიდან.', err_items: 'კალათის ზოგიერთი ნივთი აღარ არის ხელმისაწვდომი.',
  sign_in: 'შესვლა', sign_in_title: 'შესვლა ტელეფონის ნომრით', sign_in_sub: 'პაროლი არ გჭირდებათ — გამოგიგზავნით ერთჯერად კოდს SMS-ით.',
  sign_in_order: 'შეკვეთის დასადასტურებლად შედით ტელეფონის ნომრით — გამოგიგზავნით ერთჯერად კოდს SMS-ით.',
  phone: 'ტელეფონი', send_code: 'კოდის გაგზავნა', code_title: 'შეიყვანეთ კოდი', code_sent: n => `6-ნიშნა კოდი გამოგზავნილია ნომერზე ${n}.`,
  change_number: 'ნომრის შეცვლა', verify: 'დადასტურება', resend: 'კოდის თავიდან გაგზავნა', resend_in: s => `ახალი კოდი — ${s} წამში`,
  dev_code: c => `სატესტო რეჟიმი (SMS არ იგზავნება): კოდი ${c}`,
  auth_err_phone: 'შეიყვანეთ მობილურის ნომერი (მაგ. 555 12 34 56)', auth_err_wait: s => `ახალი კოდის მოთხოვნა შეგიძლიათ ${s} წამში`,
  auth_err_too_many_codes: 'ძალიან ბევრი კოდი მოითხოვეთ. სცადეთ მოგვიანებით.', auth_err_sms: 'SMS ვერ გაიგზავნა. სცადეთ ცოტა ხანში.',
  auth_err_wrong_code: 'კოდი არასწორია', auth_err_expired: 'კოდს ვადა გაუვიდა — მოითხოვეთ ახალი',
  auth_err_too_many_attempts: 'ბევრი არასწორი მცდელობა — მოითხოვეთ ახალი კოდი', auth_err_disabled: 'ანგარიში შეჩერებულია. დაგვიკავშირდით.',
  acc_title: 'ჩემი ანგარიში', acc_hello: n => (n ? `გამარჯობა, ${n}` : 'გამარჯობა'), acc_orders: 'ჩემი შეკვეთები', acc_no_orders: 'ჯერ შეკვეთა არ გაქვთ.',
  acc_signed_out: 'შედით ტელეფონის ნომრით — ნახავთ შეკვეთებს და ახალს უფრო სწრაფად გააფორმებთ.', acc_signout: 'გასვლა',
  acc_items: n => `${n} ნივთი`, language: 'ენა', website: 'ვებგვერდი', terms: 'წესები და პირობები', privacy: 'კონფიდენციალურობა',
  order: 'შეკვეთა', order_thanks: 'გმადლობთ! შეკვეთა მიღებულია', order_next: 'მალე დაგიკავშირდებით დასადასტურებლად.',
  order_items: 'ნივთები', order_cancelled: 'შეკვეთა გაუქმებულია',
  status_new: 'ახალი', status_confirmed: 'დადასტურებული', status_in_production: 'მზადდება', status_shipped: 'გზაშია',
  status_delivered: 'მიწოდებულია', status_cancelled: 'გაუქმებული',
  pay_status_paid: 'გადახდილია', pay_status_pending: 'ელოდება გადახდას', pay_status_failed: 'გადახდა ვერ შესრულდა', pay_status_unpaid: 'გადასახდელი',
  pay_status_refunded: 'თანხა დაბრუნებულია', pay_status_partially_refunded: 'ნაწილობრივ დაბრუნებული', pay_retry: 'თავიდან გადახდა', pay_checking: 'ვამოწმებთ გადახდას…',
  map_view: 'რუკაზე ნახვა', close: 'დახურვა', retry: 'თავიდან ცდა',
  share: 'გაზიარება', saved: 'რჩეულები', gift_title: 'ეს საჩუქარია', gift_sub: 'ყუთში ფასს არ ჩავდებთ; შეგიძლიათ ბარათიც დაურთოთ', gift_message: 'ბარათის ტექსტი (არასავალდებულო)', gift_ph: 'მაგ. გილოცავ დაბადების დღეს! — ნინო', order_cancel: 'შეკვეთის გაუქმება', order_cancel_confirm: 'ნამდვილად გსურთ შეკვეთის გაუქმება?', order_again: 'ხელახლა შეკვეთა',
  order_not_cancellable: 'შეკვეთა უკვე მზადდება — გასაუქმებლად დაგვიკავშირდით.',
  rev_title: 'შეფასებები', rev_none: 'ჯერ შეფასება არ არის — იყავით პირველი!', rev_count: n => `${n} შეფასება`,
  rev_your_rating: 'თქვენი შეფასება', rev_write: 'შეაფასეთ ნივთი', rev_edit: 'თქვენი შეფასება', rev_text_ph: 'როგორ მოგეწონათ ხარისხი, ფერი, ზომა?',
  rev_need_rating: 'აირჩიეთ ვარსკვლავები', rev_publish: 'გამოქვეყნება', rev_update: 'განახლება', rev_thanks: 'მადლობა შეფასებისთვის!',
  rev_buyer: 'მყიდველი', rev_verified: 'დადასტურებული შენაძენი', rev_bought: c => `ფერი: ${c}`, rev_reply: 'ტრიადას პასუხი',
  rev_signin_text: 'იყიდეთ ეს ნივთი? შედით და შეაფასეთ.', rev_only_buyers: 'შეფასების დატოვება შეუძლიათ მყიდველებს, როცა ნივთი მიუვათ.'
};

const en = {
  tab_home: 'Home', tab_shop: 'Shop', tab_cart: 'Cart', tab_account: 'Account',
  hero_eyebrow: 'Handmade leather · Georgia', hero_title: 'Only Georgian.\nNothing but Georgian.',
  hero_sub: 'Belts, wallets, bags and nardi in genuine leather — with your name embroidered.',
  hero_cta: 'Browse the collection', categories: 'Categories', bestsellers: 'Bestsellers', see_all: 'See all', all: 'All',
  search: 'Search', no_results: 'Nothing found', from: n => `from ${n} ₾`, offline: 'No internet connection — showing the catalogue you saw last.',
  badge_promo: 'Sale', badge_new: 'New', badge_bestseller: 'Bestseller', badge_gift: 'Gift',
  color: 'Colour', size: 'Size (length)', size_cm: n => `${n} cm`, choose_size: 'Choose a size',
  engraving: 'Embroider a name or initials', engraving_ph: 'e.g. NIKA', engraving_fee: n => `+${n} ₾`, engraving_included: 'included',
  qty: 'Quantity', add_to_cart: 'Add to cart', added: 'Added to cart', details: 'Details', care: 'Care',
  cart_title: 'Cart', cart_empty: 'Your cart is empty', cart_empty_sub: 'Add something from the shop.', go_shop: 'Go to the shop',
  subtotal: 'Subtotal', discount: 'Discount', shipping: 'Delivery', total: 'Total', free: 'Free', checkout: 'Checkout',
  promo: 'Promo code', apply: 'Apply', remove: 'Remove', promo_applied: c => `Code ${c} applied`,
  coupon_invalid: 'This code doesn’t exist', coupon_expired: 'This code has expired', coupon_used_up: 'This code has been used up',
  coupon_inactive: 'This code isn’t active', coupon_min_subtotal: n => `This code works from ${n} ₾`,
  free_left: n => `${n} ₾ more for free delivery`,
  co_title: 'Checkout', co_contact: 'Contact details', first: 'First name', last: 'Last name', email: 'Email (optional)',
  co_delivery: 'Delivery', city: 'City', address: 'Address', note: 'Note (optional)',
  ship_tbilisi_express: 'Tbilisi — express', ship_tbilisi_express_d: 'Next day', ship_tbilisi: 'Tbilisi — standard', ship_tbilisi_d: 'Within a week',
  ship_regions: 'Regions — city', ship_regions_d: 'Within a week', ship_village: 'Regions — village', ship_village_d: 'Within a week',
  ship_township: 'Regions — township', ship_township_d: 'Within a week', ship_group_tbilisi: 'Tbilisi', ship_group_regions: 'Regions, villages & townships',
  settlement: 'Village / township', terms_a: 'I have read and accept the ', terms_link: 'Terms and Conditions', terms_required: 'Please accept the Terms and Conditions to place your order',
  courier_title: 'Handed to the courier', courier_hotline: 'Courier hotline', tracking: 'Tracking code', track_parcel: 'Track the parcel',
  ship_pickup: 'Pick up at the workshop', ship_pickup_d: 'As soon as it’s ready',
  co_payment: 'Payment', pay_cod: 'Pay on delivery', pay_cod_d: 'Cash or card to the courier',
  pay_transfer: 'Bank transfer', pay_transfer_d: 'We’ll send the details', pay_card: 'Card online', pay_card_d: 'Visa · Mastercard — the bank’s secure page',
  place: 'Place order', pay_now: 'Pay', locate: 'Pin my location', located: 'Location pinned — the courier will find you',
  locate_denied: 'Location access is off. Type the address instead.', locate_outside: 'We deliver within Georgia only.', locating: 'Locating…',
  required: 'Please fill this in', fix: 'Please fill in the highlighted fields', verified: 'Verified number',
  err_network: 'Couldn’t connect. Please try again.', err_server: 'Something went wrong. Please try again shortly.',
  err_rate: 'Too many attempts. Please wait a moment.', err_payment: 'Couldn’t reach the bank. Please try again.', err_items: 'Some items in your cart are no longer available.',
  sign_in: 'Sign in', sign_in_title: 'Sign in with your phone', sign_in_sub: 'No password needed — we’ll text you a one-time code.',
  sign_in_order: 'To confirm your order, sign in with your phone — we’ll text you a one-time code.',
  phone: 'Phone', send_code: 'Send code', code_title: 'Enter the code', code_sent: n => `We sent a 6-digit code to ${n}.`,
  change_number: 'Change number', verify: 'Confirm', resend: 'Send a new code', resend_in: s => `New code in ${s}s`,
  dev_code: c => `Test mode (no SMS is sent): code ${c}`,
  auth_err_phone: 'Enter a mobile number (e.g. 555 12 34 56)', auth_err_wait: s => `You can request a new code in ${s}s`,
  auth_err_too_many_codes: 'Too many codes requested. Please try again later.', auth_err_sms: 'We couldn’t send the SMS. Please try again shortly.',
  auth_err_wrong_code: 'That code isn’t right', auth_err_expired: 'This code has expired — request a new one',
  auth_err_too_many_attempts: 'Too many wrong tries — request a new code', auth_err_disabled: 'This account is suspended. Please contact us.',
  acc_title: 'My account', acc_hello: n => (n ? `Hello, ${n}` : 'Hello'), acc_orders: 'My orders', acc_no_orders: 'No orders yet.',
  acc_signed_out: 'Sign in with your phone to see your orders and check out faster.', acc_signout: 'Sign out',
  acc_items: n => `${n} item${n === 1 ? '' : 's'}`, language: 'Language', website: 'Website', terms: 'Terms', privacy: 'Privacy',
  order: 'Order', order_thanks: 'Thank you! Your order is in', order_next: 'We’ll be in touch shortly to confirm it.',
  order_items: 'Items', order_cancelled: 'This order was cancelled',
  status_new: 'New', status_confirmed: 'Confirmed', status_in_production: 'Being made', status_shipped: 'On its way',
  status_delivered: 'Delivered', status_cancelled: 'Cancelled',
  pay_status_paid: 'Paid', pay_status_pending: 'Awaiting payment', pay_status_failed: 'Payment failed', pay_status_unpaid: 'Unpaid',
  pay_status_refunded: 'Refunded', pay_status_partially_refunded: 'Partly refunded', pay_retry: 'Pay again', pay_checking: 'Checking the payment…',
  map_view: 'View on map', close: 'Close', retry: 'Try again',
  share: 'Share', saved: 'Saved', gift_title: 'This is a gift', gift_sub: 'We won’t put the price in the box; you can add a card', gift_message: 'Card message (optional)', gift_ph: 'e.g. Happy birthday! — Nino', order_cancel: 'Cancel order', order_cancel_confirm: 'Do you really want to cancel this order?', order_again: 'Order again',
  order_not_cancellable: 'This order is already being made — please contact us to cancel it.',
  rev_title: 'Reviews', rev_none: 'No reviews yet — be the first!', rev_count: n => `${n} review${n === 1 ? '' : 's'}`,
  rev_your_rating: 'Your rating', rev_write: 'Review this item', rev_edit: 'Your review', rev_text_ph: 'How do you like the quality, colour, size?',
  rev_need_rating: 'Choose the stars', rev_publish: 'Publish', rev_update: 'Update', rev_thanks: 'Thanks for your review!',
  rev_buyer: 'Customer', rev_verified: 'Verified purchase', rev_bought: c => `Colour: ${c}`, rev_reply: 'Reply from Triada',
  rev_signin_text: 'Bought this? Sign in to review it.', rev_only_buyers: 'Reviews can be left by customers once their item has been delivered.'
};

const STRINGS = { ka, en };
const LangContext = createContext(null);
const KEY = 'triada_lang';

export function LangProvider({ children }) {
  const [lang, setLangState] = useState('ka');
  useEffect(() => { AsyncStorage.getItem(KEY).then(v => v && STRINGS[v] && setLangState(v)).catch(() => {}); }, []);
  const setLang = useCallback(v => { setLangState(v); AsyncStorage.setItem(KEY, v).catch(() => {}); }, []);
  const t = useCallback((key, ...args) => {
    const v = STRINGS[lang][key] ?? ka[key] ?? key;
    return typeof v === 'function' ? v(...args) : v;
  }, [lang]);
  const L = useCallback(o => (o && typeof o === 'object' ? (o[lang] ?? o.ka) : (o ?? '')), [lang]);
  const value = useMemo(() => ({ lang, setLang, t, L }), [lang, setLang, t, L]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
