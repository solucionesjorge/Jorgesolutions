/* =========================================================================
   home.js — contenido dinámico de la página de inicio.

   Rellena tres bloques a partir de la API pública:
     · #brands-grid       -> /api/brands
     · #categories-grid   -> /api/categories
     · #home-pub-grid     -> /api/publications  (las 3 más recientes)

   Si alguna llamada falla, el bloque correspondiente se oculta en lugar de
   dejar un hueco roto o de tumbar el resto de la página.
   ========================================================================= */
(function () {
  'use strict';

  function photoURL(src, size) {
    return /^\/uploads\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/i.test(src || '') ? src + '?sjw=' + size : src;
  }
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var ARROW = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function refreshReveal() {
    if (typeof window.SJRevealScan === 'function') window.SJRevealScan(document);
  }

  async function getJSON(url) {
    var res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' en ' + url);
    return res.json();
  }

  /* -------------------------- Marcas -------------------------- */
  async function loadBrands() {
    var grid = document.getElementById('brands-grid');
    if (!grid) return;
    try {
      var brands = await getJSON('/api/brands');
      if (!Array.isArray(brands) || !brands.length) { grid.innerHTML = ''; return; }

      grid.innerHTML = brands.map(function (b) {
        var count = (b.models && b.models.length) || 0;
        var sub = count
          ? count + (count === 1 ? ' modelo disponible' : ' modelos disponibles')
          : 'Consulta las piezas disponibles';
        return '<a class="section-card reveal" href="/catalogo.html?brand=' + encodeURIComponent(b.slug) + '">' +
                 '<div class="icon">🚗</div>' +
                 '<h3>' + esc(b.name) + '</h3>' +
                 '<p>' + esc(sub) + '</p>' +
                 '<span class="go">Ver piezas ' + ARROW + '</span>' +
               '</a>';
      }).join('');
      refreshReveal();
    } catch (err) {
      console.error('No se pudieron cargar las marcas:', err);
      grid.innerHTML = '';
    }
  }

  /* ------------------------ Categorías ------------------------ */
  async function loadCategories() {
    var grid = document.getElementById('categories-grid');
    if (!grid) return;
    try {
      var cats = await getJSON('/api/categories');
      if (!Array.isArray(cats) || !cats.length) { grid.innerHTML = ''; return; }

      grid.innerHTML = cats.map(function (c) {
        return '<a class="section-card reveal" href="/catalogo.html?category=' + encodeURIComponent(c.slug) + '">' +
                 '<div class="icon">' + esc(c.icon || '🔧') + '</div>' +
                 '<h3>' + esc(c.name) + '</h3>' +
                 '<p>Piezas de ' + esc((c.name || '').toLowerCase()) + ' para todas las marcas.</p>' +
                 '<span class="go">Ver categoría ' + ARROW + '</span>' +
               '</a>';
      }).join('');
      refreshReveal();
    } catch (err) {
      console.error('No se pudieron cargar las categorías:', err);
      grid.innerHTML = '';
    }
  }

  /* --------------------- Últimas publicaciones --------------------- */
  async function loadPublications() {
    var grid = document.getElementById('home-pub-grid');
    var section = document.getElementById('publicaciones-preview');
    if (!grid) return;
    try {
      var results = await Promise.all([
        getJSON('/api/publications'),
        getJSON('/api/pub-sections').catch(function () { return []; })
      ]);
      var pubs = Array.isArray(results[0]) ? results[0] : [];
      var sections = Array.isArray(results[1]) ? results[1] : [];

      if (!pubs.length) {
        grid.innerHTML = '';
        if (section) section.style.display = 'none';
        return;
      }
      if (section) section.style.display = '';

      var byslug = {};
      sections.forEach(function (s) { byslug[s.slug] = s; });

      grid.innerHTML = pubs.slice(0, 3).map(function (p) {
        var sec = byslug[p.section] || {};
        var media = p.image
          ? '<img src="' + esc(photoURL(p.image, 320)) + '" alt="' + esc(p.title) + '" loading="lazy" decoding="async">'
          : esc(sec.icon || '📰');
        var date = '';
        try { date = new Date(p.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { date = ''; }
        var label = sec.name ? esc(sec.name) + (date ? ' · ' + date : '') : date;
        return '<a class="blog-card reveal" href="/publicaciones.html">' +
                 '<div class="blog-card-media">' + media + '</div>' +
                 '<div class="blog-card-body">' +
                   '<span class="blog-date">' + label + '</span>' +
                   '<h3>' + esc(p.title) + '</h3>' +
                   '<p>' + esc(p.summary || '') + '</p>' +
                   '<span class="blog-readmore">Leer más →</span>' +
                 '</div>' +
               '</a>';
      }).join('');
      refreshReveal();
    } catch (err) {
      console.error('No se pudieron cargar las publicaciones:', err);
      grid.innerHTML = '';
      if (section) section.style.display = 'none';
    }
  }

  async function loadShowcases() {
    var root = document.getElementById('home-showcases');
    if (!root) return;
    try {
      var products = await getJSON('/api/products?inStock=1&sort=newest');
      if (!Array.isArray(products)) return;
      products = products.filter(function(p) { return p.available !== false && p.inStock !== false && !['e12b225e-d09d-4f45-ad37-2ce96ead5217','7eb9d80b-2ff0-4c20-b35a-96bfc8092dbf'].includes(p.id); });
      var count = document.getElementById('home-stock-count');
      if (count) count.textContent = products.length.toLocaleString('es');
      function card(p) {
        var price = p.price == null || p.price === '' ? 'Precio a consultar' : '$' + Number(p.price).toLocaleString('en-US',{maximumFractionDigits:2}) + ' USD';
        var link = '/catalogo.html?brand=' + encodeURIComponent(p.brand || '') + '&q=' + encodeURIComponent(p.sku || p.name || '');
        var msg = 'Hola, me interesa ' + p.name + (p.sku ? ' (' + p.sku + ')' : '') + '. ¿Está disponible?';
        var wa = typeof window.SJ_WHATSAPP_LINK === 'function' ? window.SJ_WHATSAPP_LINK(msg) : 'https://wa.me/5352467279?text=' + encodeURIComponent(msg);
        return '<article class="product-card"><a class="product-media" href="' + esc(link) + '">' + (p.image ? '<img src="' + esc(photoURL(p.image, 480)) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '<span class="ph">🔧</span>') + '<span class="product-tag">Disponible</span></a><div class="product-body"><h4>' + esc(p.name) + '</h4><div class="product-sku">' + esc([p.brand,p.model].filter(Boolean).join(' ').toUpperCase()) + '</div><div class="product-price">' + esc(price) + '</div><div class="product-actions"><a class="btn btn-outline" href="' + esc(link) + '">Ver pieza</a><a class="btn btn-primary" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">Consultar</a></div></div></article>';
      }
      var groups = [];
      function section(title, list, subtitle) {
        if (!list.length) return '';
        var index = groups.push(list) - 1;
        return '<section class="sections" style="padding-top:24px;padding-bottom:24px"><div class="container"><div class="section-head"><h2 class="section-title">' + esc(title) + '</h2><p class="section-sub" style="margin:auto">' + esc(subtitle) + '</p></div><div data-sj-group="' + index + '" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:16px">' + list.slice(0,12).map(card).join('') + '</div>' + (list.length > 12 ? '<button class="btn btn-outline sj-more-pieces" data-sj-more="' + index + '" type="button">Mostrar más piezas (' + (list.length - 12) + ' restantes)</button>' : '') + '<div style="text-align:center;margin-top:20px"><a href="/catalogo.html" class="btn btn-navy">Ver catálogo completo →</a></div></div></section>';
      }
      root.innerHTML = section('🔥 Los más vendidos',products.filter(function(p){return p.bestSeller === true;}),'Selección de nuestro equipo según las ventas de la tienda.') + section('🆕 Últimas piezas incorporadas',products,'Descubre las últimas novedades de nuestro catálogo.') + section('🏷️ Ofertas de la semana',products.filter(function(p){return p.weeklyOffer === true;}),'Promociones seleccionadas por Soluciones Jorge.');
      root.querySelectorAll('[data-sj-more]').forEach(function(btn) {
        var index = Number(btn.dataset.sjMore), offset = 12, list = groups[index];
        var grid = root.querySelector('[data-sj-group="' + index + '"]');
        btn.addEventListener('click', function() {
          grid.insertAdjacentHTML('beforeend', list.slice(offset, offset + 12).map(card).join(''));
          offset += 12;
          if (offset >= list.length) btn.remove();
          else btn.textContent = 'Mostrar más piezas (' + (list.length - offset) + ' restantes)';
        });
      });
    } catch(err) { console.error('No se pudieron cargar las novedades',err); }
  }
  async function loadModels() {
    var root = document.getElementById('home-models');
    if (!root) return;
    try {
      var brands = await getJSON('/api/brands');
      if (!Array.isArray(brands)) return;
      root.innerHTML = brands.flatMap(function(b) {
        return (b.models || []).map(function(m) {
          var label = b.slug === 'geely' && m.slug === 'emgrand-718' ? '718' : m.name;
          var photos = {'ck':'https://repairsadvisor.com/media/catalog/category/final-car/Geely-CK.jpg','gc6':'https://ymimg1.b8cdn.com/uploads/car_model/11406/logo/2018_Geely_GC6.jpg','mk':'https://s.auto.drom.ru/i24198/c/photos/fullsize/geely/mk/geely_mk_558741.jpg','fc':'https://static-data2.manualslib.com/product-images/cc4/1138389/geely-fc-automobile.jpg','emgrand-718':'https://servicemanuals.info/171-large_default/geely-emgrand-ec718-ec718rv-ec715-ec715rv-repair-service-and-maintenance-manual.jpg'};
          var photo = b.slug === 'geely' && photos[m.slug];
          var family = b.slug === 'geely' && (['mk','gc6'].includes(m.slug) ? 'Catálogo MK / GC6' : ['fc','emgrand-718'].includes(m.slug) ? 'Catálogo 718 / FC' : '');
          return '<a class="sj-model-card" href="/catalogo.html?brand=' + encodeURIComponent(b.slug) + '&model=' + encodeURIComponent(m.slug) + '"><span class="sj-model-maker">' + esc(b.name) + '</span>' + (photo ? '<img class="sj-model-photo" src="' + esc(photo) + '" alt="' + esc(b.name + ' ' + label) + '" loading="lazy" decoding="async" width="320" height="180" referrerpolicy="no-referrer">' : '') + '<strong>' + esc(label) + '</strong>' + (family ? '<small>' + esc(family) + '</small>' : '') + '<span class="sj-model-action">Ver repuestos →</span></a>';
        });
      }).join('');
      root.querySelectorAll('.sj-model-photo').forEach(function(img){img.addEventListener('error',function(){img.hidden=true;});if(img.complete && !img.naturalWidth)img.hidden=true;});
    } catch(err) { console.error('No se pudieron cargar los modelos',err); }
  }
  loadModels();
  loadShowcases();
  loadBrands();
  loadCategories();
  loadPublications();
})();
