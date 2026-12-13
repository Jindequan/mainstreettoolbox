import {
  buildMappingAnalysis,
  cellText,
  findAmazonTemplateLayout,
  findSourceHeaderRow,
  inferSourceColumns,
  parseDelimited,
  serializeDelimited,
  type AmazonTemplateLayout,
  type MappingAnalysis,
  type SheetRow,
  type SourceColumnMapping,
} from '../tools/amazon-fba-box-content-converter/engine';

type FileFormat = 'xlsx' | 'csv' | 'tsv';
type FileRole = 'amazon' | 'supplier';

interface ParsedFile {
  name: string;
  format: FileFormat;
  rows: SheetRow[];
  workbook?: any;
  worksheet?: any;
}

const $ = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error('Missing converter element: ' + id);
  return element as T;
};

const templateInput = $('amazon-template-file') as HTMLInputElement;
const supplierInput = $('supplier-file') as HTMLInputElement;
const templateName = $('amazon-template-name');
const supplierName = $('supplier-file-name');
const uploadStatus = $('upload-status');
const mappingPanel = $('mapping-panel');
const analysisPanel = $('analysis-panel');
const analyzeButton = $('analyze-button') as HTMLButtonElement;
const downloadButton = $('download-button') as HTMLButtonElement;
const resetButton = $('reset-button') as HTMLButtonElement;
const customHelpInline = $('custom-help-inline');

let amazonFile: ParsedFile | null = null;
let supplierFile: ParsedFile | null = null;
let amazonLayout: AmazonTemplateLayout | null = null;
let supplierHeaderRow = -1;
let currentAnalysis: MappingAnalysis | null = null;

function setStatus(message: string, kind: 'info' | 'error' | 'success' = 'info'): void {
  uploadStatus.textContent = message;
  uploadStatus.dataset.kind = kind;
}

function extension(file: File): string {
  return file.name.split('.').pop()?.toLowerCase() ?? '';
}

function worksheetRows(worksheet: any): SheetRow[] {
  const rows: SheetRow[] = [];
  const maxColumns = worksheet.columnCount || 0;
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const values: unknown[] = [];
    for (let columnNumber = 1; columnNumber <= maxColumns; columnNumber += 1) {
      const cell = row.getCell(columnNumber);
      // ExcelJS's text getter throws on merged cells whose master is empty.
      // The value getter safely exposes the original cell value and cached formula result.
      values.push(cellText(cell.value));
    }
    rows.push(values);
  }
  return rows;
}

async function readXlsx(file: File, role: FileRole): Promise<ParsedFile> {
  const module = await import('exceljs');
  const ExcelJS = module.default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  const candidates: Array<{ worksheet: any; rows: SheetRow[]; score: number }> = [];

  for (const worksheet of workbook.worksheets) {
    const rows = worksheetRows(worksheet);
    const isMatch = role === 'amazon'
      ? findAmazonTemplateLayout(rows) !== null
      : findSourceHeaderRow(rows) >= 0;
    if (!isMatch) continue;

    const name = String(worksheet.name ?? '').toLowerCase();
    const score = role === 'amazon'
      ? (name.includes('pack list') ? 8 : 0)
        + (name.includes('box packing') ? 7 : 0)
        + (name.includes('template') ? 5 : 0)
        + (name.includes('box content') ? 3 : 0)
        - (name.includes('example') ? 10 : 0)
        - (name.includes('instruction') || name.includes('definition') ? 20 : 0)
      : (name.includes('packing') ? 5 : 0)
        + (name.includes('data') ? 2 : 0)
        - (name.includes('example') ? 8 : 0);
    candidates.push({ worksheet, rows, score });
  }

  candidates.sort((a, b) => b.score - a.score);
  const selected = candidates[0];
  const selectedWorksheet = selected?.worksheet ?? null;
  const selectedRows = selected?.rows ?? [];
  if (!selectedWorksheet) {
    const roleName = role === 'amazon' ? 'Amazon pack-list template' : 'supplier packing list';
    throw new Error('No worksheet in "' + file.name + '" looks like a ' + roleName + '. Check that the file contains the required column headers.');
  }

  return { name: file.name, format: 'xlsx', rows: selectedRows, workbook, worksheet: selectedWorksheet };
}

