import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  buildMappingAnalysis,
  extractBoxKey,
  findAmazonTemplateLayout,
  findSourceHeaderRow,
  inferSourceColumns,
  parseDelimited,
  serializeDelimited,
} from './engine';

describe('Amazon FBA box content converter engine', () => {
  it('extracts the carton sequence from Amazon shipment-specific box identifiers', () => {
    expect(extractBoxKey('FBA2HCHGWKU000004 - Unit Quantity')).toBe('4');
    expect(extractBoxKey('FBA2HCHGWKU001 - Unit Quantity')).toBe('1');
  });

  it('parses quoted CSV fields and embedded commas', () => {
    expect(parseDelimited('SKU,Carton,Qty,Title\r\nA-1,Box 1,4,"Widget, large"\r\n', ',')).toEqual([
      ['SKU', 'Carton', 'Qty', 'Title'],
      ['A-1', 'Box 1', '4', 'Widget, large'],
    ]);
  });

  it('quotes tabs, quotes and line breaks when exporting TSV', () => {
    expect(serializeDelimited([['A-1', 'Box\t1', 'Widget "Large"']], '\t')).toBe('A-1\t"Box\t1"\t"Widget ""Large"""');
  });

  it('detects supplier columns and a header row below a title', () => {
    const rows = [
      ['Supplier packing list'],
      ['Supplier SKU', 'Carton No.', 'Units Packed', 'Expiry Date'],
      ['A-1', 'Carton 01', 4, '2027-01-31'],
    ];
    const headerRow = findSourceHeaderRow(rows);
    expect(headerRow).toBe(1);
    expect(inferSourceColumns(rows[headerRow])).toEqual({
      sku: 0,
      box: 1,
      quantity: 2,
      expirationDate: 3,
    });
  });

  it('detects shipment-specific Amazon box quantity columns', () => {
    const rows = [
      ['Shipment ID', 'FBA123'],
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Unit Quantity', 'FBA123U000001 Expiration Date', 'FBA123U000002 - Unit Quantity'],
      ['A-1', 10, '', 'Not Needed', ''],
    ];
    const layout = findAmazonTemplateLayout(rows);
    expect(layout).not.toBeNull();
    expect(layout?.headerRowIndex).toBe(1);
    expect(layout?.skuColumns[0]).toEqual({ index: 0, label: 'Merchant SKU' });
    expect(layout?.shippedColumnIndex).toBe(1);
    expect(layout?.boxColumns.map((box) => box.key)).toEqual(['1', '2']);
    expect(layout?.boxColumns[0].expirationColumnIndex).toBe(3);
    expect(layout?.quantityBasis).toBe('units');
  });

  it('matches supplier cartons to the Amazon template and checks shipped totals', () => {
    const supplierRows = [
      ['Supplier SKU', 'Carton', 'Qty'],
      ['A-1', 'Carton 1', 4],
      ['A-1', 'Box 2', 6],
    ];
    const targetRows = [
      ['Shipment ID', 'FBA123'],
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Unit Quantity', 'FBA123U000002 - Unit Quantity'],
      ['A-1', 10, '', ''],
    ];
    const layout = findAmazonTemplateLayout(targetRows)!;
    const result = buildMappingAnalysis(
      supplierRows,
      0,
      { sku: 0, box: 1, quantity: 2 },
      targetRows,
      layout,
      0,
    );

    expect(result.canExport).toBe(true);
    expect(result.totalPackedQuantity).toBe(10);
    expect(result.boxes).toEqual(['1', '2']);
    expect(result.assignments.map((item) => [item.boxKey, item.quantity])).toEqual([['1', 4], ['2', 6]]);
  });

  it('does not compare case counts with the shipped unit total', () => {
    const supplierRows = [
      ['SKU', 'Carton', 'Cases'],
      ['A-1', 'Carton 1', 2],
    ];
    const targetRows = [
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Case Quantity'],
      ['A-1', 24, ''],
    ];
    const layout = findAmazonTemplateLayout(targetRows)!;
    const result = buildMappingAnalysis(supplierRows, 0, { sku: 0, box: 1, quantity: 2 }, targetRows, layout, 0);

    expect(layout.quantityBasis).toBe('cases');
    expect(result.canExport).toBe(true);
    expect(result.totalPackedQuantity).toBe(2);
    expect(result.quantityMismatches).toEqual([]);
    expect(result.warnings.join(' ')).toContain('Case Quantity');
  });

  it('validates modern Send to Amazon and official Expected QTY layouts, ignoring unrelated formula-only rows', () => {
    const supplierRows = [
      ['SKU', 'Carton', 'Qty', 'Calculated'],
      ['A-1', 'Carton 1', 4, 'formula result'],
      ['', '', '', '[object Object]'],
    ];
    for (const [expectedHeader, boxHeader] of [['Expected quantity', 'Box 1 quantity'], ['Expected QTY', 'Box 1 - QTY']]) {
      const targetRows = [['SKU', expectedHeader, 'Boxed quantity', boxHeader], ['A-1', 4, '', '']];
      const layout = findAmazonTemplateLayout(targetRows)!;
      const mapping = { sku: 0, box: 1, quantity: 2 };
      const result = buildMappingAnalysis(supplierRows, 0, mapping, targetRows, layout, 0);
      expect(result.canExport).toBe(true);
      expect(result.sourceLines).toBe(1);
      expect(result.totalPackedQuantity).toBe(4);
      const wrong = buildMappingAnalysis(supplierRows, 0, mapping, [targetRows[0], ['A-1', 5, '', '']], layout, 0);
      expect(wrong.canExport).toBe(false);
      expect(wrong.quantityMismatches).toHaveLength(1);
    }
  });

  it('recognizes official Box 1 - Case QTY and compares against Number of Cases, not units', () => {
    const targetRows = [['SKU', 'Expected QTY', 'Units per Case', 'Number of Cases', 'Boxed Case QTY', 'Box 1 - Case QTY'], ['A-1', 24, 12, 2, '', '']];
    const layout = findAmazonTemplateLayout(targetRows)!;
    expect(layout.quantityBasis).toBe('cases');
    expect(layout.caseCountColumnIndex).toBe(3);
    const mapping = { sku: 0, box: 1, quantity: 2 };
    expect(buildMappingAnalysis([['SKU', 'Carton', 'Qty'], ['A-1', 1, 2]], 0, mapping, targetRows, layout, 0).canExport).toBe(true);
    expect(buildMappingAnalysis([['SKU', 'Carton', 'Qty'], ['A-1', 1, 1]], 0, mapping, targetRows, layout, 0).canExport).toBe(false);
  });

  it('round-trips an Amazon shipment template workbook without changing its headers', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Pack list');
    sheet.addRows([
      ['Shipment ID', 'FBA2HCHGWK'],
      ['Merchant SKU', 'Shipped', 'FBA2HCHGWKU001 - Unit Quantity', 'FBA2HCHGWKU001 Expiration Date'],
      ['A-1', 4, '', 'Not Needed'],
    ]);

    const original = await workbook.xlsx.writeBuffer();
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(original);
    const loadedSheet = loaded.getWorksheet('Pack list')!;
    loadedSheet.getRow(3).getCell(3).value = 4;

    const output = await loaded.xlsx.writeBuffer();
    const verified = new ExcelJS.Workbook();
    await verified.xlsx.load(output);
    const verifiedSheet = verified.getWorksheet('Pack list')!;

    expect(verifiedSheet.getRow(2).getCell(1).value).toBe('Merchant SKU');
    expect(verifiedSheet.getRow(3).getCell(3).value).toBe(4);
    expect(verifiedSheet.getRow(3).getCell(4).value).toBe('Not Needed');
  });

  it('blocks export when supplier totals differ from Amazon shipped quantity', () => {
    const supplierRows = [
      ['SKU', 'Box', 'Quantity'],
      ['A-1', 'Box 1', 9],
    ];
    const targetRows = [
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Unit Quantity'],
      ['A-1', 10, ''],
    ];
    const layout = findAmazonTemplateLayout(targetRows)!;
    const result = buildMappingAnalysis(supplierRows, 0, { sku: 0, box: 1, quantity: 2 }, targetRows, layout, 0);

    expect(result.canExport).toBe(false);
    expect(result.quantityMismatches).toEqual([{ sku: 'A-1', expected: 10, actual: 9 }]);
  });

  it('blocks export when an Amazon shipped SKU is missing from the supplier list', () => {
    const supplierRows = [
      ['SKU', 'Box', 'Qty'],
      ['A-1', 'Box 1', 2],
    ];
    const targetRows = [
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Unit Quantity'],
      ['A-1', 2, ''],
      ['B-2', 3, ''],
    ];
    const layout = findAmazonTemplateLayout(targetRows)!;
    const result = buildMappingAnalysis(supplierRows, 0, { sku: 0, box: 1, quantity: 2 }, targetRows, layout, 0);

    expect(result.canExport).toBe(false);
    expect(result.errors.join(' ')).toContain('no supplier packing-list lines were matched');
  });

  it('blocks export for unknown SKUs and non-matching box labels', () => {
    const supplierRows = [
      ['SKU', 'Box', 'Qty'],
      ['MISSING', 'Carton A', 2],
    ];
    const targetRows = [
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Unit Quantity'],
      ['A-1', 2, ''],
    ];
    const layout = findAmazonTemplateLayout(targetRows)!;
    const result = buildMappingAnalysis(supplierRows, 0, { sku: 0, box: 1, quantity: 2 }, targetRows, layout, 0);

    expect(result.canExport).toBe(false);
    expect(result.errors.join(' ')).toContain('needs a number');
  });

  it('refuses to overwrite quantities already present in the Amazon template', () => {
    const supplierRows = [
      ['SKU', 'Box', 'Qty'],
      ['A-1', 'Box 1', 2],
    ];
    const targetRows = [
      ['Merchant SKU', 'Shipped', 'FBA123U000001 - Unit Quantity', 'FBA123U000002 - Unit Quantity'],
      ['A-1', 2, '', 1],
    ];
    const layout = findAmazonTemplateLayout(targetRows)!;
    const result = buildMappingAnalysis(supplierRows, 0, { sku: 0, box: 1, quantity: 2 }, targetRows, layout, 0);

    expect(result.canExport).toBe(false);
    expect(result.errors.join(' ')).toContain('blank template');
  });
});
