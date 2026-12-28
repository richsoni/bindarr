// Writing the collection as CSV (routes/importExport.js serves it): Bindarr's own
// layout, a row per copy carrying everything a copy can say, and the layouts other
// apps import, where identical copies share one line and its count.
//
// Each other app's header row is the one its own export writes (see the presets in
// csvMappers.js for where each was checked), so a file goes into the app the way
// its own would, and back into Bindarr through the same preset.
const games = require('./games');
const { bareSetId } = games;
const languages = require('./languages');

const yes = (value) => (Number(value) ? 'Yes' : '');
const trueFalse = (value) => (Number(value) ? 'True' : 'False');
const money = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? '' : Number(value).toFixed(2));
const day = (stamp) => (stamp ? String(stamp).slice(0, 10) : '');
const isFoil = (item) => item.printing === 'Holofoil' || item.printing === 'Reverse Holofoil';
const nameOf = (item) => item.name || item.card_name || '';
const numberOf = (item) => item.collector_number || item.number || item.card_number || '';
// Magic set codes as Scryfall writes them; card_cache keeps them bare already.
const setCodeOf = (item) => bareSetId(item.set_code || item.set_id || '');
const SCRYFALL_ID = /^mtg-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const scryfallIdOf = (cardId) => {
  const match = SCRYFALL_ID.exec(String(cardId || ''));
  return match ? match[1].toLowerCase() : '';
};
const copiesOf = (item) => item.quantity || 1;
const tradeOf = (item) => (Number(item.is_trade) ? copiesOf(item) : 0);

// Moxfield and Deckbox name the two Chinese their own way.
const LONG_LANGUAGE = { 'Chinese (Simplified)': 'Chinese', 'Chinese (Traditional)': 'Traditional Chinese' };
const longLanguage = (name) => LONG_LANGUAGE[name] || name || 'English';
// Archidekt's two-letter codes, JP and KR and its CS/CT for the Chinese included.
const ARCHIDEKT_LANGUAGE = { en: 'EN', de: 'DE', fr: 'FR', it: 'IT', pt: 'PT', ru: 'RU', ja: 'JP', ko: 'KR', 'zh-cn': 'CS', 'zh-tw': 'CT', es: 'ES' };
const archidektLanguage = (name) => ARCHIDEKT_LANGUAGE[languages.toCode(name)] || 'EN';
const manaboxLanguage = (name) => ({ 'zh-cn': 'zh_CN', 'zh-tw': 'zh_TW' }[languages.toCode(name)] || languages.toCode(name));

// Each app's grade words. ManaBox and Dragon Shield grade on Cardmarket's scale,
// which csvMappers reads one step stricter than its words; these are that reading
// turned round, so a copy goes out and comes back in the same condition.
const CONDITION_WORDS = {
  moxfield: { 'Near Mint': 'Near Mint', 'Lightly Played': 'Good (Lightly Played)', 'Moderately Played': 'Played', 'Heavily Played': 'Heavily Played', 'Damaged': 'Damaged' },
  deckbox: { 'Near Mint': 'Near Mint', 'Lightly Played': 'Good (Lightly Played)', 'Moderately Played': 'Played', 'Heavily Played': 'Heavily Played', 'Damaged': 'Poor' },
  archidekt: { 'Near Mint': 'NM', 'Lightly Played': 'LP', 'Moderately Played': 'MP', 'Heavily Played': 'HP', 'Damaged': 'D' },
  manabox: { 'Near Mint': 'near_mint', 'Lightly Played': 'good', 'Moderately Played': 'light_played', 'Heavily Played': 'played', 'Damaged': 'poor' },
  dragonshield: { 'Near Mint': 'NearMint', 'Lightly Played': 'Good', 'Moderately Played': 'LightPlayed', 'Heavily Played': 'Played', 'Damaged': 'Poor' },
};
const conditionIn = (app, item) => CONDITION_WORDS[app][item.condition] || CONDITION_WORDS[app]['Near Mint'];