async function readDelimitedFile(file: File, fileExtension: string, role: FileRole): Promise<ParsedFile> {
  const contents = await file.text();
  const sample = contents.split(/\r?\n/).slice(0, 20).join('\n');
  const delimiter: '\t' | ',' = role === 'amazon' || fileExtension === 'tsv' || sample.includes('\t')
    ? '\t'
    : ',';
  return {
    name: file.name,
    format: delimiter === ',' ? 'csv' : 'tsv',
    rows: parseDelimited(contents, delimiter),
  };
}
async function readFile(file: File, role: FileRole): Promise<ParsedFile> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('"' + file.name + '" is larger than 10 MB. Split the file and try again.');
  }
  const fileExtension = extension(file);
  if (fileExtension === 'xlsx') return readXlsx(file, role);
  if (role === 'amazon' && !['tsv', 'txt'].includes(fileExtension)) {
    throw new Error('The Amazon template must be an .xlsx, .tsv or tab-delimited .txt file.');
  }
  if (role === 'supplier' && !['csv', 'tsv', 'txt'].includes(fileExtension)) {
    throw new Error('The supplier file must be an .xlsx, .csv, .tsv or tab-delimited .txt file.');
  }
  return readDelimitedFile(file, fileExtension, role);
}

function columnLetter(index: number): string {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

function fillColumnSelect(select: HTMLSelectElement, headers: string[], selectedIndex: number, optional = false): void {
  select.replaceChildren();
  if (optional) {
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'No expiration date column';
    select.append(empty);
  }
  headers.forEach((header, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = columnLetter(index) + ' · ' + (header.trim() || 'Blank column');
    select.append(option);
  });
  if (selectedIndex >= 0) select.value = String(selectedIndex);
  else if (optional) select.value = '';
}

function renderFileNames(): void {
  templateName.textContent = amazonFile ? amazonFile.name + ' · ' + amazonFile.format.toUpperCase() : 'No Amazon template selected';
  supplierName.textContent = supplierFile ? supplierFile.name + ' · ' + supplierFile.format.toUpperCase() : 'No supplier file selected';
}

function prepareMapping(): void {
  if (!amazonFile || !supplierFile) return;
  amazonLayout = findAmazonTemplateLayout(amazonFile.rows);
  supplierHeaderRow = findSourceHeaderRow(supplierFile.rows);
  if (!amazonLayout) throw new Error('The Amazon file does not contain shipment-specific box quantity columns. Download the pack-list template from the shipment in Seller Central.');
  if (supplierHeaderRow < 0) throw new Error('We could not identify SKU, box/carton and quantity columns in the supplier file. Add a header row with those fields and try again.');

  const sourceHeaders = (supplierFile.rows[supplierHeaderRow] ?? []).map(cellText);
  const inferred = inferSourceColumns(sourceHeaders);
  if (!inferred) throw new Error('The supplier file needs SKU, box/carton and quantity columns.');

  fillColumnSelect($('source-sku-column') as HTMLSelectElement, sourceHeaders, inferred.sku);
  fillColumnSelect($('source-box-column') as HTMLSelectElement, sourceHeaders, inferred.box);
  fillColumnSelect($('source-quantity-column') as HTMLSelectElement, sourceHeaders, inferred.quantity);
  fillColumnSelect(
    $('source-expiry-column') as HTMLSelectElement,
    sourceHeaders,
    inferred.expirationDate ?? -1,
    true,
  );

  const targetSelect = $('target-match-column') as HTMLSelectElement;
  targetSelect.replaceChildren();
  amazonLayout.skuColumns.forEach((column) => {
    const option = document.createElement('option');
    option.value = String(column.index);
    option.textContent = column.label;
    targetSelect.append(option);
  });
  const preferredTarget = amazonLayout.skuColumns.find((column) => column.label.toLowerCase() === 'merchant sku')
    ?? amazonLayout.skuColumns.find((column) => column.label.toLowerCase() === 'fnsku')
    ?? amazonLayout.skuColumns[0];
  targetSelect.value = String(preferredTarget.index);

  $('amazon-box-columns').textContent = amazonLayout.boxColumns.map((box) => box.label).join(' · ');
  $('quantity-basis-note').textContent = amazonLayout.quantityBasis === 'cases'
    ? 'This template uses Case Quantity. The supplier Quantity column must contain case counts, not individual units. Case totals are checked when an expected case count is available.'
    : amazonLayout.quantityBasis === 'mixed'
      ? 'This template mixes Unit Quantity and Case Quantity columns. The converter will not export mixed-basis files; complete this template manually or split the shipment.'
      : 'This template uses Unit Quantity. The supplier Quantity column must contain individual unit counts; totals are checked against Amazon’s expected or shipped quantity when available.';
  $('supplier-header-row').textContent = 'Header row ' + (supplierHeaderRow + 1);
  mappingPanel.hidden = false;
  analysisPanel.hidden = true;
  customHelpInline.hidden = true;
  currentAnalysis = null;
  downloadButton.disabled = true;
  setStatus('Both files are ready. Confirm the column matches, then analyze the packing list.', 'success');
}

async function loadSelectedFiles(): Promise<void> {
  const template = templateInput.files?.[0] ?? null;
  const supplier = supplierInput.files?.[0] ?? null;
  amazonFile = null;
  supplierFile = null;
  amazonLayout = null;
  supplierHeaderRow = -1;
  mappingPanel.hidden = true;
  analysisPanel.hidden = true;
  customHelpInline.hidden = true;
  currentAnalysis = null;
  downloadButton.disabled = true;
  renderFileNames();

  if (!template || !supplier) {
    setStatus('Choose both files to start: your Amazon shipment template and the supplier packing list.');
    return;
  }

  analyzeButton.disabled = true;
  setStatus('Reading both files locally in your browser. Large workbooks may take a moment.');
  try {
    [amazonFile, supplierFile] = await Promise.all([
      readFile(template, 'amazon'),
      readFile(supplier, 'supplier'),
    ]);
    renderFileNames();
    prepareMapping();
    track('fba_converter_files_ready', {
      amazon_template_format: amazonFile.format,
      supplier_file_format: supplierFile.format,
    });
  } catch (error) {
    amazonFile = null;
    supplierFile = null;
    templateInput.value = '';
    supplierInput.value = '';
    renderFileNames();
    setStatus(error instanceof Error ? error.message : 'We could not read one of the files.', 'error');
  } finally {
    analyzeButton.disabled = false;
  }
}

function renderList(element: HTMLElement, items: string[], emptyMessage: string): void {
  element.replaceChildren();
  if (items.length === 0) {
    const item = document.createElement('li');
    item.textContent = emptyMessage;
    element.append(item);
    return;
  }
  for (const message of items) {
    const item = document.createElement('li');
    item.textContent = message;
    element.append(item);
  }
}

function renderAnalysis(analysis: MappingAnalysis): void {
  currentAnalysis = analysis;
  $('metric-lines').textContent = String(analysis.sourceLines);
  $('metric-matched').textContent = String(analysis.matchedSkus.length);
  $('metric-boxes').textContent = String(analysis.boxes.length);
  $('metric-units').textContent = analysis.totalPackedQuantity.toLocaleString('en-US');

  renderList($('analysis-errors'), analysis.errors, 'No blocking issues found.');
  renderList($('analysis-warnings'), analysis.warnings, 'No additional checks needed.');
  $('analysis-errors-wrap').hidden = analysis.errors.length === 0;
  $('analysis-warnings-wrap').hidden = analysis.warnings.length === 0;

  const previewBody = $('analysis-preview-body');
  previewBody.replaceChildren();
  for (const assignment of analysis.assignments.slice(0, 12)) {
    const row = document.createElement('tr');
    const values = [
      assignment.sku,
      assignment.boxLabel,
      assignment.quantity.toLocaleString('en-US'),
      assignment.expirationDate ?? '—',
    ];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    previewBody.append(row);
  }
  $('preview-more').hidden = analysis.assignments.length <= 12;
  $('preview-more').textContent = analysis.assignments.length > 12
    ? 'Showing 12 of ' + analysis.assignments.length + ' box/SKU lines.'
    : '';

  const resultHeading = $('analysis-heading');
  const resultCopy = $('analysis-copy');
  if (analysis.canExport) {
    resultHeading.textContent = 'Your pack list is ready to export.';
    const totalCheck = amazonLayout?.quantityBasis === 'units' && amazonLayout.shippedColumnIndex !== null
      ? 'Unit quantities match Amazon’s Shipped totals.'
      : amazonLayout?.quantityBasis === 'cases'
        ? 'SKU and carton matches passed. Case counts still need to be checked against the case pack sizes.'
        : 'SKU and carton matches passed. Review the totals manually before uploading.';
    resultCopy.textContent = 'All supplier SKUs matched. ' + totalCheck + ' No existing box quantities will be overwritten.';
    setStatus('Checks passed. Download the completed Amazon template when you are ready.', 'success');
  } else {
    resultHeading.textContent = 'A few checks need your attention.';
    resultCopy.textContent = 'We will not generate a partially matched file. Fix the issues below, then analyze again.';
    setStatus('The converter found issues. Review the report before exporting.', 'error');
  }
  downloadButton.disabled = !analysis.canExport;
  analysisPanel.hidden = false;
}

function analyzeFiles(): void {
  if (!amazonFile || !supplierFile || !amazonLayout || supplierHeaderRow < 0) {
    setStatus('Upload both files before analyzing.', 'error');
    return;
  }
  try {
    const mapping: SourceColumnMapping = {
      sku: Number(($('source-sku-column') as HTMLSelectElement).value),
      box: Number(($('source-box-column') as HTMLSelectElement).value),
      quantity: Number(($('source-quantity-column') as HTMLSelectElement).value),
    };
    const expiryColumn = ($('source-expiry-column') as HTMLSelectElement).value;
    if (expiryColumn !== '') mapping.expirationDate = Number(expiryColumn);

    const targetMatchColumn = Number(($('target-match-column') as HTMLSelectElement).value);
    const analysis = buildMappingAnalysis(
      supplierFile.rows,
      supplierHeaderRow,
      mapping,
      amazonFile.rows,
      amazonLayout,
      targetMatchColumn,
    );
    renderAnalysis(analysis);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'The files could not be analyzed.', 'error');
  }
}

