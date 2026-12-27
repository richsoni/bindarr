// What sets a Magic printing's look apart, in the words sellers use: "Borderless Showcase",
// "Extended Art, Surge Foil". Read from a Scryfall card; '' for an ordinary printing. A
// kind of foil comes after the rest and ends in Foil: a printing can be sold without it.

// Old frames were the only ones until Eighth Edition; on a later card they are a choice.
const EIGHTH_EDITION = '2003-07-28';
const FOILS = {
  stepandcompleat: 'Step-and-Compleat Foil', oilslick: 'Oil Slick Foil', halofoil: 'Halo Foil',
  doublerainbow: 'Double Rainbow Foil', textured: 'Textured Foil', gilded: 'Gilded Foil', neonink: 'Neon Ink Foil',
};
const capital = (word) => word[0].toUpperCase() + word.slice(1);

function treatmentOf(raw) {
  const effects = raw.frame_effects || [];
  const promos = raw.promo_types || [];
  const borderless = raw.border_color === 'borderless';
  // Duskmourn's double exposure cards are sold as its showcase ones.
  const showcase = effects.includes('showcase') || promos.includes('doubleexposure');
  const art = [borderless && 'Borderless', showcase && 'Showcase'].filter(Boolean).join(' ');
  const words = [
    art,
    effects.includes('extendedart') && 'Extended Art',
    ['1993', '1997'].includes(raw.frame) && raw.released_at >= EIGHTH_EDITION && 'Retro Frame',
    !art && raw.full_art && 'Full Art',
    promos.includes('serialized') && 'Serialized',
    promos.includes('prerelease') && 'Prerelease',
    promos.includes('promopack') && 'Promo Pack',
    ...promos.map(type => FOILS[type] || (/^[a-z]+foil$/.test(type) && `${capital(type.slice(0, -4))} Foil`)),
  ];
  return words.filter(Boolean).join(', ');
}

module.exports = { treatmentOf };