// TCGplayer prints Pokémon foils as Holofoil and every other game's as Foil, and
// has no etched printing (an etched card is its own product, printed Foil). The
// export used to write everything but Holofoil as Normal, Reverse Holofoil and
// 1st Edition included.
function tcgplayerPrinting(item) {
  switch (item.printing) {
    case 'Holofoil': return item.game === 'pokemon' ? 'Holofoil' : 'Foil';
    case 'Etched': return 'Foil';
    case 'Reverse Holofoil': return 'Reverse Holofoil';
    case '1st Edition': return '1st Edition';
    default: return 'Normal';
  }
}

// Dragon Shield writes Normal, Foil and Etched for Magic; the Pokémon finishes go
// by the names csvMappers reads back.
function dragonShieldPrinting(item) {
  switch (item.printing) {
    case 'Holofoil': return item.game === 'pokemon' ? 'Holofoil' : 'Foil';
    case 'Etched': return 'Etched';
    case 'Reverse Holofoil': return 'Reverse Holofoil';
    case '1st Edition': return '1st Edition';
    default: return 'Normal';
  }
}

// eBay's bulk upload of drafts (Seller Hub > Reports), as its template of December 2026
// has it: these lines, then the header row. A draft needs an action and a category only.
const EBAY_INFO = [
  '#INFO,Version=0.0.2,Template= eBay-draft-listings-template_US,,,,,,,,',
  '#INFO Action and Category ID are required fields. 1) Set Action to Draft 2) Please find the category ID for your listings here: https://pages.ebay.com/sellerinformation/news/categorychanges.html,,,,,,,,,,',
  `"#INFO After you've successfully uploaded your draft from the Seller Hub Reports tab, complete your drafts to active listings here: https://www.ebay.com/sh/lst/drafts",,,,,,,,,,`,
  '#INFO,,,,,,,,,,',
];
const EBAY_CATEGORY = '183454'; // CCG Individual Cards
const EBAY_TITLE_MAX = 80;
const SHORT_CONDITION = { 'Near Mint': 'NM', 'Lightly Played': 'LP', 'Moderately Played': 'MP', 'Heavily Played': 'HP', 'Damaged': 'Damaged' };

const isGraded = (item) => !!item.grader && item.grader !== 'Raw';
const gradeOf = (item) => [item.grader, item.grade].filter(part => part != null && part !== '').join(' ');
const finishOf = (item) => (item.printing === 'Etched' ? 'Foil Etched' : tcgplayerPrinting(item));
const flagsOf = (item) => ['signed', 'altered', 'misprint', 'proxy'].filter(flag => Number(item[flag])).map(flag => flag[0].toUpperCase() + flag.slice(1));

// "Steel Overseer Foil R Magic 2011 M11 214 NM MTG Magic": what buyers search for, in 80
// characters, the card first so that listings sort by it. Too long, it loses the game's name first and then the set's (Magic's set
// code stays). The card's name is cut last, and what the copy is always stays.
const MTG_RARITY = { Common: 'C', Uncommon: 'U', Rare: 'R', Mythic: 'M' };
// A printing's kinds of foil are said of a foil copy only.
const treatmentsOf = (item) => String(item.treatment || '').split(', ')
  .filter(word => word && (!word.endsWith(' Foil') || finishOf(item) !== 'Normal'));

function ebayTitle(item) {
  const mtg = item.game === 'mtg';
  const treatments = treatmentsOf(item);
  const finish = finishOf(item);
  const number = numberOf(item);
  const about = [
    ...treatments.map(word => `(${word})`),
    finish !== 'Normal' && !(finish === 'Foil' && treatments.some(word => word.endsWith(' Foil'))) && finish,
    mtg && MTG_RARITY[item.rarity],
  ];
  const copy = [
    mtg ? [setCodeOf(item).toUpperCase(), number].filter(Boolean).join(' ') : number && `#${number}`,
    item.language && item.language !== 'English' && item.language,
    ...flagsOf(item),
    isGraded(item) ? gradeOf(item) : SHORT_CONDITION[item.condition] || 'NM',
  ];
  const join = (...parts) => parts.flat().filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const name = nameOf(item);
  const ends = mtg ? ['MTG Magic', 'MTG', ''] : [item.game === 'custom' ? '' : games.get(item.game)?.short, ''];
  const fits = [item.set_name, ''].flatMap(set => ends.map(end => join(name, about, set, copy, end)))
    .find(title => title.length <= EBAY_TITLE_MAX);
  const rest = join(about, copy);
  return fits || join(name.slice(0, Math.max(0, EBAY_TITLE_MAX - rest.length - 1)), rest).slice(0, EBAY_TITLE_MAX);
}

