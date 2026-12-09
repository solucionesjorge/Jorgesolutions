'use strict';
const stop = new Set(['de','del','la','las','el','los','para','por','con','y','en','un','una']);
function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\b(?:g[\s-]*[cs][\s-]*6|gsc6|s[\s-]*6)\b/g,'gc6')
    .replace(/\b(?:emgrand[\s-]*(?:ec[\s-]*7|718)|ec[\s-]*7)\b/g,'emgrand 718')
    .replace(/\bc[\s-]+k\b/g,'ck').replace(/\bm[\s-]+k\b/g,'mk').replace(/\bf[\s-]+c\b/g,'fc')
    .replace(/[^a-z0-9]+/g,' ').trim();
}
function singular(word) {
  if (word.length > 5 && /(?:ores|ales|ones|ules|eles)$/.test(word)) return word.slice(0,-2);
  if (word.length > 4 && /[aeiou]s$/.test(word)) return word.slice(0,-1);
  return word;
}
function matchesProduct(product, query, brands, categories) {
  const brand = brands.find(b => b.slug === product.brand);
  const model = brand && (brand.models || []).find(m => m.slug === product.model);
  const category = categories.find(c => c.slug === product.category);
  const terms = normalize(query).split(/\s+/).filter(t => t && !stop.has(t)).map(singular);
  const words = normalize([product.name,product.description,product.sku,product.brand,product.model,product.category,brand && brand.name,model && model.name,category && category.name].filter(Boolean).join(' ')).split(/\s+/).map(singular);
  return terms.every(t => words.some(w => w === t || (t.length >= 3 && w.startsWith(t))));
}
module.exports = { matchesProduct, normalize };
