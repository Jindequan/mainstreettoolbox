export type SheetRow = unknown[];

export interface SourceColumnMapping {
  sku: number;
  box: number;
  quantity: number;
  expirationDate?: number;
}

export interface BoxQuantityColumn {
  key: string;
  label: string;
  quantityColumnIndex: number;
  basis: 'units' | 'cases';
  expirationColumnIndex?: number;
}

export interface AmazonTemplateLayout {
  headerRowIndex: number;
  skuColumns: Array<{ index: number; label: string }>;
  shippedColumnIndex: number | null;
  caseCountColumnIndex: number | null;
  quantityBasis: 'units' | 'cases' | 'mixed';
  boxColumns: BoxQuantityColumn[];
}

export interface QuantityAssignment {
  targetRowIndex: number;
  sku: string;
  boxKey: string;
  boxLabel: string;
  quantityColumnIndex: number;
  quantity: number;
  expirationColumnIndex?: number;
  expirationDate?: string;
}

export interface QuantityMismatch {
  sku: string;
  expected: number;
  actual: number;
}

export interface MappingAnalysis {
  sourceLines: number;
  matchedSkus: string[];
  unmatchedSkus: string[];
  boxes: string[];
  totalPackedQuantity: number;
  assignments: QuantityAssignment[];
  quantityMismatches: QuantityMismatch[];
  errors: string[];
  warnings: string[];
  canExport: boolean;
}

const SKU_HEADERS = [
  'merchant sku', 'seller sku', 'supplier sku', 'sku', 'product sku', 'item sku',
  'fnsku', 'asin', 'item code', 'product code', 'part number',
];
const BOX_HEADERS = [
  'box', 'box number', 'box no', 'box #', 'carton', 'carton number',
  'carton no', 'carton id', 'carton #', 'case', 'case number', 'case no',
  'package', 'package number', 'package no',
];
const QUANTITY_HEADERS = [
  'quantity', 'qty', 'units', 'unit quantity', 'case quantity',
  'pieces', 'pcs', 'cases', 'case qty', 'shipped quantity', 'pack qty', 'units packed',
];

export function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    const cell = value as { text?: unknown; richText?: Array<{ text?: unknown }>; result?: unknown };
    if (typeof cell.text === 'string') return cell.text.trim();
    if (Array.isArray(cell.richText)) return cell.richText.map((part) => String(part.text ?? '')).join('').trim();
    if (cell.result !== undefined && cell.result !== null) return cellText(cell.result);
  }
  return String(value).trim();
}

export function normalizeHeader(value: unknown): string {
  return cellText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_\-./:#()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSku(value: unknown): string {
  return cellText(value).toUpperCase().replace(/\s+/g, '');
}

export function extractBoxKey(value: unknown): string | null {
  const raw = cellText(value).toUpperCase();
  if (!raw) return null;
  const shipmentBox = raw.match(/U0*(\d{1,6})(?!\d)/);
  if (shipmentBox) return String(Number(shipmentBox[1]));
  const labelledBox = raw.match(/\b(?:BOX|CARTON|CASE|CTN|PACKAGE)\s*#?\s*[-_ ]*0*(\d+)\b/);
  if (labelledBox) return String(Number(labelledBox[1]));
  const plainNumber = raw.match(/^\s*0*(\d+)\s*$/);
  if (plainNumber) return String(Number(plainNumber[1]));
  return null;
}

function findAliasIndex(headers: unknown[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const index = normalized.findIndex((header) => header === alias || header.startsWith(alias + ' ') || header.endsWith(' ' + alias));
    if (index >= 0) return index;
  }
  return -1;
}

export function inferSourceColumns(headers: unknown[]): SourceColumnMapping | null {
  const sku = findAliasIndex(headers, SKU_HEADERS);
  const box = findAliasIndex(headers, BOX_HEADERS);
  const quantity = findAliasIndex(headers, QUANTITY_HEADERS);
  if (sku < 0 || box < 0 || quantity < 0) return null;
  const expirationDate = findAliasIndex(headers, ['expiration date', 'expiry date', 'best before', 'use by']);
  return {
    sku,
    box,
    quantity,
    ...(expirationDate >= 0 ? { expirationDate } : {}),
  };
}

export function findSourceHeaderRow(rows: SheetRow[]): number {
  const limit = Math.min(rows.length, 30);
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    if (inferSourceColumns(rows[rowIndex] ?? [])) return rowIndex;
  }
  return -1;
}

