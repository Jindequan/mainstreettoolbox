// 工具页客户端运行时：实时计算 / 标尺与诊断更新 / 行管理 / URL 与草稿持久化
// 规格来源：docs/产品设计-v1.1.md §3.1（15 条交互规格）
import { bySlug } from '../tools';
import type { EngineResult } from '../lib/types';
import { beaconUse } from './stats';
import { isPrivateSnowField, isSnowCostMode, isSnowHandMode, isSnowCustomerQuote, snowCustomerQuoteText, SNOW_COST_FIELDS, SNOW_HAND_FIELDS } from '../tools/snow-removal-pricing-calculator/cost';
import { priceListCSV } from '../tools/service-price-list-builder/csv';

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);

const ESTIMATE_HANDOFF_SLUGS = new Set([
  'air-duct-cleaning-cost-calculator',
  'christmas-light-pricing-calculator',
  'snow-removal-pricing-calculator',
  'construction-cost-estimator',
]);

const DRAFT_STORAGE_KEY = 'mst_estimate_draft_v1';

function parseMidAmount(text: string): number {
  const nums = Array.from(text.matchAll(/\$([0-9,]+(?:\.[0-9]+)?)/g)).map((m) =>
    parseFloat(m[1].replace(/,/g, ''))
  );
  if (!nums.length) return 0;
  if (nums.length === 1) return Math.round(nums[0] * 100) / 100;
  return Math.round(((nums[0] + nums[1]) / 2) * 100) / 100;
}

function bindEstimateHandoff(slug: string, toolName: string, getLatestResult: () => EngineResult, isPrivateQuote: () => boolean, isHandQuote: () => boolean): void {
  const box = document.querySelector<HTMLElement>('[data-estimate-handoff]');
  const btn = document.querySelector<HTMLAnchorElement>('[data-estimate-cta]');
  if (!box || !btn || !ESTIMATE_HANDOFF_SLUGS.has(slug)) return;
  box.hidden = false;

  btn.addEventListener('click', (e) => {
    const res = getLatestResult();
    if ((isPrivateQuote() || isHandQuote()) && res.verdict.level === 'bad') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const unitPrice = parseMidAmount(res.primary.value);
    const detail = isHandQuote() ? snowCustomerQuoteText(res, true) : isPrivateQuote() ? 'Snow removal service · per visit'
      : [res.primary.value, ...(res.secondary ?? []).slice(0, 2).map((s) => `${s.label}: ${s.value}`)].join(' · ');
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const lines = Array.isArray(parsed.lines) ? parsed.lines : [];
      const newLine = {
        id: `q_${Date.now().toString(36)}`,
        desc: isHandQuote() ? 'Hand shoveling' : isPrivateQuote() ? 'Snow removal service' : toolName,
        note: detail,
        qty: 1,
        price: unitPrice,
      };
      const hasMeaningfulLine = lines.some((l: { desc?: string; price?: number }) => (l?.desc && String(l.desc).trim()) || Number(l?.price) > 0);
      parsed.lines = hasMeaningfulLine ? [newLine, ...lines] : [newLine];
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      e.preventDefault();
      const note = box.querySelector('.estimate-handoff-note');
      if (note) note.textContent = 'Could not save the quote. Enable browser storage or copy the price manually.';
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  });
}

// 用户粘性：记录最近使用的工具（去重、上限 6 条），首页 "Jump back in" 消费
try {
  const url = location.pathname;
  const name = (document.querySelector('h1')?.textContent ?? '').trim() || document.title.split('—')[0].trim();
  if (url && name) {
    const raw = localStorage.getItem('mst-recent');
    const list = raw ? (JSON.parse(raw) as { u: string; n: string }[]) : [];
    const next = [{ u: url, n: name }, ...list.filter((x) => x.u !== url)].slice(0, 6);
    localStorage.setItem('mst-recent', JSON.stringify(next));
  }
} catch { /* 隐私模式等 localStorage 不可用：静默 */ }

