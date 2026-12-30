// Search static catalog locally; never transmit user queries or preferences.
export function normalizeSearch(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/×/g,'x').replace(/[^a-z0-9]+/g,' ').trim();
}
export function searchTools(catalog, query, limit = 10) {
  const q = normalizeSearch(query);
  if (!q) return [];
  const words = q.split(' ').filter(Boolean);
  return catalog.map(item => {
    const name = normalizeSearch(item.name);
    const category = normalizeSearch(item.category);
    const description = normalizeSearch(item.description);
    const aliases = normalizeSearch(item.aliases || '');
    const text = [name,category,description,aliases].join(' ');
    if (!words.every(word => text.includes(word))) return null;
    const score = (name===q ? 100 : 0) + (name.startsWith(q) ? 40 : 0) + (name.includes(q) ? 20 : 0) + (aliases.startsWith(q) ? 30 : aliases.includes(q) ? 8 : 0) + words.reduce((n,w)=>n+(name.split(' ').includes(w)?5:0),0);
    return {item,score};
  }).filter(Boolean).sort((a,b)=>b.score-a.score || a.item.name.localeCompare(b.item.name)).slice(0,limit).map(x=>x.item);
}
