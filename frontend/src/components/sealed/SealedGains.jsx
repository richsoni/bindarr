import ProductPicture from './ProductPicture';
import { priceText } from '../../utils/formatPrice';
import { gainsOf, gainsTotal } from '../../utils/sealedView';
import { useApi } from '../../utils/useApi';
import { useFx } from '../../utils/useFx';
import { useT } from '../../utils/i18n';

// The word joiner keeps the sign on the amount's line.
const signed = (amount) => `${amount < 0 ? '−' : '+'}\u2060${priceText(Math.abs(amount))}`;
const percent = (gain, paid) => (gain == null || !(paid > 0) ? null
  : `${gain < 0 ? '−' : '+'}${Math.abs(gain / paid * 100).toFixed(1)}%`);

// What each product you bought has made: what it cost, what you sold out of it, what is
// left. `purchases` are the ones the filters let through, `about` tells two of a name apart.
export default function SealedGains({ purchases, about, onOpen }) {
  const { t } = useT();
  const { fx, currency } = useFx();
  const query = useApi('/api/sealed/gains', null, { deps: [purchases.map(p => `${p.id}:${p.unit_price}:${p.market_value}:${p.opened_count}`).join()] });

  if (query.error) return <p className="home-note">{t('sealed.errGains')}</p>;
  if (!query.data) return <p className="home-note" role="status">{t('common.loading')}</p>;
  const byId = new Map((query.data.gains || []).map(row => [row.id, row]));
  const rows = purchases.filter(p => byId.has(p.id)).map(p => ({ p, ...gainsOf(byId.get(p.id), p, currency, fx) }));
  if (!rows.length) return <p className="home-note">{t('sealed.noFilterMatches')}</p>;
  const total = gainsTotal(rows);

  const amount = (value) => (value == null ? <span className="sealed-unknown" title={t('panel.noPrice')}>?</span> : priceText(value));
  const change = (gain, paid) => (gain == null ? <span className="sealed-unknown">—</span> : (
    <>
      <b className={gain < 0 ? 'home-down' : 'home-up'}>{signed(gain)}</b>
      {percent(gain, paid) && <small>{percent(gain, paid)}</small>}
    </>
  ));
  const cells = (row) => (
    <>
      <td className="sealed-wide">{amount(row.paid)}</td>
      <td className="sealed-wide">{amount(row.proceeds)}<small>×{row.sold}</small></td>
      <td className="sealed-wide">{amount(row.worth)}<small>×{row.left}</small></td>
      <td className="sealed-wide">{change(row.realized, row.paid)}</td>
      <td>{change(row.potential, row.paid)}<small className="sealed-phone">{t('sealed.potential')}</small></td>
    </>
  );
  const phoneLine = (row) => [
    row.paid != null && `${t('sealed.paid')} ${priceText(row.paid)}`,
    `${t('sealed.soldFor')} ${priceText(row.proceeds)}`,
    row.worth != null && `${t('sealed.valueLeft')} ${priceText(row.worth)}`,
    row.realized != null && `${t('sealed.realized')} ${signed(row.realized)}`,
  ].filter(Boolean).join(' · ');

  return (
    <div className="glass-panel sealed-table-box">
      <table className="sealed-table sealed-gains">
        <thead>
          <tr>
            <th scope="col">{t('sealed.colProduct')}</th>
            <th scope="col">{t('sealed.paid')}</th>
            <th scope="col">{t('sealed.soldFor')}</th>
            <th scope="col">{t('sealed.valueLeft')}</th>
            <th scope="col" title={t('sealed.realizedHint')}>{t('sealed.realized')}</th>
            <th scope="col" title={t('sealed.potentialHint')}>{t('sealed.potential')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.p.id}>
              <th scope="row">
                <ProductPicture purchase={row.p} />
                <button type="button" onClick={() => onOpen(row.p)}>
                  <b>{row.p.product_name}</b>
                  {about(row.p) && <small>{about(row.p)}</small>}
                  <small className="sealed-phone">{phoneLine(row)}</small>
                </button>
              </th>
              {cells(row)}
            </tr>
          ))}
          {rows.length > 1 && (
            <tr>
              <th scope="row">
                <span>
                  <b>{t('sealed.total')}</b>
                  {total.unpaid > 0 && <small>{t('sale.realizedNoCost', { count: total.unpaid })}</small>}
                  {total.unvalued > 0 && <small>{t('sealed.valueLeft')}: {t('sealed.unvalued', { count: total.unvalued })}</small>}
                  <small className="sealed-phone">{phoneLine(total)}</small>
                </span>
              </th>
              {cells(total)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