const bootEl = $('#tool-boot');
if (bootEl) {
  const { slug } = JSON.parse(bootEl.textContent ?? '{}') as { slug: string };
  // 唯一计算来源 = 工具注册表里的 compute（与 SSR 首屏渲染同源，防漂移）
  const tool = bySlug(slug);
  const compute = tool?.compute;
  const params = tool?.params ?? {};
  const form = $<HTMLFormElement>('.tool-form');

  if (compute && form) {

    const collect = (): { values: Record<string, string>; rows: Record<string, string>[] } => {
      const values: Record<string, string> = {};
      document.querySelectorAll<HTMLInputElement>('[data-field]').forEach((el) => {
        values[el.dataset.field!] = el.value;
      });
      const rows: Record<string, string>[] = [];
      document.querySelectorAll<HTMLElement>('[data-rows] [data-row]').forEach((row) => {
        const r: Record<string, string> = {};
        row.querySelectorAll<HTMLInputElement>('[data-col]').forEach((el) => (r[el.dataset.col!] = el.value));
        rows.push(r);
      });
      return { values, rows };
    };

    // —— 渲染 ——
    const iconFor = (lvl: string) => ({ ok: '✓', warn: '!', bad: '✕', info: 'ℹ' }[lvl] ?? 'ℹ');
    const esc = (s: string) => s
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const render = (res: EngineResult) => {
      $('#r-primary')!.textContent = res.primary.value;
      $('#m-primary')!.textContent = res.primary.value;
      const mLabel = $('#m-label');
      if (mLabel) mLabel.textContent = res.primary.label.toLowerCase();

      const sub = $('#r-secondary')!;
      sub.textContent = '';
      (res.secondary ?? []).forEach((s, i) => {
        if (i > 0 && res.primary.label !== 'Hand shoveling quote') sub.appendChild(document.createTextNode(' · '));
        // 与 ToolLayout SSR 一致：每对整体 nowrap，断行只落在对与对之间（防数值孤儿化）
        const span = document.createElement('span');
        span.className = 'rs-pair';
        span.textContent = `${s.label} `;
        const b = document.createElement('b');
        b.textContent = s.value;
        span.appendChild(b);
        sub.appendChild(span);
      });

      if (res.gauge) {
        const g = res.gauge;
        const pctAt = (v: number) => Math.min(100, Math.max(0, ((v - g.min) / (g.max - g.min)) * 100));
        const marker = $('#g-marker');
        if (marker) marker.style.left = `calc(${pctAt(g.value)}% - 2px)`;
        const zone = document.querySelector<HTMLElement>('.zone-ok');
        if (zone && g.healthy) {
          zone.style.left = pctAt(g.healthy[0]) + '%';
          zone.style.width = pctAt(g.healthy[1]) - pctAt(g.healthy[0]) + '%';
        }
      }

      if (res.doc) {
        const doc = res.doc;
        let host = document.getElementById('r-doc');
        if (!host) {
          host = document.createElement('div');
          host.id = 'r-doc';
          host.className = 'doc-block';
          document.getElementById('r-verdict')!.before(host);
        }
        let html = `<div class="doc-title">${esc(doc.title)}</div>`;
        (doc.fields ?? []).forEach((f) => { html += `<div class="doc-f"><span>${esc(f.label)}</span><b>${esc(f.value)}</b></div>`; });
        (doc.rows ?? []).forEach((r) => { html += `<div class="doc-r"><span class="doc-rn">${esc(r.name)}</span>${r.detail ? `<span class="doc-d">${esc(r.detail)}</span>` : ''}<b>${esc(r.value)}</b></div>`; });
        if (doc.total) html += `<div class="doc-t"><span>${esc(doc.total.label)}</span><b>${esc(doc.total.value)}</b></div>`;
        if (doc.footnote) html += `<div class="doc-note">${esc(doc.footnote)}</div>`;
        host.innerHTML = html;
      } else {
        document.getElementById('r-doc')?.remove();
      }

      const v = res.verdict;
      const box = $('#r-verdict')!;
      box.className = `verdict ${v.level}`;
      $('#r-verdict-icon')!.textContent = iconFor(v.level);
      $('#r-verdict-txt')!.textContent = v.text;
    };

    // —— 输入与行 ——
    let timer: ReturnType<typeof setTimeout>;
    let counted = false;
    const recalc = (userTriggered = false) => {
      const { values, rows } = collect();
      const result = compute(values, rows, params);
      render(result);
      if (slug === 'snow-removal-pricing-calculator') {
        const costMode = isSnowCostMode(slug, values);
        const handMode = isSnowHandMode(slug, values);
        const invalid = (costMode || handMode) && result.verdict.level === 'bad';
        document.querySelectorAll<HTMLElement>('[data-field]').forEach((el) => {
          const field = el.closest<HTMLElement>('.field');
          if (field && SNOW_COST_FIELDS.has(el.dataset.field!)) field.hidden = !costMode;
          if (field && SNOW_HAND_FIELDS.has(el.dataset.field!)) field.hidden = !handMode;
          // Preserve market modes' existing size/hour inputs; hide both in own-rate modes.
          if (field && ['size', 'hours'].includes(el.dataset.field!)) field.hidden = costMode || handMode;
        });
        $('.result-card .result-lbl')!.textContent = result.primary.label;
        $('[data-copy-label]')!.textContent = handMode ? 'Copy quote' : costMode ? 'Copy price' : 'Copy link';
        document.body.classList.toggle('snow-hand-quote', handMode);
        $('#r-secondary')?.classList.toggle('snow-cost-private', costMode);
        const cta = document.querySelector<HTMLElement>('[data-estimate-cta]');
        cta?.setAttribute('aria-disabled', String(invalid));
        document.body.classList.toggle('snow-cost-invalid', invalid);
        document.querySelectorAll<HTMLButtonElement>('[data-act="print"], [data-act="email"], [data-act="copy"]').forEach((btn) => {
          btn.disabled = invalid;
        });
      }
      saveDraft();
      // "使用"语义：用户改动输入并得到结果 —— 每会话记一次
      if (userTriggered && !counted && !(isSnowCustomerQuote(slug, values) && result.verdict.level === 'bad')) {
        counted = true;
        beaconUse(slug);
      }
    };
    const debounced = () => {
      clearTimeout(timer);
      timer = setTimeout(() => recalc(true), 150);
    };

    if (slug === 'snow-removal-pricing-calculator') {
      const printStyle = document.createElement('style');
      printStyle.textContent = `
        .snow-hand-quote .result-sub { display:grid; gap:8px; }
        .snow-hand-quote .rs-pair { display:flex; justify-content:space-between; gap:10px; white-space:normal; }
        @media print {
          .snow-cost-private, .snow-cost-invalid .result-card { display:none !important; }
          .snow-hand-quote .industry-hero, .snow-hand-quote .explain,
          .snow-hand-quote .estimate-handoff, .snow-hand-quote .service-prompt,
          .snow-hand-quote .feedback-line, .snow-hand-quote .m-bar { display:none !important; }
          .snow-hand-quote .tool-grid { display:block; }
          .snow-hand-quote .result-card { max-width:100%; }
        }`;
      document.head.appendChild(printStyle);
    }

    form.addEventListener('input', (e) => {
      const t = e.target as HTMLElement;
      const slider = t.closest('input[data-kind="slider"]') as HTMLInputElement | null;
      if (slider) {
        const lbl = document.getElementById('v-' + slider.dataset.field);
        if (lbl) lbl.textContent = slider.value + (slider.dataset.unit ?? '%');
      }
      // Private cost results must never remain visible after a mode change.
      if (slug === 'snow-removal-pricing-calculator' || slug === 'service-price-list-builder') recalc(true);
      else debounced();
    });
    if (slug === 'snow-removal-pricing-calculator') {
      form.addEventListener('change', () => recalc(true));
    }

    const addBtn = $('#add-row');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const list = $('#rows-list');
        const first = list?.querySelector<HTMLElement>('[data-row]');
        if (!list || !first) return;
        const clone = first.cloneNode(true) as HTMLElement;
        clone.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
          i.value = '';
        });
        list.appendChild(clone);
        clone.querySelector<HTMLInputElement>('input')?.focus();
        recalc();
      });
    }
    document.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('[data-remove]') as HTMLElement | null;
      if (btn) {
        const list = $('#rows-list');
        if (list && list.querySelectorAll('[data-row]').length > 1) btn.closest('[data-row]')?.remove();
        recalc();
      }
    });

    // —— 持久化：URL 序列化 + 本地草稿 ——
    const serialize = (): string => {
      const p = new URLSearchParams();
      document.querySelectorAll<HTMLInputElement>('[data-field]').forEach((el) => {
        if (isPrivateSnowField(slug, el.dataset.field!, el.value)) return;
        if (el.value !== '') p.set('f.' + el.dataset.field!, el.value);
      });
      document.querySelectorAll<HTMLElement>('[data-rows] [data-row]').forEach((row, i) => {
        row.querySelectorAll<HTMLInputElement>('[data-col]').forEach((el) => {
          if (el.value !== '') p.set(`r${i}.${el.dataset.col!}`, el.value);
        });
      });
      return p.toString();
    };

    const applyPresetRows = (rows: Record<string, string | number>[]) => {
      const list = $('#rows-list');
      const template = list?.querySelector<HTMLElement>('[data-row]');
      if (!list || !template) return;
      list.innerHTML = '';
      rows.forEach((r) => {
        const clone = template.cloneNode(true) as HTMLElement;
        clone.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
          i.value = r[i.dataset.col!] !== undefined ? String(r[i.dataset.col!]) : '';
        });
        list.appendChild(clone);
      });
    };

    const restore = () => {
      const p = new URLSearchParams(location.search);
      // ?trade=<key>：行业预设切换（SEO 词形承接，keyword-research R3）。意图明确，优先于草稿。
      const trade = p.get('trade');
      const presets = tool.rows?.presets;
      if (trade && presets?.[trade]) {
        applyPresetRows(presets[trade]);
        document.querySelectorAll<HTMLInputElement>('[data-field]').forEach((el) => {
          const key = 'f.' + el.dataset.field!;
          if (p.has(key)) el.value = p.get(key)!;
        });
        return;
      }
      const fromUrl = slug === 'snow-removal-pricing-calculator'
        ? tool.fields.some(field => p.has('f.' + field.id) && !isPrivateSnowField(slug, field.id, p.get('f.' + field.id)!))
        : Array.from(p.keys()).length > 0;
      document.querySelectorAll<HTMLInputElement>('[data-field]').forEach((el) => {
        const key = 'f.' + el.dataset.field!;
        if (p.has(key) && !isPrivateSnowField(slug, el.dataset.field!, p.get(key)!)) el.value = p.get(key)!;
      });
      if (!fromUrl) {
        const draft = localStorage.getItem('mst-draft-' + slug);
        if (!draft) return;
        try {
          const d = JSON.parse(draft) as { values: Record<string, string>; rows: Record<string, string>[] };
          document.querySelectorAll<HTMLInputElement>('[data-field]').forEach((el) => {
            if (d.values[el.dataset.field!] !== undefined) el.value = d.values[el.dataset.field!];
          });
          if (d.rows?.length) applyPresetRows(d.rows);
        } catch { /* 草稿损坏则忽略 */ }
      }
    };

    const saveDraft = () => {
      const { values, rows } = collect();
      try { localStorage.setItem('mst-draft-' + slug, JSON.stringify({ values, rows })); } catch { /* 隐私模式忽略 */ }
    };

    const copyBtn = document.querySelector<HTMLElement>('[data-act="copy"]');
    copyBtn?.addEventListener('click', async () => {
      const { values, rows } = collect();
      const priceOnly = isSnowCustomerQuote(slug, values);
      let text: string;
      if (priceOnly) {
        const result = compute(values, rows, params);
        if (result.verdict.level === 'bad') return;
        text = snowCustomerQuoteText(result, isSnowHandMode(slug, values));
      } else {
        const query = serialize();
        const url = location.pathname + (query ? '?' + query : '');
        history.replaceState(null, '', url);
        text = location.origin + url;
      }
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        window.prompt(priceOnly ? 'Copy this quote' : 'Copy this link', text);
        return;
      }
      const svg = copyBtn.querySelector('svg');
      if (svg) svg.outerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>';
    });

    if (slug === 'service-price-list-builder') {
      const csvBtn = document.querySelector<HTMLButtonElement>('[data-act="price-list-csv"]');
      csvBtn?.addEventListener('click', () => {
        const { values, rows } = collect();
        const url = URL.createObjectURL(new Blob([priceListCSV(values, rows)], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'service-price-list.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      window.addEventListener('beforeprint', () => recalc());
    }

    const emailBtn = document.querySelector<HTMLElement>('[data-act="email"]');
    emailBtn?.addEventListener('click', () => {
      const { values, rows } = collect();
      const res = compute(values, rows, params);
      if (isSnowCustomerQuote(slug, values)) {
        if (res.verdict.level === 'bad') return;
        const body = snowCustomerQuoteText(res, isSnowHandMode(slug, values));
        location.href = `mailto:?subject=${encodeURIComponent('Snow removal quote')}&body=${encodeURIComponent(body)}`;
        return;
      }
      const body = [
        `${document.title}`,
        '',
        `${res.primary.label}: ${res.primary.value}`,
        ...(res.secondary ?? []).map((s) => `${s.label}: ${s.value}`),
        '',
        res.verdict.text,
        '',
        '— Main Street Toolbox (' + location.origin + location.pathname + ')',
      ].join('\n');
      location.href = `mailto:?subject=${encodeURIComponent(document.title)}&body=${encodeURIComponent(body)}`;
    });

    const handoffBtn = document.querySelector<HTMLElement>('[data-act="send-to-estimate"]');
    handoffBtn?.addEventListener('click', () => {
      const { values, rows } = collect();
      const res = compute(values, rows, params);
      if (isSnowCustomerQuote(slug, values) && res.verdict.level === 'bad') return;
      const trade = handoffBtn.dataset.trade || '';
      const rawRange = res.primary.value.split('·')[0].trim();
      const nums = Array.from(rawRange.matchAll(/\$([0-9,]+(?:\.[0-9]+)?)/g))
        .map((m) => parseFloat(m[1].replace(/,/g, '')))
        .filter((n) => Number.isFinite(n) && n > 0);
      const unitPrice = nums.length >= 2 ? Math.round(((nums[0] + nums[1]) / 2) * 100) / 100 : (nums[0] ?? 0);
      const todayIso = new Date().toISOString().slice(0, 10);
      const expDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const draftKey = 'mst_estimate_draft_v1';
      let existing: Record<string, unknown> | null = null;
      try {
        const prev = localStorage.getItem(draftKey);
        if (prev) existing = JSON.parse(prev) as Record<string, unknown>;
      } catch { /* ignore */ }
      const itemDesc = isSnowHandMode(slug, values) ? 'Hand shoveling' : isSnowCostMode(slug, values) ? 'Snow removal service' : `${tool!.name} — ${rawRange}`;
      const itemNote = isSnowHandMode(slug, values) ? snowCustomerQuoteText(res, true) : isSnowCostMode(slug, values) ? 'Snow removal service · per visit'
        : (res.secondary ?? []).slice(0, 2).map((s) => `${s.label}: ${s.value}`).join(' · ');
      const nextDraft = {
        trade,
        biz: (existing?.biz as Record<string, string>) ?? { name: '', phone: '', email: '', address: '', logo: '' },
        client: (existing?.client as Record<string, string>) ?? { name: '', contact: '', address: '' },
        estNo: (existing?.estNo as string) || `EST-${todayIso.replaceAll('-', '')}-01`,
        date: todayIso,
        expires: expDate,
        lines: [{ id: `q-${Date.now().toString(36)}`, desc: itemDesc, note: itemNote, qty: 1, price: unitPrice }],
        discountPct: 0,
        taxPct: 0,
        deposit: 0,
        notes: (existing?.notes as string) || 'Estimate valid for 30 days. Adjust line items to match final job scope.',
        showSignature: true,
      };
      try {
        localStorage.setItem(draftKey, JSON.stringify(nextDraft));
      } catch { /* ignore */ }
      window.location.href = '/estimate-generator/';
    });

    const saveBtn = document.querySelector<HTMLElement>('[data-act="save"]');
    saveBtn?.addEventListener('click', () => {
      saveDraft();
      const label = saveBtn.lastChild!;
      label.textContent = ' Saved ✓';
      setTimeout(() => (label.textContent = ' Save'), 1200);
    });

    const estLink = document.querySelector<HTMLAnchorElement>('#to-estimate-gen');
    estLink?.addEventListener('click', (e) => {
      try {
        const { values, rows } = collect();
        const res = compute(values, rows, params);
        if (isSnowCustomerQuote(slug, values) && res.verdict.level === 'bad') {
          e.preventDefault();
          return;
        }
        const nums = Array.from(res.primary.value.matchAll(/\$([0-9,]+(?:\.[0-9]+)?)/g))
          .map((m) => parseFloat(m[1].replace(/,/g, '')))
          .filter((n) => Number.isFinite(n) && n > 0);
        const midPrice = nums.length
          ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100
          : 0;
        const trade = estLink.dataset.trade || '';
        const existingRaw = localStorage.getItem('mst_estimate_draft_v1');
        const existing = existingRaw ? JSON.parse(existingRaw) : null;
        const newLine = {
          id: 't' + Date.now().toString(36),
          desc: isSnowHandMode(slug, values) ? 'Hand shoveling' : isSnowCostMode(slug, values) ? 'Snow removal service' : tool!.name,
          note: isSnowHandMode(slug, values) ? snowCustomerQuoteText(res, true) : res.primary.value,
          qty: 1,
          price: midPrice,
        };
        const draft = existing && Array.isArray(existing.lines)
          ? { ...existing, trade: trade || existing.trade || '', lines: [newLine, ...existing.lines.filter((x: { desc?: string }) => x?.desc)] }
          : {
              trade,
              biz: { name: '', phone: '', email: '', address: '', logo: '' },
              client: { name: '', contact: '', address: '' },
              estNo: 'EST-' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + '-01',
              date: new Date().toISOString().slice(0, 10),
              expires: '',
              lines: [newLine],
              discountPct: 0,
              taxPct: 0,
              deposit: 0,
              notes: 'Estimate valid for 30 days. Any work outside the items above will be quoted before starting.',
              showSignature: true,
            };
        localStorage.setItem('mst_estimate_draft_v1', JSON.stringify(draft));
      } catch { /* ignore storage restrictions */ }
    });

    // —— 启动 ——
    bindEstimateHandoff(slug, tool?.name ?? document.title, () => {
      const { values, rows } = collect();
      return compute(values, rows, params);
    }, () => isSnowCostMode(slug, collect().values), () => isSnowHandMode(slug, collect().values));
    restore();
    recalc();
  }
}
