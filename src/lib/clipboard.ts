import type { KeywordRow } from '../../shared/types';

export const CLIPBOARD_TABLE_HEADERS = ['Keyword', 'Search volume', 'KD', 'CPC (USD)', 'Intent'] as const;

export interface KeywordClipboardTable {
  rows: number;
  text: string;
  html: string;
}

function sanitizeCell(value: string): string {
  return value.replace(/[\t\r\n]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function numberCell(value: number | null | undefined): string {
  return value === null || value === undefined || Number.isNaN(value) ? '' : String(value);
}

function intentCell(value: string | null): string {
  if (!value) return '';
  return sanitizeCell(value.charAt(0).toUpperCase() + value.slice(1));
}

/** Builds a lightweight TSV + HTML table suitable for pasting into spreadsheets and documents. */
export function buildKeywordClipboardTable(rows: KeywordRow[]): KeywordClipboardTable {
  const dataRows = rows.map((row) => [
    sanitizeCell(row.keyword),
    numberCell(row.volume),
    numberCell(row.kd),
    numberCell(row.cpc),
    intentCell(row.intent),
  ]);
  const text = [Array.from(CLIPBOARD_TABLE_HEADERS), ...dataRows]
    .map((cells) => cells.join('\t'))
    .join('\n');
  const head = `<tr>${CLIPBOARD_TABLE_HEADERS.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr>`;
  const body = dataRows
    .map((cells) => `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');
  return {
    rows: dataRows.length,
    text,
    html: `<table><thead>${head}</thead><tbody>${body}</tbody></table>`,
  };
}

/** Copies keywords with search volume, KD, CPC, and intent to the clipboard as a table. */
export async function copyKeywordsTable(rows: KeywordRow[]): Promise<number> {
  if (!rows.length) return 0;
  const table = buildKeywordClipboardTable(rows);

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    if (typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard.write === 'function') {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([table.text], { type: 'text/plain' }),
            'text/html': new Blob([table.html], { type: 'text/html' }),
          }),
        ]);
        return table.rows;
      } catch {
        // Fall back to plain-text clipboard writes when rich clipboard writes are unavailable.
      }
    }
    await navigator.clipboard.writeText(table.text);
    return table.rows;
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = table.text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      if (document.execCommand('copy')) return table.rows;
    } finally {
      document.body.removeChild(textarea);
    }
  }

  throw new Error('Clipboard is not available in this browser.');
}
