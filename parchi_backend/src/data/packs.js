/**
 * Starter packs: a shop's first catalogue, ready made.
 *
 * Typing in forty items with a phone keyboard is how a new shopkeeper gives up
 * on an app. So they pick the kind of shop they run and the shelves arrive
 * filled -- names in English and in Devanagari, a unit, a tile icon and a
 * plausible rate. Everything is theirs from that moment: wrong rate, wrong
 * name, item they do not sell -- edit it or delete it like any other.
 *
 * Prices are paise, and they are a starting point, not a quotation. Local
 * rates move every day, which is the whole reason the bill screen lets the
 * rate be changed.
 *
 * `key` is what makes installing twice harmless: it is matched against what
 * the shop already has, so a second install adds only what is missing.
 */

/** @typedef {{ name: string, localName?: string, price: number, unit?: string,
 *   packSize?: number, icon?: string, lowStockAt?: number }} PackItem */

const pack = (slug, def) => ({ slug, ...def });

export const PACKS = [
  pack('disposable', {
    name: 'Disposable & Party',
    localName: 'डिस्पोजेबल दुकान',
    tagline: 'Glasses, plates, dona, straws, packing',
    icon: 'local_drink',
    categories: [
      {
        name: 'Glasses',
        localName: 'ग्लास',
        icon: 'local_drink',
        items: [
          { name: 'Paper Glass 65ml', localName: 'पेपर ग्लास ६५ मिली', price: 4000, unit: 'pack', packSize: 100, icon: 'local_cafe' },
          { name: 'Paper Glass 100ml', localName: 'पेपर ग्लास १०० मिली', price: 5500, unit: 'pack', packSize: 100, icon: 'local_cafe' },
          { name: 'Paper Glass 200ml', localName: 'पेपर ग्लास २०० मिली', price: 8000, unit: 'pack', packSize: 100, icon: 'local_cafe' },
          { name: 'Plastic Glass 200ml', localName: 'प्लास्टिक ग्लास', price: 7000, unit: 'pack', packSize: 100, icon: 'local_drink' },
          { name: 'Plastic Glass 300ml', localName: 'प्लास्टिक ग्लास ३०० मिली', price: 9000, unit: 'pack', packSize: 100, icon: 'local_drink' },
          { name: 'Kulhad Cup', localName: 'कुल्हड', price: 500, unit: 'piece', icon: 'coffee' },
        ],
      },
      {
        name: 'Plates & Dona',
        localName: 'ताट आणि द्रोण',
        icon: 'dinner_dining',
        items: [
          { name: 'Paper Plate 6 inch', localName: 'पेपर प्लेट ६ इंच', price: 5000, unit: 'pack', packSize: 100, icon: 'dinner_dining' },
          { name: 'Paper Plate 10 inch', localName: 'पेपर प्लेट १० इंच', price: 11000, unit: 'pack', packSize: 100, icon: 'dinner_dining' },
          { name: 'Silver Foil Plate', localName: 'सिल्व्हर प्लेट', price: 14000, unit: 'pack', packSize: 100, icon: 'dinner_dining' },
          { name: 'Patravali 12 inch', localName: 'पत्रावळी १२ इंच', price: 16000, unit: 'pack', packSize: 100, icon: 'eco' },
          { name: 'Dona Small', localName: 'द्रोण लहान', price: 4500, unit: 'pack', packSize: 100, icon: 'soup_kitchen' },
          { name: 'Dona Large', localName: 'द्रोण मोठा', price: 7000, unit: 'pack', packSize: 100, icon: 'soup_kitchen' },
          { name: 'Wati Dona', localName: 'वाटी द्रोण', price: 6000, unit: 'pack', packSize: 100, icon: 'ramen_dining' },
          { name: 'Compartment Thali', localName: 'खण ताट', price: 18000, unit: 'pack', packSize: 50, icon: 'restaurant' },
        ],
      },
      {
        name: 'Cutlery & Straws',
        localName: 'चमचे आणि नळी',
        icon: 'restaurant',
        items: [
          { name: 'Plastic Spoon', localName: 'प्लास्टिक चमचा', price: 3500, unit: 'pack', packSize: 100, icon: 'restaurant' },
          { name: 'Wooden Spoon', localName: 'लाकडी चमचा', price: 6000, unit: 'pack', packSize: 100, icon: 'restaurant' },
          { name: 'Plastic Fork', localName: 'काटा चमचा', price: 4000, unit: 'pack', packSize: 100, icon: 'restaurant' },
          { name: 'Paper Straw', localName: 'पेपर नळी', price: 3000, unit: 'pack', packSize: 100, icon: 'water_drop' },
          { name: 'Tissue Paper', localName: 'टिश्यू पेपर', price: 2500, unit: 'pack', packSize: 100, icon: 'dry_cleaning' },
        ],
      },
      {
        name: 'Packing',
        localName: 'पॅकिंग',
        icon: 'inventory_2',
        items: [
          { name: 'Carry Bag Small', localName: 'कॅरी बॅग लहान', price: 6000, unit: 'kg', icon: 'shopping_bag', lowStockAt: 3 },
          { name: 'Carry Bag Large', localName: 'कॅरी बॅग मोठी', price: 6500, unit: 'kg', icon: 'shopping_bag', lowStockAt: 3 },
          { name: 'Food Parcel Box', localName: 'पार्सल बॉक्स', price: 25000, unit: 'pack', packSize: 100, icon: 'inventory_2' },
          { name: 'Aluminium Foil Container', localName: 'फॉइल डबा', price: 30000, unit: 'pack', packSize: 100, icon: 'takeout_dining' },
          { name: 'Cling Film Roll', localName: 'क्लिंग फिल्म', price: 9000, unit: 'piece', icon: 'rotate_right' },
          { name: 'Garbage Bag', localName: 'कचरा पिशवी', price: 5000, unit: 'pack', packSize: 30, icon: 'delete' },
        ],
      },
      {
        name: 'Party',
        localName: 'सजावट',
        icon: 'celebration',
        items: [
          { name: 'Balloon Pack', localName: 'फुगे', price: 4000, unit: 'pack', packSize: 50, icon: 'celebration' },
          { name: 'Birthday Candle', localName: 'मेणबत्ती', price: 2000, unit: 'pack', packSize: 10, icon: 'cake' },
          { name: 'Paper Napkin', localName: 'नॅपकिन', price: 3000, unit: 'pack', packSize: 100, icon: 'dry_cleaning' },
          { name: 'Table Cover', localName: 'टेबल कव्हर', price: 4000, unit: 'piece', icon: 'table_restaurant' },
        ],
      },
    ],
  }),

  pack('kirana', {
    name: 'Kirana / Grocery',
    localName: 'किराणा दुकान',
    tagline: 'Grains, pulses, oil, spices, tea',
    icon: 'storefront',
    categories: [
      {
        name: 'Grains & Flour',
        localName: 'धान्य आणि पीठ',
        icon: 'grain',
        items: [
          { name: 'Rice', localName: 'तांदूळ', price: 6000, unit: 'kg', icon: 'rice_bowl', lowStockAt: 10 },
          { name: 'Basmati Rice', localName: 'बासमती तांदूळ', price: 12000, unit: 'kg', icon: 'rice_bowl', lowStockAt: 5 },
          { name: 'Wheat', localName: 'गहू', price: 4000, unit: 'kg', icon: 'grain', lowStockAt: 10 },
          { name: 'Wheat Flour', localName: 'कणिक', price: 4500, unit: 'kg', icon: 'bakery_dining', lowStockAt: 10 },
          { name: 'Besan', localName: 'बेसन', price: 11000, unit: 'kg', icon: 'grain' },
          { name: 'Rava', localName: 'रवा', price: 5000, unit: 'kg', icon: 'grain' },
          { name: 'Poha', localName: 'पोहे', price: 5500, unit: 'kg', icon: 'grain' },
        ],
      },
      {
        name: 'Pulses',
        localName: 'डाळी',
        icon: 'nutrition',
        items: [
          { name: 'Toor Dal', localName: 'तूर डाळ', price: 16000, unit: 'kg', icon: 'nutrition' },
          { name: 'Moong Dal', localName: 'मूग डाळ', price: 13000, unit: 'kg', icon: 'nutrition' },
          { name: 'Chana Dal', localName: 'चणा डाळ', price: 9000, unit: 'kg', icon: 'nutrition' },
          { name: 'Masoor Dal', localName: 'मसूर डाळ', price: 10000, unit: 'kg', icon: 'nutrition' },
          { name: 'Rajma', localName: 'राजमा', price: 14000, unit: 'kg', icon: 'nutrition' },
          { name: 'Chana', localName: 'हरभरा', price: 9500, unit: 'kg', icon: 'nutrition' },
        ],
      },
      {
        name: 'Oil & Ghee',
        localName: 'तेल आणि तूप',
        icon: 'water_drop',
        items: [
          { name: 'Sunflower Oil 1L', localName: 'सूर्यफूल तेल', price: 16000, unit: 'piece', icon: 'water_drop' },
          { name: 'Groundnut Oil 1L', localName: 'शेंगदाणा तेल', price: 20000, unit: 'piece', icon: 'water_drop' },
          { name: 'Loose Oil', localName: 'सुटे तेल', price: 15000, unit: 'litre', icon: 'water_drop' },
          { name: 'Ghee 500ml', localName: 'तूप', price: 35000, unit: 'piece', icon: 'egg' },
          { name: 'Dalda 1kg', localName: 'डालडा', price: 16000, unit: 'piece', icon: 'water_drop' },
        ],
      },
      {
        name: 'Spices',
        localName: 'मसाले',
        icon: 'local_fire_department',
        items: [
          { name: 'Haldi', localName: 'हळद', price: 400, unit: 'gram', icon: 'local_fire_department' },
          { name: 'Mirchi Powder', localName: 'मिरची पूड', price: 500, unit: 'gram', icon: 'local_fire_department' },
          { name: 'Dhane Powder', localName: 'धने पूड', price: 350, unit: 'gram', icon: 'local_fire_department' },
          { name: 'Garam Masala', localName: 'गरम मसाला', price: 900, unit: 'gram', icon: 'local_fire_department' },
          { name: 'Jeera', localName: 'जिरे', price: 700, unit: 'gram', icon: 'local_fire_department' },
          { name: 'Mohri', localName: 'मोहरी', price: 300, unit: 'gram', icon: 'local_fire_department' },
        ],
      },
      {
        name: 'Sugar, Salt & Tea',
        localName: 'साखर, मीठ, चहा',
        icon: 'local_cafe',
        items: [
          { name: 'Sugar', localName: 'साखर', price: 4500, unit: 'kg', icon: 'icecream', lowStockAt: 10 },
          { name: 'Gud', localName: 'गूळ', price: 6000, unit: 'kg', icon: 'icecream' },
          { name: 'Salt', localName: 'मीठ', price: 2500, unit: 'kg', icon: 'grain' },
          { name: 'Tea Powder 250g', localName: 'चहा पूड', price: 13000, unit: 'piece', icon: 'local_cafe' },
          { name: 'Coffee 50g', localName: 'कॉफी', price: 16000, unit: 'piece', icon: 'coffee' },
        ],
      },
      {
        name: 'Snacks & Daily',
        localName: 'खाऊ आणि रोजचे',
        icon: 'cookie',
        items: [
          { name: 'Biscuit Pack', localName: 'बिस्कीट', price: 1000, unit: 'piece', icon: 'cookie' },
          { name: 'Farsan', localName: 'फरसाण', price: 24000, unit: 'kg', icon: 'ramen_dining' },
          { name: 'Shev', localName: 'शेव', price: 22000, unit: 'kg', icon: 'ramen_dining' },
          { name: 'Papad', localName: 'पापड', price: 6000, unit: 'pack', packSize: 10, icon: 'lunch_dining' },
          { name: 'Matchbox', localName: 'काडेपेटी', price: 200, unit: 'piece', icon: 'local_fire_department' },
          { name: 'Agarbatti', localName: 'अगरबत्ती', price: 3000, unit: 'piece', icon: 'air' },
        ],
      },
    ],
  }),

  pack('vegetables', {
    name: 'Vegetables & Fruit',
    localName: 'भाजीपाला',
    tagline: 'Sold by the kilo, rate changes daily',
    icon: 'nutrition',
    categories: [
      {
        name: 'Vegetables',
        localName: 'भाजी',
        icon: 'nutrition',
        items: [
          { name: 'Tomato', localName: 'टोमॅटो', price: 4000, unit: 'kg', icon: 'nutrition' },
          { name: 'Onion', localName: 'कांदा', price: 3000, unit: 'kg', icon: 'nutrition' },
          { name: 'Potato', localName: 'बटाटा', price: 3000, unit: 'kg', icon: 'nutrition' },
          { name: 'Brinjal', localName: 'वांगी', price: 4000, unit: 'kg', icon: 'nutrition' },
          { name: 'Lady Finger', localName: 'भेंडी', price: 6000, unit: 'kg', icon: 'nutrition' },
          { name: 'Cauliflower', localName: 'फ्लॉवर', price: 4000, unit: 'piece', icon: 'nutrition' },
          { name: 'Cabbage', localName: 'कोबी', price: 3000, unit: 'piece', icon: 'nutrition' },
          { name: 'Carrot', localName: 'गाजर', price: 5000, unit: 'kg', icon: 'nutrition' },
          { name: 'Green Chilli', localName: 'हिरवी मिरची', price: 8000, unit: 'kg', icon: 'local_fire_department' },
          { name: 'Ginger', localName: 'आले', price: 12000, unit: 'kg', icon: 'nutrition' },
          { name: 'Garlic', localName: 'लसूण', price: 20000, unit: 'kg', icon: 'nutrition' },
          { name: 'Bottle Gourd', localName: 'दुधी भोपळा', price: 3500, unit: 'kg', icon: 'nutrition' },
        ],
      },
      {
        name: 'Leafy',
        localName: 'पालेभाजी',
        icon: 'grass',
        items: [
          { name: 'Methi', localName: 'मेथी', price: 2000, unit: 'bundle', icon: 'grass' },
          { name: 'Palak', localName: 'पालक', price: 2000, unit: 'bundle', icon: 'grass' },
          { name: 'Coriander', localName: 'कोथिंबीर', price: 1500, unit: 'bundle', icon: 'grass' },
          { name: 'Curry Leaves', localName: 'कढीपत्ता', price: 1000, unit: 'bundle', icon: 'grass' },
          { name: 'Spring Onion', localName: 'कांदा पात', price: 2500, unit: 'bundle', icon: 'grass' },
        ],
      },
      {
        name: 'Fruit',
        localName: 'फळे',
        icon: 'nutrition',
        items: [
          { name: 'Banana', localName: 'केळी', price: 6000, unit: 'dozen', icon: 'nutrition' },
          { name: 'Apple', localName: 'सफरचंद', price: 18000, unit: 'kg', icon: 'nutrition' },
          { name: 'Orange', localName: 'संत्री', price: 10000, unit: 'kg', icon: 'nutrition' },
          { name: 'Grapes', localName: 'द्राक्षे', price: 9000, unit: 'kg', icon: 'nutrition' },
          { name: 'Papaya', localName: 'पपई', price: 5000, unit: 'kg', icon: 'nutrition' },
          { name: 'Lemon', localName: 'लिंबू', price: 300, unit: 'piece', icon: 'nutrition' },
        ],
      },
    ],
  }),

  pack('general', {
    name: 'General Store',
    localName: 'जनरल स्टोअर',
    tagline: 'Soap, detergent, brushes, household',
    icon: 'shopping_basket',
    categories: [
      {
        name: 'Bath & Soap',
        localName: 'साबण',
        icon: 'soap',
        items: [
          { name: 'Bath Soap', localName: 'आंघोळीचा साबण', price: 4000, unit: 'piece', icon: 'soap' },
          { name: 'Hand Wash 200ml', localName: 'हँड वॉश', price: 9000, unit: 'piece', icon: 'wash' },
          { name: 'Shampoo Sachet', localName: 'शाम्पू पाउच', price: 300, unit: 'piece', icon: 'water_drop' },
          { name: 'Hair Oil 100ml', localName: 'केस तेल', price: 6000, unit: 'piece', icon: 'water_drop' },
          { name: 'Toothpaste 100g', localName: 'टूथपेस्ट', price: 9500, unit: 'piece', icon: 'dentistry' },
          { name: 'Toothbrush', localName: 'ब्रश', price: 3000, unit: 'piece', icon: 'dentistry' },
        ],
      },
      {
        name: 'Cleaning',
        localName: 'स्वच्छता',
        icon: 'cleaning_services',
        items: [
          { name: 'Detergent Powder 1kg', localName: 'वॉशिंग पावडर', price: 11000, unit: 'piece', icon: 'local_laundry_service' },
          { name: 'Detergent Bar', localName: 'कपड्याचा साबण', price: 2000, unit: 'piece', icon: 'local_laundry_service' },
          { name: 'Dishwash Bar', localName: 'भांडी साबण', price: 1500, unit: 'piece', icon: 'cleaning_services' },
          { name: 'Dishwash Liquid 500ml', localName: 'भांडी लिक्विड', price: 11000, unit: 'piece', icon: 'cleaning_services' },
          { name: 'Phenyl 500ml', localName: 'फिनेल', price: 7000, unit: 'piece', icon: 'sanitizer' },
          { name: 'Broom', localName: 'झाडू', price: 10000, unit: 'piece', icon: 'cleaning_services' },
          { name: 'Scrub Pad', localName: 'घासणी', price: 1500, unit: 'piece', icon: 'cleaning_services' },
          { name: 'Floor Wiper', localName: 'वायपर', price: 15000, unit: 'piece', icon: 'cleaning_services' },
        ],
      },
      {
        name: 'Household',
        localName: 'घरगुती',
        icon: 'home',
        items: [
          { name: 'Candle', localName: 'मेणबत्ती', price: 1000, unit: 'pack', packSize: 6, icon: 'candle' },
          { name: 'Bulb 9W', localName: 'बल्ब', price: 8000, unit: 'piece', icon: 'lightbulb' },
          { name: 'Battery AA', localName: 'बॅटरी', price: 2000, unit: 'pack', packSize: 2, icon: 'battery_full' },
          { name: 'Mosquito Coil', localName: 'मॉस्किटो कॉइल', price: 3000, unit: 'piece', icon: 'air' },
          { name: 'Rope', localName: 'दोरी', price: 4000, unit: 'piece', icon: 'linked_services' },
          { name: 'Bucket 15L', localName: 'बादली', price: 18000, unit: 'piece', icon: 'format_color_fill' },
          { name: 'Mug', localName: 'मग', price: 5000, unit: 'piece', icon: 'local_drink' },
        ],
      },
    ],
  }),

  pack('stationery', {
    name: 'Stationery & Xerox',
    localName: 'स्टेशनरी',
    tagline: 'Pens, books, files, copies',
    icon: 'edit',
    categories: [
      {
        name: 'Writing',
        localName: 'लेखन',
        icon: 'edit',
        items: [
          { name: 'Ball Pen Blue', localName: 'निळा पेन', price: 1000, unit: 'piece', icon: 'edit' },
          { name: 'Ball Pen Black', localName: 'काळा पेन', price: 1000, unit: 'piece', icon: 'edit' },
          { name: 'Gel Pen', localName: 'जेल पेन', price: 2000, unit: 'piece', icon: 'draw' },
          { name: 'Pencil', localName: 'पेन्सिल', price: 500, unit: 'piece', icon: 'edit' },
          { name: 'Eraser', localName: 'खोडरबर', price: 500, unit: 'piece', icon: 'ink_eraser' },
          { name: 'Sharpener', localName: 'शार्पनर', price: 500, unit: 'piece', icon: 'content_cut' },
          { name: 'Scale 15cm', localName: 'पट्टी', price: 1000, unit: 'piece', icon: 'straighten' },
          { name: 'Marker', localName: 'मार्कर', price: 3000, unit: 'piece', icon: 'format_color_text' },
        ],
      },
      {
        name: 'Books & Paper',
        localName: 'वह्या आणि कागद',
        icon: 'menu_book',
        items: [
          { name: 'Notebook 100 pages', localName: 'वही १०० पाने', price: 3000, unit: 'piece', icon: 'menu_book' },
          { name: 'Notebook 200 pages', localName: 'वही २०० पाने', price: 5500, unit: 'piece', icon: 'menu_book' },
          { name: 'Long Book', localName: 'लाँग बुक', price: 7000, unit: 'piece', icon: 'auto_stories' },
          { name: 'Drawing Book', localName: 'ड्रॉइंग बुक', price: 4000, unit: 'piece', icon: 'palette' },
          { name: 'A4 Paper Ream', localName: 'ए४ कागद', price: 32000, unit: 'piece', icon: 'description' },
          { name: 'Xerox Copy', localName: 'झेरॉक्स', price: 200, unit: 'piece', icon: 'content_copy' },
          { name: 'Print Out', localName: 'प्रिंट', price: 500, unit: 'piece', icon: 'print' },
        ],
      },
      {
        name: 'Office',
        localName: 'ऑफिस',
        icon: 'work',
        items: [
          { name: 'File Folder', localName: 'फाईल', price: 2500, unit: 'piece', icon: 'folder' },
          { name: 'Stapler', localName: 'स्टेपलर', price: 9000, unit: 'piece', icon: 'attachment' },
          { name: 'Stapler Pin Box', localName: 'स्टेपल पिन', price: 1500, unit: 'box', icon: 'attachment' },
          { name: 'Gum Bottle', localName: 'गम', price: 2000, unit: 'piece', icon: 'colorize' },
          { name: 'Cello Tape', localName: 'टेप', price: 3000, unit: 'piece', icon: 'rotate_right' },
          { name: 'Scissors', localName: 'कात्री', price: 6000, unit: 'piece', icon: 'content_cut' },
          { name: 'Envelope', localName: 'पाकीट', price: 300, unit: 'piece', icon: 'mail' },
          { name: 'Calculator', localName: 'कॅल्क्युलेटर', price: 22000, unit: 'piece', icon: 'calculate' },
        ],
      },
    ],
  }),
];

/** The chooser's list: enough to pick from, without the whole catalogue. */
export const packSummaries = () =>
  PACKS.map((p) => ({
    slug: p.slug,
    name: p.name,
    localName: p.localName,
    tagline: p.tagline,
    icon: p.icon,
    categoryCount: p.categories.length,
    itemCount: p.categories.reduce((n, c) => n + c.items.length, 0),
  }));

export const findPack = (slug) => PACKS.find((p) => p.slug === slug) || null;

/** Every item of a pack, flattened, each carrying the category it belongs to. */
export const packItems = (p) =>
  p.categories.flatMap((c) =>
    c.items.map((item) => ({ ...item, categoryName: c.name, key: itemKey(c.name, item.name) }))
  );

/** Stable id for one item inside a pack: what "install only these" refers to. */
const tidy = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const itemKey = (categoryName, itemName) => `${tidy(categoryName)}::${tidy(itemName)}`;

export const PACK_SLUGS = PACKS.map((p) => p.slug);