// eBay's item specifics, which buyers filter by: a `C:` column each, beside the template's own.
// Several values of one are parted by |.
const EBAY_GAMES = { pokemon: 'Pokémon TCG' };
const CARD_TYPES = ['Creature', 'Land', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Enchantment', 'Artifact'];
function ebaySpecifics(item) {
  const mtg = item.game === 'mtg';
  // A card with two faces is described by its front.
  const front = (text) => String(text ?? '').split('//')[0].trim();
  const [kind, subtypes = ''] = front(item.type_line).split('—');
  const type = CARD_TYPES.find(name => kind.includes(name));
  let colors = [];
  try { colors = JSON.parse(item.types || '[]'); } catch { /* not a list */ }
  const creature = mtg && type === 'Creature';
  const finish = finishOf(item);
  return {
    'C:Game': item.game === 'custom' ? '' : EBAY_GAMES[item.game] || games.get(item.game)?.label || '',
    'C:Set': item.set_name || '',
    'C:Card Name': nameOf(item),
    'C:Card Type': (mtg ? type : item.game === 'pokemon' && item.supertype) || '',
    'C:Rarity': (item.rarity === 'Mythic' ? 'Mythic Rare' : item.rarity) || '',
    'C:Finish': finish === 'Normal' ? 'Regular' : finish,
    'C:Card Number': numberOf(item),
    'C:Language': item.language || 'English',
    'C:Features': treatmentsOf(item).join('|'),
    'C:Manufacturer': mtg ? 'Wizards of the Coast' : '',
    'C:Attribute/MTG:Color': !mtg || type === 'Land' ? '' : colors.join('|') || 'Colorless',
    'C:Creature/Monster Type': creature ? subtypes.trim().split(/\s+/).filter(Boolean).join('|') : '',
    'C:Cost': mtg ? front(item.mana_cost).replace(/[{}]/g, '') : '',
    'C:Attack/Power': creature ? front(item.power) : '',
    'C:Defense/Toughness': creature ? front(item.toughness) : '',
  };
}

const escapeHtml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// The copy's own notes are left out: they are the owner's, and a listing is public.
function ebayDescription(item) {
  return [
    ['Card', nameOf(item)],
    ['Set', item.set_name],
    ['Number', numberOf(item)],
    ['Rarity', item.rarity],
    ['Finish', finishOf(item)],
    ['Treatment', treatmentsOf(item).join(', ')],
    ['Language', item.language || 'English'],
    isGraded(item) ? ['Grade', gradeOf(item)] : ['Condition', item.condition || 'Near Mint'],
    ['Cert number', isGraded(item) && item.cert_number],
    ['Also', flagsOf(item).join(', ')],
  ].filter(([, value]) => value).map(([label, value]) => `<p>${label}: ${escapeHtml(value)}</p>`).join('');
}

// The layouts, by the name the export is asked for. `row` writes one copy; a
// format with a `quantity` column writes identical copies as one line (merge,
// below), summing that column and the `trade` one, and keeping the earliest or
// latest of its date columns and the first copy's `first` ones. `before` is lines that
// go above the header row. `asTemplate` writes the file the way eBay's template is written:
// Windows line ends, and quotes only where a cell needs them. `games` limits an app that holds one game to it.
const EXPORT_FORMATS = {
  // Bindarr's own, one row per copy. The columns after "Added At" came in 1.11,
  // after every older one, so a reader of the older file still finds its columns.
  internal: {
    row: (item) => ({
      'Card ID': item.card_id,
      // csvMappers has always read a Game column; this side never wrote one, so a
      // backup restored every Magic and Lorcana copy as Pokémon.
      'Game': item.game || '',
      'Name': nameOf(item),
      'Set Name': item.set_name || '',
      'Set ID': item.set_id || item.set_code || '',
      'Card Number': numberOf(item),
      'Rarity': item.rarity || '',
      'Quantity': copiesOf(item),
      'Condition': item.condition || 'Near Mint',
      'Printing': item.printing || 'Normal',
      'Language': item.language || 'English',
      // Blank when nothing was recorded, which imports back as blank.
      'Purchase Price': item.purchase_price == null ? '' : item.purchase_price,
      'Market Price': item.price_trend || item.market_price || 0,
      'Location Container': item.location_name || 'Unassigned',
      'Sub-Location Page/Row': item.sub_location_1 || '',
      'Sub-Location Slot/Section': item.sub_location_2 || '',
      'Added At': item.added_at || '',
      // What the owner says this copy is worth (a slab's graded price, a typed
      // value); blank when it is the market's price.
      'Copy Value': item.market_value > 0 ? item.market_value : '',
      'Notes': item.notes || '',
      'For Trade': yes(item.is_trade),
      'Favorite': yes(item.favorite),
      'Grader': item.grader && item.grader !== 'Raw' ? item.grader : '',
      'Grade': item.grade == null ? '' : item.grade,
      'Cert Number': item.cert_number || '',
      'Signed': yes(item.signed),
      'Altered': yes(item.altered),
      'Misprint': yes(item.misprint),
      'Proxy': yes(item.proxy),
      // Semicolons, since a tag's name may hold a comma.
      'Tags': (item.tags || []).join('; '),
      // Which page or row, where the column above gives the name the owner put on it.
      'Page Number': item.compartment_idx ?? '',
    }),
  },
  // TCGplayer's collection export.
  tcgplayer: {
    quantity: 'Quantity',
    row: (item) => ({
      'Quantity': copiesOf(item),
      'Name': nameOf(item),
      'Simple Name': nameOf(item),
      'Set': item.set_name || '',
      'Card Number': numberOf(item),
      'Set Code': setCodeOf(item),
      'Printing': tcgplayerPrinting(item),
      'Condition': item.condition || 'Near Mint',
      'Language': item.language || 'English',
      'Rarity': item.rarity || '',
      'Product ID': item.tcgplayer_product_id || '',
      'SKU': '',
    }),
  },
  // Dragon Shield's export (without its "sep=," line, which only Excel reads).
  dragonshield: {
    quantity: 'Quantity',
    trade: 'Trade Quantity',
    earliest: ['Date Bought'],
    row: (item) => ({
      'Folder Name': item.location_name || 'Unsorted',
      'Quantity': copiesOf(item),
      'Trade Quantity': tradeOf(item),
      'Card Name': nameOf(item),
      'Set Code': setCodeOf(item).toUpperCase(),
      'Set Name': item.set_name || '',
      'Card Number': numberOf(item),
      'Condition': conditionIn('dragonshield', item),
      'Printing': dragonShieldPrinting(item),
      'Language': item.language || 'English',
      'Price Bought': money(item.purchase_price),
      'Date Bought': day(item.added_at),
      'LOW': '',
      'MID': '',
      'MARKET': money(item.market_price),
    }),
  },
  // ManaBox's export: foil is normal/foil/etched, flags true/false. A Magic app,
  // which finds its cards by Scryfall id.
  manabox: {
    games: ['mtg'],
    quantity: 'Quantity',
    row: (item) => ({
      'Name': nameOf(item),
      'Set code': setCodeOf(item).toUpperCase(),
      'Set name': item.set_name || '',
      'Collector number': numberOf(item),
      'Foil': item.printing === 'Etched' ? 'etched' : (isFoil(item) ? 'foil' : 'normal'),
      'Rarity': String(item.rarity || '').toLowerCase(),
      'Quantity': copiesOf(item),
      'ManaBox ID': '',
      'Scryfall ID': scryfallIdOf(item.card_id),
      'Purchase price': money(item.purchase_price),
      'Misprint': Number(item.misprint) ? 'true' : 'false',
      'Altered': Number(item.altered) ? 'true' : 'false',
      'Condition': conditionIn('manabox', item),
      'Language': manaboxLanguage(item.language),
      'Purchase price currency': '',
    }),
  },
  // Moxfield's collection export: Edition is the set code, Foil blank/foil/etched,
  // Alter and Proxy True/False. It has no signed or misprint column.
  moxfield: {
    games: ['mtg'],
    quantity: 'Count',
    trade: 'Tradelist Count',
    latest: ['Last Modified'],
    row: (item) => ({
      'Count': copiesOf(item),
      'Tradelist Count': tradeOf(item),
      'Name': nameOf(item),
      'Edition': setCodeOf(item).toLowerCase(),
      'Condition': conditionIn('moxfield', item),
      'Language': longLanguage(item.language),
      'Foil': item.printing === 'Etched' ? 'etched' : (isFoil(item) ? 'foil' : ''),
      'Tags': (item.tags || []).join(', '),
      'Last Modified': item.added_at ? `${String(item.added_at).slice(0, 19)}.000000` : '',
      'Collector Number': numberOf(item),
      'Alter': trueFalse(item.altered),
      'Proxy': trueFalse(item.proxy),
      'Purchase Price': money(item.purchase_price),
    }),
  },
  // Archidekt's collection export with its default columns: Finish is
  // Normal/Foil/Etched, conditions NM/LP/MP/HP/D. It has no tradelist column.
  archidekt: {
    games: ['mtg'],
    quantity: 'Quantity',
    earliest: ['Date Added'],
    row: (item) => ({
      'Quantity': copiesOf(item),
      'Name': nameOf(item),
      'Finish': item.printing === 'Etched' ? 'Etched' : (isFoil(item) ? 'Foil' : 'Normal'),
      'Condition': conditionIn('archidekt', item),
      'Date Added': day(item.added_at),
      'Language': archidektLanguage(item.language),
      'Purchase Price': money(item.purchase_price),
      'Tags': (item.tags || []).join(', '),
      'Edition Name': item.set_name || '',
      'Edition Code': setCodeOf(item).toLowerCase(),
      'Multiverse Id': '',
      'Scryfall ID': scryfallIdOf(item.card_id),
      'Collector Number': numberOf(item),
    }),
  },
  // Deckbox's inventory export. Edition is the set's name. Deckbox files an etched
  // card as a foil (its import refuses "etched"), keeps a proxy as a condition of
  // its own, and marks a flag with the column's own word, as its Foil column does.
  deckbox: {
    games: ['mtg'],
    quantity: 'Count',
    trade: 'Tradelist Count',
    row: (item) => ({
      'Count': copiesOf(item),
      'Tradelist Count': tradeOf(item),
      'Name': nameOf(item),
      'Edition': item.set_name || '',
      'Edition Code': setCodeOf(item).toLowerCase(),
      'Card Number': numberOf(item),
      'Condition': Number(item.proxy) ? 'Proxy' : conditionIn('deckbox', item),
      'Language': longLanguage(item.language),
      'Foil': isFoil(item) || item.printing === 'Etched' ? 'foil' : '',
      'Signed': Number(item.signed) ? 'signed' : '',
      'Artist Proof': '',
      'Altered Art': Number(item.altered) ? 'altered' : '',
      'Misprint': Number(item.misprint) ? 'misprint' : '',
      'Promo': '',
      'Textless': '',
      'Printing Id': '',
      'Printing Note': '',
      'Tags': (item.tags || []).join(','),
      'My Price': '',
    }),
  },
  // Drafts for eBay. `ask_usd` is the copy's value in dollars (routes/importExport.js),
  // empty where there is none. The SKU names the first copy of the line, so an order can
  // be traced to it. Photos and the grade (Near Mint...) are for the seller to add: eBay
  // wants pictures of the card itself, and its card grades have no column here.
  ebay: {
    before: EBAY_INFO,
    asTemplate: true,
    quantity: 'Quantity',
    first: ['Custom label (SKU)'],
    row: (item) => ({
      'Action(SiteID=US|Country=US|Currency=USD|Version=1193|CC=UTF-8)': 'Draft',
      'Custom label (SKU)': item.entry_id ? `bindarr-${item.entry_id}` : '',
      'Category ID': EBAY_CATEGORY,
      'Title': ebayTitle(item),
      'UPC': '',
      'Price': item.ask_usd > 0 ? money(item.ask_usd) : '',
      'Quantity': copiesOf(item),
      'Item photo URL': '',
      'Condition ID': isGraded(item) ? '2750' : '4000', // eBay's Graded and Ungraded
      'Description': ebayDescription(item),
      'Format': 'FixedPrice',
      ...ebaySpecifics(item),
    }),
  },
};

// Identical copies as one line: rows that agree on every column but the counts and
// the dates are one row, the counts summed, each date the group's earliest (when
// it came in) or latest (when it last changed). Order is each line's first copy.
function mergeCopies(rows, { quantity, trade, earliest = [], latest = [], first = [] }) {
  const counted = new Set([quantity, trade, ...earliest, ...latest, ...first].filter(Boolean));
  const lines = new Map();
  for (const row of rows) {
    const key = JSON.stringify(Object.entries(row).filter(([column]) => !counted.has(column)));
    const line = lines.get(key);
    if (!line) {
      lines.set(key, { ...row });
      continue;
    }
    line[quantity] = Number(line[quantity]) + Number(row[quantity]);
    if (trade) line[trade] = Number(line[trade]) + Number(row[trade]);
    for (const column of earliest) if (row[column] && (!line[column] || row[column] < line[column])) line[column] = row[column];
    for (const column of latest) if (row[column] && row[column] > (line[column] || '')) line[column] = row[column];
  }
  return [...lines.values()];
}

// A spreadsheet reads a cell that starts with = + - @ (or a tab or carriage
// return, which some strip first) as a formula, and a formula can fetch URLs or
// run commands when the file is opened. Location names, card names and provider
// text all reach these cells, so a text value that starts that way is written
// with a leading apostrophe, which spreadsheets show as plain text. A plain number
// ("-5") is left alone, and csvMappers removes the apostrophe again when the file
// is imported back. OWASP's CSV-injection advice.
const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

function neutralizeCell(value) {
  if (typeof value !== 'string' || !FORMULA_START.test(value) || PLAIN_NUMBER.test(value)) return value;
  return `'${value}`;
}

function generateExportCSV(collectionItems, formatType = 'internal') {
  const formatKey = (formatType || 'internal').toLowerCase();
  const format = EXPORT_FORMATS[formatKey] || EXPORT_FORMATS.internal;
  const items = format.games ? collectionItems.filter(item => format.games.includes(item.game)) : collectionItems;

  const copies = items.map(item => format.row(item));
  const mappedRows = format.quantity ? mergeCopies(copies, format) : copies;
  if (mappedRows.length === 0) return '';

  const headers = Object.keys(mappedRows[0]);
  const csvRows = [...(format.before || []), headers.join(',')];

  for (const row of mappedRows) {
    const values = headers.map(header => {
      const val = row[header] !== undefined && row[header] !== null ? row[header] : '';
      const text = String(neutralizeCell(val));
      return format.asTemplate && !/[",\r\n]/.test(text) ? text : `"${text.replace(/"/g, '""')}"`;
    });
    csvRows.push(values.join(','));
  }

  return format.asTemplate ? `${csvRows.join('\r\n')}\r\n` : csvRows.join('\n');
}

module.exports = {
  EXPORT_FORMATS,
  generateExportCSV,
  mergeCopies,
  neutralizeCell
};
