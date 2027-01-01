import { money, num, type Row } from '../../lib/types';

// Same listed rows as the on-screen/printable document. Format prices once to
// match the exact cents a customer sees, not the unrounded input.
export function priceListItems(rows: Row[]) {
  return rows.filter(row => String(row.service ?? '').trim() !== '' && num(row.price) > 0);
}

export function priceListCSVCell(value: unknown): string {
  let text = String(value ?? '');
  // Neutralize spreadsheet formulas, including obscured prefixes and control
  // characters. Quote every field (RFC 4180); double embedded double quotes.
  if (/^[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text)) {
    text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}

export function priceListCSV(values: Record<string, string>, rows: Row[]): string {
  const business = values.salonName || 'Service menu';
  const records = [
    ['Business name', 'Service', 'Duration (min)', 'Price (USD)'],
    ...priceListItems(rows).map(row => [
      business,
      String(row.service),
      row.duration ? String(row.duration) : '',
      money(num(row.price)).replace(/[$,]/g, ''),
    ]),
  ];
  return '\ufeff' + records.map(record => record.map(priceListCSVCell).join(',')).join('\r\n') + '\r\n';
}