function boxKeyFromHeader(header: string, fallback: number): string {
  return extractBoxKey(header) ?? String(fallback);
}

export function findAmazonTemplateLayout(rows: SheetRow[]): AmazonTemplateLayout | null {
  const limit = Math.min(rows.length, 50);
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    const headers = (rows[rowIndex] ?? []).map(cellText);
    const skuColumns = headers
      .map((label, index) => ({ label, index, normalized: normalizeHeader(label) }))
      .filter(({ normalized }) => ['merchant sku', 'seller sku', 'sku', 'fnsku', 'asin'].includes(normalized))
      .map(({ label, index }) => ({ label, index }));

    const boxColumns: BoxQuantityColumn[] = [];
    headers.forEach((label, index) => {
      const normalized = normalizeHeader(label);
      const key = extractBoxKey(label);
      const isQuantity = /\b(?:unit|case) (?:qty|quantity)\b/.test(normalized)
        || /\bbox \d+ (?:qty|quantity)\b/.test(normalized);
      if (!isQuantity || !key) return;
      const expirationColumnIndex = headers.findIndex((candidate) => {
        const candidateNormalized = normalizeHeader(candidate);
        return /\b(?:expiration|expiry|exp) date\b/.test(candidateNormalized)
          && extractBoxKey(candidate) === key;
      });
      boxColumns.push({
        key,
        label: label || `Box ${key}`,
        quantityColumnIndex: index,
        basis: /\bcase (?:qty|quantity)\b/.test(normalized) ? 'cases' : 'units',
        ...(expirationColumnIndex >= 0 ? { expirationColumnIndex } : {}),
      });
    });

    if (skuColumns.length === 0 || boxColumns.length === 0) continue;
    const shippedColumnIndex = headers.findIndex((header) => {
      const normalized = normalizeHeader(header);
      return ['shipped', 'shipped qty', 'quantity shipped', 'total shipped', 'expected qty', 'expected quantity'].includes(normalized);
    });
    const caseCountColumnIndex = headers.findIndex((header) => ['number of cases', 'expected cases', 'expected case qty', 'expected case quantity'].includes(normalizeHeader(header)));
    const quantityBases = new Set(boxColumns.map((column) => column.basis));
    return {
      headerRowIndex: rowIndex,
      skuColumns,
      shippedColumnIndex: shippedColumnIndex >= 0 ? shippedColumnIndex : null,
      caseCountColumnIndex: caseCountColumnIndex >= 0 ? caseCountColumnIndex : null,
      quantityBasis: quantityBases.size > 1 ? 'mixed' : boxColumns[0].basis,
      boxColumns,
    };
  }
  return null;
}

