'use strict';
const stop = new Set(['de','del','la','las','el','los','para','por','con','y','en','un','una']);
function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\b(?:g[\s-]*[cs][\s-]*6|gsc6|s[\s-]*6)\b/g,'gc6')
    .replace(/\b(?:emgrand[\s-]*(?:ec[\s-]*7|718)|ec[\s-]*7)\b/g,'emgrand 718')
    .replace(/\bc[\s-]+k\b/g,'ck').replace(/\bm[\s-]+k\b/g,'mk').replace(/\bf[\s-]+c\b/g,'fc')
    .replace(/[^a-z0-9]+/g,' ').trim();
}
// Familias de búsqueda solicitadas por Soluciones Jorge; no certifican compatibilidad física.
function modelFamily(value) {
  const key = normalize(value).replace(/\s+/g,'');
  if (['mk','gc6'].includes(key)) return 'mk-gc6';
  if (['fc','718','emgrand718','emgrandec718','ec718'].includes(key)) return 'fc-718';
  return key;
}
function isBrakeDrum(product) {
  return /(?:^|\s)(?:tamboras?|tambores?)(?:\s|$)/.test(normalize(product.name));
}
function isGeelyCkOilFilter(product) {
  return product.brand === 'geely' && normalize(product.model).replace(/\s+/g,'') === 'ck'
    && /\bfiltro(?:\s+de)?\s+aceite\b/.test(normalize(product.name));
}
function matchesModel(product, model, brand) {
  if (product.brand === 'geely' && (!brand || brand === 'geely')) {
    const requested = normalize(model).replace(/\s+/g,'');
    const stored = normalize(product.model).replace(/\s+/g,'');
    const requestedFamily = modelFamily(model);
    const productFamily = modelFamily(product.model);
    if (isGeelyCkOilFilter(product) && ['ck','mk','gc6','fc','718','emgrand718','ec718'].includes(requested)) return true;
    if (['mk-gc6','fc-718'].includes(requestedFamily) && productFamily === requestedFamily) {
      // Las tamboras son la excepción: solo aparecen para el modelo al que pertenecen.
      if (requestedFamily === 'mk-gc6' && isBrakeDrum(product) && stored !== requested) return false;
      return true;
    }
  }
  return product.model === model;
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
  const family = product.brand === 'geely' ? modelFamily(product.model) : '';
  const aliases = family === 'mk-gc6' ? 'MK GC6 S6' : family === 'fc-718' ? 'FC Emgrand 718 EC7 EC718' : '';
  const words = normalize([aliases,product.name,product.description,product.sku,product.brand,product.model,product.category,brand && brand.name,model && model.name,category && category.name].filter(Boolean).join(' ')).split(/\s+/).map(singular);
  return terms.every(t => words.some(w => w === t || (t.length >= 3 && w.startsWith(t))));
}
module.exports = { matchesProduct, matchesModel, modelFamily, normalize };
