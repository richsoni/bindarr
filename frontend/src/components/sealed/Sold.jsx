import { Suspense, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { percent, signed } from './gainText';
import { priceText } from '../../utils/formatPrice';
import { displayName } from '../../utils/languages';
import { printingLabel } from '../../utils/cardOptions';
import { dayText, soldLines, soldTotal } from '../../utils/sealedView';
import { useApi } from '../../utils/useApi';
import { useT } from '../../utils/i18n';
import { lazyWithReload } from '../../utils/lazyWithReload';

const OpenedCard = lazyWithReload(() => import('../finder/OpenedCard'));

const FIRST = 10;

// What was sold out of a purchase: each card with what was paid for it, what it sold for
// and what that made, then all of them together. A heading sorts by its column, and a card
// opens its panel. Nothing until something was sold.
export default function Sold({ purchase, version, onChanged, showToast, onProposeCard, onViewTrade, nav }) {
  const { t, locale } = useT();
  const query = useApi(`/api/sealed/purchases/${purchase.id}/sales`, null, { deps: [version] });
  const [by, setBy] = useState('date');
  const [all, setAll] = useState(false);
  const [opened, setOpened] = useState(null); // what OpenedCard shows

  if (query.error) return <p className="home-note">{t('sealed.errGains')}</p>;
  if (!query.data?.sales?.length) return null;
  const lines = soldLines(query.data.sales, by);
  const total = soldTotal(lines);
  const { paid } = query.data;
  const realized = paid == null ? null : Math.round((total.got - paid) * 100) / 100;

  const open = ({ card, entries }) => setOpened(entries.length ? { entries } : { card });
  const change = (gain, cost) => (
    <>
      <b className={gain < 0 ? 'home-down' : 'home-up'}>{signed(gain)}</b>
      {percent(gain, cost) && <small>{percent(gain, cost)}</small>}
    </>
  );
  const phoneLine = (line) => [line.cost != null && `${t('sealed.paid')} ${priceText(line.cost)}`, `${t('sealed.soldFor')} ${priceText(line.got)}`].filter(Boolean).join(' · ');
  const heading = (key, label) => (
    <th scope="col" aria-sort={by === key ? 'descending' : undefined}>
      <button type="button" aria-pressed={by === key} onClick={() => setBy(by === key ? 'date' : key)}>{label}{by === key && ' ↓'}</button>
    </th>
  );

  return (
    <section className="glass-panel home-panel sealed-sold">
      <header><h2>{t('sale.itemsSold')}</h2></header>
      <table className="sealed-table sealed-gains">
        <thead>
          <tr>
            <th scope="col">{t('find.col.name')}</th>
            {heading('cost', t('sealed.paid'))}
            {heading('got', t('sealed.soldFor'))}
            {heading('gain', t('table.gain'))}
          </tr>
        </thead>
        <tbody>
          {(all ? lines : lines.slice(0, FIRST)).map((line) => {
            const text = (
              <>
                <b>{line.quantity > 1 ? `${line.quantity}× ` : ''}{displayName(line.card ? { ...line.card, language: line.language || line.card.language } : line)}</b>
                <small>{[dayText(line.sold_at, locale), line.set_name, line.printing && printingLabel(t, line.printing, line.game)].filter(Boolean).join(' · ')}</small>
                <small className="sealed-phone">{phoneLine(line)}</small>
              </>
            );
            return (
              <tr key={line.id}>
                <th scope="row">{line.card || line.entries.length ? <button type="button" onClick={() => open(line)}>{text}</button> : <span>{text}</span>}</th>
                <td className="sealed-wide">{line.cost == null ? <span className="sealed-unknown" title={t('sale.notPaid')}>?</span> : priceText(line.cost)}</td>
                <td className="sealed-wide">{priceText(line.got)}</td>
                <td>{change(line.gain, line.cost)}</td>
              </tr>
            );
          })}
          <tr>
            <th scope="row">
              <span>
                <b>{t('sealed.total')}</b>
                <small>×{total.count}</small>
                {total.unpaid > 0 && <small>{t('sale.realizedNoCost', { count: total.unpaid })}</small>}
                <small className="sealed-phone">{phoneLine(total)}</small>
              </span>
            </th>
            <td className="sealed-wide">{priceText(total.cost)}</td>
            <td className="sealed-wide">{priceText(total.got)}</td>
            <td>{change(total.gain, total.cost)}</td>
          </tr>
        </tbody>
      </table>
      {realized != null && <p className="home-note"><b>{t('sealed.realized')} {signed(realized)}</b> · {t('sealed.realizedHint')}</p>}
      {lines.length > FIRST && (
        <div className="sealed-links">
          <button type="button" className="finder-link" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? t('find.fewer') : t('sealed.allCards', { count: total.count })} <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      {opened && (
        <Suspense fallback={null}>
          <OpenedCard what={opened} onClose={() => setOpened(null)} onChanged={onChanged} showToast={showToast}
            onShowCopy={nav && ((card) => { setOpened(null); nav.showCopy(card); })} onProposeTrade={onProposeCard} onViewTrade={onViewTrade} />
        </Suspense>
      )}
    </section>
  );
}
