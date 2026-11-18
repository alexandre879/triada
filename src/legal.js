/* ==========================================================================
   Terms & Privacy — a starting template that matches how this store works.
   TODO: have it reviewed and add your registered business details in data.js (CONFIG.legalName / legalId).
   ========================================================================== */
export const LEGAL_UPDATED = '2026-11-18';  // keep equal to SHOP['TERMS_VERSION'] in backend/config/settings.py

export const TERMS = {
  ka: {
    title: 'წესები და პირობები',
    intro: 'საიტით სარგებლობით და შეკვეთის განთავსებით ეთანხმებით ქვემოთ მოცემულ პირობებს.',
    sections: [
      { h: 'გამყიდველი', p: ['საიტზე წარმოდგენილ ნაწარმს ამზადებს და ყიდის ტრიადა — ქართული ტყავის სახელოსნო.'] },
      { h: 'შეკვეთა', p: ['შეკვეთა განთავსებულად ითვლება საიტზე დადასტურების შემდეგ; შეკვეთის ნომერს ეკრანზე ნახავთ.', 'ჩვენი გუნდი დაგიკავშირდებათ შეკვეთის დასადასტურებლად. ნივთის ხელმიუწვდომლობის შემთხვევაში შეგატყობინებთ და შემოგთავაზებთ ალტერნატივას ან გავაუქმებთ შეკვეთას.'] },
      { h: 'ფასები და გადახდა', p: ['ფასები მითითებულია ლარში (₾). საბოლოო თანხა — ნივთები, პერსონალიზაცია, ფასდაკლება და მიწოდება — ჩანს შეკვეთის დადასტურებამდე.', 'გადახდა შესაძლებელია მიტანისას (ნაღდით ან ბარათით), საბანკო გადარიცხვით ან ბარათით ონლაინ — ბანკის დაცულ გადახდის გვერდზე.', 'ონლაინ გადახდილი თანხის დაბრუნება ხდება იმავე ბარათზე, ბანკის მეშვეობით.'] },
      { h: 'პერსონალიზაცია', p: ['ქარგვით ან გრავირებით პერსონალიზებული ნივთი მზადდება ინდივიდუალურად, თქვენ მიერ მითითებული ტექსტით. გთხოვთ, ყურადღებით გადაამოწმოთ ტექსტი.', 'საიტზე ნაჩვენები გამოსახულება საორიენტაციოა; ხელნაკეთ ნივთზე მცირე განსხვავება ბუნებრივია.'] },
      { h: 'მიწოდება', p: ['თბილისში: მეორე დღეს — 10 ₾, ან კვირის განმავლობაში — 6 ₾. რეგიონებში მიწოდება ხდება კვირის განმავლობაში: ქალაქში — 8 ₾, სოფელსა და დაბაში — 13 ₾. პერსონალიზებულ ნივთს დამატებით 1–2 დღე სჭირდება.', 'შეკვეთის ყოველ ეტაპზე (მიღება, დადასტურება, დამზადება, კურიერისთვის გადაცემა, მიწოდება) გიგზავნით SMS-ს; შეკვეთის სტატუსი, კურიერის ცხელი ხაზი და გზავნილის კოდი ჩანს შეკვეთის გვერდზე.', 'შესაძლებელია თვითგატანა სახელოსნოდან.'] },
      { h: 'დაბრუნება და გაცვლა', p: ['გამოუყენებელი, არაპერსონალიზებული ნივთის დაბრუნება ან გაცვლა შესაძლებელია მიღებიდან 14 დღის განმავლობაში, თავდაპირველი სახით.', 'პერსონალიზებული ნივთი დაბრუნებას არ ექვემდებარება, გარდა წუნის შემთხვევისა.', 'თანხა უბრუნდება მყიდველს ნივთის მიღებიდან 14 დღის განმავლობაში, იმავე ან შეთანხმებული მეთოდით.'] },
      { h: 'შეფასებები და ვიდეოები', p: ['ნივთის მიღების შემდეგ შეგიძლიათ დატოვოთ შეფასება და ატვირთოთ ნივთის ვიდეო. ატვირთვით გვაძლევთ უფლებას, ის საიტზე ვაჩვენოთ.', 'ვიდეო საიტზე ჩნდება ჩვენი შემოწმების შემდეგ; შეუსაბამო შეფასებას ან ვიდეოს შეიძლება არ გამოვაქვეყნოთ ან წავშალოთ. შეფასების წაშლით ვიდეოც იშლება.'] },
      { h: 'ხარისხი', p: ['ნატურალური ტყავი ბუნებრივი მასალაა — ტექსტურისა და ფერის მცირე ვარიაცია ხარვეზი არ არის. წარმოების წუნის შემთხვევაში ნივთს შეგიცვლით ან თანხას დაგიბრუნებთ.'] },
      { h: 'კონტაქტი', p: ['კითხვებისთვის მოგვწერეთ TikTok-ზე (@triada25) ან საიტზე მითითებული საკონტაქტო არხებით.'] }
    ]
  },
  en: {
    title: 'Terms & conditions',
    intro: 'By using this site and placing an order you agree to the terms below.',
    sections: [
      { h: 'Seller', p: ['The products on this site are made and sold by Triad — a Georgian leather workshop.'] },
      { h: 'Orders', p: ['An order is placed once you confirm it on the site; you will see your order number on screen.', 'Our team will contact you to confirm. If an item is unavailable we will let you know and offer an alternative or cancel the order.'] },
      { h: 'Prices & payment', p: ['Prices are in Georgian lari (₾). The final amount — items, personalisation, discounts and delivery — is shown before you confirm.', 'You can pay on delivery (cash or card), by bank transfer, or by card online on the bank’s secure payment page.', 'Refunds for online payments go back to the same card through the bank.'] },
      { h: 'Personalisation', p: ['Embroidered or engraved items are made individually with the text you provide — please check it carefully.', 'Product previews are illustrative; small differences are natural for handmade goods.'] },
      { h: 'Delivery', p: ['Tbilisi: next day — 10 ₾, or within a week — 6 ₾. Regions, within a week: cities — 8 ₾, villages and townships — 13 ₾. Personalised items need 1–2 extra days.', 'We send you an SMS at every step of your order (received, confirmed, being made, handed to the courier, delivered); your order page shows the live status, the courier’s hotline and the parcel’s tracking code.', 'You can also pick up your order from the workshop.'] },
      { h: 'Returns & exchanges', p: ['Unused, non-personalised items in their original condition can be returned or exchanged within 14 days of delivery.', 'Personalised items cannot be returned unless they are faulty.', 'Refunds are made within 14 days of receiving the returned item, using the original or an agreed method.'] },
      { h: 'Reviews & videos', p: ['Once you have received an item you can review it and upload a video of it. By uploading, you allow us to show it on this site.', 'Videos appear after we have checked them; we may decline or remove reviews or videos that are inappropriate. Deleting your review deletes its video too.'] },
      { h: 'Quality', p: ['Genuine leather is a natural material — slight variations in texture and colour are not defects. If an item has a manufacturing fault we will replace it or refund you.'] },
      { h: 'Contact', p: ['For any questions, message us on TikTok (@triada25) or through the contact channels on this site.'] }
    ]
  }
};