function positiveInteger(value: unknown): number | null {
  const raw = cellText(value).replace(/,/g, '');
  if (!raw) return null;
  const parsed = Number(raw.replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

function isBlankQuantity(value: unknown): boolean {
  const normalized = cellText(value).toLowerCase();
  return normalized === '' || normalized === '0' || normalized === 'not needed' || normalized === 'n/a' || normalized === '-';
}

export function buildMappingAnalysis(
  sourceRows: SheetRow[],
  sourceHeaderRowIndex: number,
  sourceColumns: SourceColumnMapping,
  targetRows: SheetRow[],
  targetLayout: AmazonTemplateLayout,
  targetMatchColumnIndex: number,
): MappingAnalysis {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unmatched = new Set<string>();
  const sourceBoxes = new Set<string>();
  const targetBySku = new Map<string, number[]>();
  const aggregate = new Map<string, QuantityAssignment>();
  const targetStart = targetLayout.headerRowIndex + 1;

  for (let rowIndex = targetStart; rowIndex < targetRows.length; rowIndex += 1) {
    const sku = normalizeSku(targetRows[rowIndex]?.[targetMatchColumnIndex]);
    if (!sku) continue;
    const rows = targetBySku.get(sku) ?? [];
    rows.push(rowIndex);
    targetBySku.set(sku, rows);
  }

  const rowsWithExistingQuantities = new Set<number>();
  let sourceLines = 0;
  for (let rowIndex = sourceHeaderRowIndex + 1; rowIndex < sourceRows.length; rowIndex += 1) {
    const row = sourceRows[rowIndex] ?? [];
    // Ignore preformatted/formula-only rows when all mapped business inputs are empty.
    const inputColumns = [sourceColumns.sku, sourceColumns.box, sourceColumns.quantity, sourceColumns.expirationDate];
    if (!inputColumns.some((column) => column !== undefined && cellText(row[column]) !== '')) continue;
    sourceLines += 1;

    const skuRaw = cellText(row[sourceColumns.sku]);
    const sku = normalizeSku(skuRaw);
    const boxRaw = cellText(row[sourceColumns.box]);
    const boxKey = extractBoxKey(boxRaw);
    const quantity = positiveInteger(row[sourceColumns.quantity]);

    if (!sku) {
      errors.push(`Supplier row ${rowIndex + 1}: SKU is empty.`);
      continue;
    }
    if (!boxKey) {
      errors.push(`Supplier row ${rowIndex + 1} (${skuRaw}): box/carton “${boxRaw || 'blank'}” needs a number, such as Box 1 or Carton 2.`);
      continue;
    }
    if (quantity === null) {
      errors.push(`Supplier row ${rowIndex + 1} (${skuRaw}): quantity must be a positive whole number.`);
      continue;
    }

    sourceBoxes.add(boxKey);
    const targetMatches = targetBySku.get(sku) ?? [];
    if (targetMatches.length === 0) {
      unmatched.add(skuRaw);
      continue;
    }
    if (targetMatches.length > 1) {
      errors.push(`Amazon template has more than one row for SKU “${skuRaw}”. Match using a more specific SKU, ASIN or FNSKU column.`);
      continue;
    }

    const boxColumn = targetLayout.boxColumns.find((candidate) => candidate.key === boxKey);
    if (!boxColumn) {
      errors.push(`Supplier carton “${boxRaw}” does not match a box column in the Amazon template.`);
      continue;
    }

    const targetRowIndex = targetMatches[0];
    if (rowsWithExistingQuantities.has(targetRowIndex)) continue;
    const populatedBox = targetLayout.boxColumns.find((candidate) =>
      !isBlankQuantity(targetRows[targetRowIndex]?.[candidate.quantityColumnIndex])
    );
    if (populatedBox) {
      rowsWithExistingQuantities.add(targetRowIndex);
      errors.push(`Amazon template already contains a quantity for SKU “${skuRaw}”, box ${populatedBox.key}. Start with a blank template to avoid mixing or overwriting existing data.`);
      continue;
    }

    const key = `${targetRowIndex}:${boxColumn.quantityColumnIndex}`;
    const current = aggregate.get(key);
    const expiry = sourceColumns.expirationDate === undefined ? '' : cellText(row[sourceColumns.expirationDate]);
    if (current) {
      current.quantity += quantity;
      if (expiry && current.expirationDate && expiry !== current.expirationDate) {
        errors.push(`SKU “${skuRaw}” has multiple expiration dates in box ${boxKey}. Split these into separate Amazon template rows before converting.`);
      } else if (expiry && !current.expirationDate) {
        current.expirationDate = expiry;
      }
    } else {
      aggregate.set(key, {
        targetRowIndex,
        sku: skuRaw,
        boxKey,
        boxLabel: boxColumn.label,
        quantityColumnIndex: boxColumn.quantityColumnIndex,
        quantity,
        ...(boxColumn.expirationColumnIndex !== undefined ? { expirationColumnIndex: boxColumn.expirationColumnIndex } : {}),
        ...(expiry ? { expirationDate: expiry } : {}),
      });
    }

    if (expiry && boxColumn.expirationColumnIndex === undefined) {
      errors.push(`SKU “${skuRaw}” has an expiration date, but the matching Amazon box column has no expiration-date field.`);
    }
  }

  const assignments = [...aggregate.values()].sort((a, b) =>
    a.targetRowIndex - b.targetRowIndex || a.quantityColumnIndex - b.quantityColumnIndex
  );
  const matchedSkus = [...new Set(assignments.map((assignment) => normalizeSku(assignment.sku)))];
  const quantityMismatches: QuantityMismatch[] = [];

  const expectedColumn = targetLayout.quantityBasis === 'cases'
    ? targetLayout.caseCountColumnIndex
    : targetLayout.shippedColumnIndex;
  if (targetLayout.quantityBasis === 'mixed') {
    errors.push('This template mixes Unit Quantity and Case Quantity columns. The converter cannot safely use one supplier quantity field for both units and cases; complete the mixed-basis template manually.');
  } else if (expectedColumn === null) {
    warnings.push(targetLayout.quantityBasis === 'cases'
      ? 'This template uses Case Quantity but has no expected case count. Verify case pack sizes and counts manually.'
      : 'No expected unit quantity column was found in this Amazon template. Check each SKU total before uploading.');
  } else {
    const actualByRow = new Map<number, number>();
    for (const assignment of assignments) {
      actualByRow.set(assignment.targetRowIndex, (actualByRow.get(assignment.targetRowIndex) ?? 0) + assignment.quantity);
    }
    for (const [rowIndex, actual] of actualByRow) {
      const expected = positiveInteger(targetRows[rowIndex]?.[expectedColumn]);
      if (expected === null) {
        errors.push(`SKU “${cellText(targetRows[rowIndex]?.[targetMatchColumnIndex])}” has an invalid expected quantity.`);
      } else if (expected !== actual) {
        quantityMismatches.push({
          sku: cellText(targetRows[rowIndex]?.[targetMatchColumnIndex]),
          expected,
          actual,
        });
      }
    }
  }
  if (targetLayout.shippedColumnIndex !== null) {
    const rowsWithAssignments = new Set(assignments.map((assignment) => assignment.targetRowIndex));
    for (let rowIndex = targetStart; rowIndex < targetRows.length; rowIndex += 1) {
      const sku = cellText(targetRows[rowIndex]?.[targetMatchColumnIndex]);
      const expected = positiveInteger(targetRows[rowIndex]?.[targetLayout.shippedColumnIndex]);
      if (sku && expected !== null && !rowsWithAssignments.has(rowIndex)) {
        errors.push(`SKU “${sku}” has Shipped quantity ${expected}, but no supplier packing-list lines were matched.`);
      }
    }
  }

  for (const sku of unmatched) errors.push(`SKU “${sku}” was not found in the selected Amazon template column.`);
  for (const mismatch of quantityMismatches) {
    errors.push(`SKU “${mismatch.sku}”: supplier cartons total ${mismatch.actual}, but Amazon’s expected quantity is ${mismatch.expected}.`);
  }
  if (sourceLines === 0) errors.push('No supplier packing-list rows were found below the header.');
  if (sourceLines > 0 && assignments.length === 0) errors.push('No supplier lines could be matched to the Amazon template.');

  const totalPackedQuantity = assignments.reduce((sum, assignment) => sum + assignment.quantity, 0);
  return {
    sourceLines,
    matchedSkus,
    unmatchedSkus: [...unmatched],
    boxes: [...sourceBoxes].sort((a, b) => Number(a) - Number(b)),
    totalPackedQuantity,
    assignments,
    quantityMismatches,
    errors,
    warnings,
    canExport: errors.length === 0 && assignments.length > 0,
  };
}

export function parseDelimited(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      row.push(field);
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      field = '';
      if (char === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      field += char;
    }
  }

  row.push(field);
  if (row.some((value) => value !== '')) rows.push(row);
  if (rows.length > 0 && rows[0][0]?.startsWith('\uFEFF')) rows[0][0] = rows[0][0].replace(/^\uFEFF/, '');
  return rows;
}

export function serializeDelimited(rows: SheetRow[], delimiter: '\t'): string {
  return rows.map((row) => row.map((value) => {
    const text = cellText(value);
    return /[\t\r\n"]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(delimiter)).join('\r\n');
}
