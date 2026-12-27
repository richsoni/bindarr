import { saveFile } from './saveFile';

// These copies as a file: the spreadsheet the full export in Settings writes, or (`ebay`)
// drafts to upload to eBay.
export async function exportCopies(ids, { showToast, t, ebay = false }) {
  try {
    // eslint-disable-next-line no-restricted-syntax -- the answer is a file
    const res = await fetch(`/api/export${ebay ? '?ecosystem=ebay' : ''}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entry_ids: ids }),
    });
    if (!res.ok) { showToast(t('settings.errExport'), { error: true }); return; }
    await saveFile(await res.blob(), ebay ? 'bindarr_ebay_drafts.csv' : 'bindarr_collection_filtered.csv');
  } catch (err) {
    console.error(err);
    showToast(t('settings.errExport'), { error: true });
  }
}