function excelDate(value: string): Date | string {
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const us = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (us) {
    const year = Number(us[3]) < 100 ? 2000 + Number(us[3]) : Number(us[3]);
    return new Date(year, Number(us[1]) - 1, Number(us[2]));
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeStem(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'amazon-fba-pack-list';
}

async function exportCompletedTemplate(): Promise<void> {
  if (!amazonFile || !amazonLayout || !currentAnalysis?.canExport) return;
  downloadButton.disabled = true;
  setStatus('Preparing your completed file…');
  try {
    if (amazonFile.format === 'xlsx') {
      for (const assignment of currentAnalysis.assignments) {
        const row = amazonFile.worksheet.getRow(assignment.targetRowIndex + 1);
        row.getCell(assignment.quantityColumnIndex + 1).value = assignment.quantity;
        if (assignment.expirationColumnIndex !== undefined && assignment.expirationDate) {
          row.getCell(assignment.expirationColumnIndex + 1).value = excelDate(assignment.expirationDate);
        }
      }
      amazonFile.workbook.calcProperties.fullCalcOnLoad = true;
      const buffer = await amazonFile.workbook.xlsx.writeBuffer();
      downloadBlob(
        new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        safeStem(amazonFile.name) + '-completed.xlsx',
      );
    } else {
      const outputRows = amazonFile.rows.map((row) => [...row]);
      for (const assignment of currentAnalysis.assignments) {
        outputRows[assignment.targetRowIndex][assignment.quantityColumnIndex] = String(assignment.quantity);
        if (assignment.expirationColumnIndex !== undefined && assignment.expirationDate) {
          outputRows[assignment.targetRowIndex][assignment.expirationColumnIndex] = assignment.expirationDate;
        }
      }
      const output = serializeDelimited(outputRows, '\t');
      downloadBlob(
        new Blob([output], { type: 'text/tab-separated-values;charset=utf-8' }),
        safeStem(amazonFile.name) + '-completed.tsv',
      );
    }

    customHelpInline.hidden = false;
    setStatus('Download started. Review the completed file in Excel and verify it in Seller Central before submitting.', 'success');
    track('fba_converter_completed', {
      template_format: amazonFile.format,
      matched_skus: currentAnalysis.matchedSkus.length,
      box_count: currentAnalysis.boxes.length,
      total_packed_quantity: currentAnalysis.totalPackedQuantity,
    });
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'The completed file could not be generated.', 'error');
  } finally {
    downloadButton.disabled = !currentAnalysis?.canExport;
  }
}

function track(eventName: string, params: Record<string, string | number>): void {
  const gtag = (window as Window & {
    gtag?: (command: string, eventName: string, parameters?: Record<string, string | number>) => void;
  }).gtag;
  gtag?.('event', eventName, params);
}

function reset(): void {
  templateInput.value = '';
  supplierInput.value = '';
  amazonFile = null;
  supplierFile = null;
  amazonLayout = null;
  supplierHeaderRow = -1;
  currentAnalysis = null;
  templateName.textContent = 'No Amazon template selected';
  supplierName.textContent = 'No supplier file selected';
  mappingPanel.hidden = true;
  analysisPanel.hidden = true;
  customHelpInline.hidden = true;
  downloadButton.disabled = true;
  setStatus('Choose both files to start: your Amazon shipment template and the supplier packing list.');
}

templateInput.addEventListener('change', () => void loadSelectedFiles());
supplierInput.addEventListener('change', () => void loadSelectedFiles());
analyzeButton.addEventListener('click', analyzeFiles);
downloadButton.addEventListener('click', () => void exportCompletedTemplate());
resetButton.addEventListener('click', reset);
document.querySelectorAll<HTMLAnchorElement>('.fba-page a[href^="mailto:"]').forEach((anchor) => {
  anchor.addEventListener('click', () => {
    track('fba_custom_service_email_click', { cta_location: anchor.dataset.ctaLocation ?? 'page' });
  });
});