export const PRIVACY = {
  ka: {
    title: 'კონფიდენციალურობის პოლიტიკა',
    intro: 'გვაინტერესებს მხოლოდ ის ინფორმაცია, რაც თქვენი შეკვეთის შესასრულებლად გვჭირდება.',
    sections: [
      { h: 'რა მონაცემებს ვაგროვებთ', p: ['შეკვეთისას: სახელი, გვარი, ტელეფონი, ელ-ფოსტა (არასავალდებულო), მიწოდების მისამართი და შეკვეთის დეტალები, მათ შორის ქარგვის ტექსტი.', 'შეფასებისას: თქვენი შეფასება და, თუ ატვირთავთ, ნივთის ვიდეო (საიტზე ჩანს მხოლოდ სახელი და გვარის პირველი ასო).', 'კორპორატიული მოთხოვნისას: კომპანიის დასახელება, საკონტაქტო პირი და საკონტაქტო მონაცემები.'] },
      { h: 'რისთვის ვიყენებთ', p: ['შეკვეთის დასადასტურებლად, დასამზადებლად და მისაწოდებლად, თქვენთან დასაკავშირებლად და შეკვეთის სტატუსის საჩვენებლად.', 'მონაცემებს არ ვყიდით და სარეკლამო მიზნით არ გადავცემთ მესამე პირებს.'] },
      { h: 'ვის ვუზიარებთ', p: ['მხოლოდ იმას, ვისაც მიწოდებისთვის სჭირდება (მაგ. საკურიერო მომსახურება), და მხოლოდ საჭირო მოცულობით.'] },
      { h: 'ბარათით გადახდა', p: ['ბარათით გადახდისას ბარათის მონაცემები შეგყავთ პირდაპირ ბანკის დაცულ გვერდზე. ჩვენ ბარათის მონაცემებს ვერ ვხედავთ და არ ვინახავთ — ბანკისგან მხოლოდ გადახდის შედეგს ვიღებთ.'] },
      { h: 'შენახვა', p: ['მონაცემები ინახება დაცულ სერვერზე იმ ვადით, რაც საჭიროა შეკვეთის შესასრულებლად და კანონით დადგენილი ვალდებულებების შესასრულებლად.', 'კალათა და რჩეულები ინახება მხოლოდ თქვენს ბრაუზერში.'] },
      { h: 'თქვენი უფლებები', p: ['საქართველოს კანონმდებლობის შესაბამისად, შეგიძლიათ მოითხოვოთ თქვენი მონაცემების ნახვა, შესწორება ან წაშლა — მოგვწერეთ საკონტაქტო არხებით.'] }
    ]
  },
  en: {
    title: 'Privacy policy',
    intro: 'We only collect the information we need to fulfil your order.',
    sections: [
      { h: 'What we collect', p: ['When you order: first and last name, phone, email (optional), delivery address and order details, including engraving text.', 'When you review an item: your review and, if you upload one, your video of the item (only your first name and last initial are shown).', 'For corporate requests: company name, contact person and contact details.'] },
      { h: 'How we use it', p: ['To confirm, make and deliver your order, to contact you, and to show your order status.', 'We never sell your data or share it with third parties for advertising.'] },
      { h: 'Who we share it with', p: ['Only those who need it for delivery (e.g. a courier service), and only what they need.'] },
      { h: 'Card payments', p: ['When you pay by card you enter your details directly on the bank’s secure page. We never see or store your card details — the bank only tells us whether the payment succeeded.'] },
      { h: 'Storage', p: ['Data is kept on a secure server for as long as needed to fulfil your order and meet legal obligations.', 'Your cart and wishlist are stored only in your browser.'] },
      { h: 'Your rights', p: ['Under Georgian law you can ask to see, correct or delete your data — just message us through our contact channels.'] }
    ]
  }
};
