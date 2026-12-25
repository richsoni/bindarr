import { X } from 'lucide-react';
import MultiSelectDropdown from '../MultiSelectDropdown';
import { listFilters } from '../../utils/cardFilters';
import { useT } from '../../utils/i18n';

// The Cards page's filters as 1.0 had them: every filter at once, in a panel under the
// bar that stays open while the cards are used. Settings > Look turns it on
// (utils/classicFilters.js). Only the drawing differs from FilterList: the filters and
// their options are listFilters', and what they leave is cardsView.js filterCopies'.
export default function ClassicFilters({ view, set, clear, rows, places, tags, game, on }) {
  const { t } = useT();
  const filters = listFilters(t, { view, rows, places, tags, game });
  const of = (kind) => filters.filter(f => f.kind === kind);

  // A dropdown compares values exactly; the view may hold 3 where an option says '3'.
  const choice = (f) => {
    const options = f.options.map(o => ({ value: String(o.value), label: o.label, raw: o.value }));
    const picked = view[f.key].map(String);
    const put = (values) => set({ [f.key]: values.map(v => options.find(o => o.value === v)?.raw ?? v) });
    return (
      <label key={f.id} className="classic-field">
        <span>{f.label}</span>
        <MultiSelectDropdown label={f.label} allLabel={t('filters.classic.all')} value={picked} onChange={put} options={options} />
      </label>
    );
  };

  const range = (f) => {
    const date = f.type === 'date';
    const input = (key, name) => (
      <input type={date ? 'date' : 'number'} inputMode={date ? undefined : 'decimal'} step={date ? undefined : 'any'} className="input-control"
        value={view[key]} onChange={(e) => set({ [key]: e.target.value })} aria-label={`${f.label}: ${name}`} placeholder={date ? undefined : name} />
    );
    return (
      <div key={f.id} className="classic-field">
        <span>{f.label}</span>
        <div className="classic-range">
          {input(f.min, t(date ? 'filters.classic.from' : 'filters.classic.min'))}
          {input(f.max, t(date ? 'filters.classic.to' : 'filters.classic.max'))}
        </div>
      </div>
    );
  };

  const ticks = of('ticks').flatMap(f => f.ticks);
  const least = of('ticks').map(f => f.least).find(Boolean);

  return (
    <section className="glass-panel classic-filters" aria-label={t('find.filter')}>
      <input type="search" className="input-control classic-words" value={view.searchFilter} onChange={(e) => set({ searchFilter: e.target.value })}
        aria-label={t('filters.wordsLabel')} placeholder={t('filters.wordsLabel')} />
      <div className="classic-grid">
        {of('choice').map(choice)}
        {of('range').map(range)}
        {least && (
          <label className="classic-field">
            <span>{least.label}</span>
            <input type="number" min="1" inputMode="numeric" className="input-control" value={view[least.key]} onChange={(e) => set({ [least.key]: e.target.value })} />
          </label>
        )}
      </div>
      <div className="classic-ticks">
        {ticks.map(x => (
          <label key={x.label} title={x.hint}>
            <input type="checkbox" checked={!!x.on} onChange={(e) => set(x.put(e.target.checked))} /> {x.label}
          </label>
        ))}
        {on > 0 && (
          <button type="button" className="btn btn-secondary classic-clear" onClick={clear}><X size={13} aria-hidden="true" /> {t('common.clearFilters')}</button>
        )}
      </div>
    </section>
  );
}
