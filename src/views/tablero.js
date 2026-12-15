/**
 * Vista Tablero — KPIs, avance por responsable (barras horizontales que entran
 * una por una, de mayor a menor, con barrido hacia la derecha) y semáforo de
 * pérdida de competencia de los contratos sin cerrar.
 */
import * as store from '../js/store.js';
import { href } from '../js/router.js';
import { date, escapeHtml, percent } from '../js/format.js';
import { showResponsible, showStatus } from './consulta.js';

// Estados que se muestran como cifras en la tarjeta "Estados" (cada una abre la consulta filtrada)
const STATUS_KPIS = ['cerrado', 'paralizado', 'en-tramite'];
const STATUS_PLURAL = { cerrado: 'Cerrados', paralizado: 'Paralizados', 'en-tramite': 'En trámite' };

export const title = 'Tablero';

const BAR_STAGGER_MS = 90; // retardo entre barras (escalonado "amplio" de MOTION.md)

// Anillo de progreso (gráfico radial): pista completa + arco del valor, que arranca arriba
const RING_R = 40;
const RING_C = 2 * Math.PI * RING_R;

function ring(value) {
  return `
    <div class="ring" style="--p:${value};--c:${RING_C.toFixed(2)}">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="ring-track" cx="50" cy="50" r="${RING_R}"></circle>
        <circle class="ring-value" cx="50" cy="50" r="${RING_R}" data-value="${value}"></circle>
      </svg>
      <strong class="kpi-value ring-label">${percent(value)}</strong>
    </div>`;
}

// Íconos de los títulos de las tarjetas (trazo, mismo estilo que el menú lateral)
const KPI_ICONS = {
  contratos: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  avance: '<path d="M21 12a9 9 0 1 1-9-9"/><path d="M21 12A9 9 0 0 0 12 3v9z"/>',
  estados: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  vencidos: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3 2 6M19 3l3 3"/>',
};

/** Título con ícono. `short` (opcional): versión corta que se muestra si la tarjeta es angosta. */
function kpiLabel(key, text, short) {
  const title = short
    ? `<span class="kpi-title-long">${text}</span><span class="kpi-title-short" aria-hidden="true">${short}</span>`
    : text;
  return `<span class="kpi-label"><svg class="kpi-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${KPI_ICONS[key]}</svg>${title}</span>`;
}

function kpis() {
  const all = store.contracts();
  const withCard = all.filter((c) => c.tiene_tarjeta).length;
  const count = (s) => all.filter((c) => store.statusOf(c.id) === s).length;
  const overdue = store.openDeadlines().filter((d) => d.nivel === 'vencido').length;
  return `
    <div class="kpi-row">
      <article class="card kpi" data-kpi="contratos">
        ${kpiLabel('contratos', 'Contratos')}
        <div class="kpi-body">
          <strong class="kpi-value">${all.length}</strong>
          <span class="kpi-note">${withCard} con seguimiento</span>
        </div>
      </article>
      <article class="card kpi kpi-has-tip" data-kpi="avance" tabindex="0" aria-describedby="tip-avance">
        ${kpiLabel('avance', 'Avance general')}
        <div class="kpi-body">${ring(store.generalProgress())}</div>
        <div class="tooltip kpi-tip" id="tip-avance" role="tooltip">Promedio de los ${withCard} contratos con seguimiento</div>
      </article>
      <article class="card kpi" data-kpi="estados">
        ${kpiLabel('estados', 'Estados')}
        <div class="kpi-body kpi-split">
          ${STATUS_KPIS.map((s) => `
            <a class="kpi-part" href="${href('consulta')}" data-status-link="${s}"
              aria-label="${count(s)} ${STATUS_PLURAL[s].toLowerCase()}: ver en Consulta">
              <strong class="kpi-value">${count(s)}</strong>
              <span class="kpi-note">${STATUS_PLURAL[s]}</span>
            </a>`).join('')}
        </div>
      </article>
      <article class="card kpi kpi-has-tip" data-kpi="vencidos" tabindex="0" aria-describedby="tip-vencidos">
        ${kpiLabel('vencidos', 'Competencia vencida', 'Vencida')}
        <div class="kpi-body"><strong class="kpi-value">${overdue}</strong></div>
        <div class="tooltip kpi-tip" id="tip-vencidos" role="tooltip">Contratos sin cerrar con la fecha ya pasada</div>
      </article>
    </div>`;
}

function bars() {
  const rows = store.progressByResponsible();
  return `
    <section class="card" aria-labelledby="h-resp">
      <h2 class="section-title" id="h-resp">Avance por responsable</h2>
      <p class="muted hint">Promedio de avance de sus contratos con seguimiento. Un contrato compartido cuenta para cada responsable. Toca un responsable para ver sus contratos.</p>
      <ol class="bars" data-bars style="--stagger:${BAR_STAGGER_MS}ms">
        ${rows.map((r, i) => {
          const tip = `${r.nombre}: ${percent(r.avance)} de avance promedio · ${r.contratos} contrato${r.contratos === 1 ? '' : 's'}, ${r.cerrados} cerrado${r.cerrados === 1 ? '' : 's'}`;
          return `
          <li class="bar-row" data-name="${escapeHtml(r.nombre)}" data-tip="${escapeHtml(tip)}">
            <a class="bar-label bar-link" href="${href('consulta')}" data-resp="${escapeHtml(r.nombre)}"
              aria-label="${escapeHtml(tip)}. Ver sus contratos en Consulta">${escapeHtml(r.nombre)} <small class="muted">(${r.contratos})</small></a>
            <span class="bar-track"><span class="bar" style="--w:${r.avance};--i:${i}" data-value="${r.avance}"></span></span>
            <span class="bar-value">${percent(r.avance)}</span>
          </li>`;
        }).join('')}
      </ol>
      <div class="tooltip" role="tooltip" data-tooltip hidden></div>
    </section>`;
}

function daysText(d) {
  if (d.dias === null) return 'Sin fecha registrada';
  if (d.dias < 0) return `Venció hace ${-d.dias} día${d.dias === -1 ? '' : 's'}`;
  if (d.dias === 0) return 'Vence hoy';
  return `Faltan ${d.dias} día${d.dias === 1 ? '' : 's'}`;
}

// Nivel del semáforo elegido como filtro ('' = todos); se recuerda al volver de una ficha
let levelFilter = '';

function deadlineRows(rows) {
  const shown = levelFilter ? rows.filter((r) => r.nivel === levelFilter) : rows;
  return shown.map((r) => {
          const level = store.DEADLINE_LEVELS.find((l) => l.id === r.nivel);
          return `
          <li>
            <a class="list-link" href="${href('ficha', r.contrato.id)}" data-id="${escapeHtml(r.contrato.id)}" data-level="${r.nivel}">
              <span class="list-main">${escapeHtml(r.contrato.id)}</span>
              <span class="list-sub">${escapeHtml(r.contrato.contratista)}
                <small class="list-meta">${r.dias === null ? '' : `${date(r.contrato.perdida_competencia)} · `}${daysText(r)}</small>
              </span>
              <span class="list-end">
                <span class="level" data-level="${r.nivel}"><span class="level-icon" aria-hidden="true">${level.icono}</span>${level.nombre}</span>
              </span>
            </a>
          </li>`;
  }).join('');
}

function traffic() {
  const rows = store.openDeadlines();
  const counts = Object.fromEntries(store.DEADLINE_LEVELS.map((l) => [l.id, rows.filter((r) => r.nivel === l.id).length]));
  if (levelFilter && !counts[levelFilter]) levelFilter = ''; // el nivel elegido se quedó sin contratos
  return `
    <section class="card" aria-labelledby="h-semaforo">
      <h2 class="section-title" id="h-semaforo">Pérdida de competencia</h2>
      <p class="muted hint">Contratos sin cerrar, del más urgente al menos urgente. Próximo a vencer = ${store.DEADLINE_WARN_DAYS} días o menos. Toca un nivel para filtrar.</p>
      <div class="levels" data-levels role="group" aria-label="Filtrar por nivel">
        ${store.DEADLINE_LEVELS.map((l) => `
          <button type="button" class="level level-filter" data-level="${l.id}" data-level-filter="${l.id}"
            aria-pressed="${levelFilter === l.id}"${counts[l.id] ? '' : ' disabled'}>
            <span class="level-icon" aria-hidden="true">${l.icono}</span>
            ${l.nombre}: <strong data-level-count="${l.id}">${counts[l.id]}</strong>
          </button>`).join('')}
      </div>
      <p class="muted deadline-count"><span data-deadline-shown></span> de ${rows.length} contratos sin cerrar</p>
      <ul class="card list deadline-list" data-deadlines></ul>
    </section>`;
}

function bindLevels(container) {
  const rows = store.openDeadlines();
  const list = container.querySelector('[data-deadlines]');
  const paint = () => {
    list.innerHTML = deadlineRows(rows);
    container.querySelector('[data-deadline-shown]').textContent = list.querySelectorAll('a[data-id]').length;
    container.querySelectorAll('[data-level-filter]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.levelFilter === levelFilter));
    });
  };
  container.querySelector('[data-levels]').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-level-filter]');
    if (!btn || btn.disabled) return;
    levelFilter = levelFilter === btn.dataset.levelFilter ? '' : btn.dataset.levelFilter; // segundo clic quita el filtro
    paint();
  });
  paint();
}

function bindTooltip(container) {
  const tip = container.querySelector('[data-tooltip]');
  const box = tip.parentElement;
  const show = (row, x, y) => {
    tip.textContent = row.dataset.tip;
    tip.hidden = false;
    const b = box.getBoundingClientRect();
    tip.style.left = `${Math.min(x - b.left + 12, b.width - tip.offsetWidth - 8)}px`;
    tip.style.top = `${y - b.top + 16}px`;
  };
  const hide = () => { tip.hidden = true; };
  container.querySelectorAll('.bar-row').forEach((row) => {
    const link = row.querySelector('.bar-link');
    row.addEventListener('mousemove', (e) => show(row, e.clientX, e.clientY));
    row.addEventListener('mouseleave', hide);
    link.addEventListener('focus', () => {
      const r = row.querySelector('.bar-track').getBoundingClientRect();
      show(row, r.left, r.bottom - 8);
    });
    link.addEventListener('blur', hide);
  });
}

/** Clic en un responsable (nombre o cualquier parte de su fila) → Consulta filtrada por él. */
function bindResponsibleLinks(container) {
  container.querySelector('[data-bars]').addEventListener('click', (e) => {
    const row = e.target.closest('.bar-row');
    if (!row) return;
    const link = row.querySelector('.bar-link');
    showResponsible(link.dataset.resp);
    if (e.target.closest('.bar-link')) return; // el enlace navega solo
    e.preventDefault();
    location.hash = link.getAttribute('href');
  });
}

export function render(container) {
  container.innerHTML = `${kpis()}<div class="dash-cols">${bars()}${traffic()}</div>`;
  bindTooltip(container);
  bindLevels(container);
  bindResponsibleLinks(container);
  // Cifras de la tarjeta Estados → Consulta filtrada por ese estado
  container.querySelectorAll('[data-status-link]').forEach((a) => {
    a.addEventListener('click', () => showStatus(a.dataset.statusLink));
  });
  fitShortTitles(container);
  // Animación de entrada solo la primera vez que se pinta el tablero tras cargar la página;
  // al volver desde otra vista (o al repintar por un cambio de datos) todo aparece ya armado
  introObserver?.disconnect();
  const animate = !introDone && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  introDone = true;
  if (animate) {
    intro(container);
  } else {
    container.querySelector('.dash-cols').classList.add('dash-static');
    container.querySelector('.kpi-row').classList.add('dash-static');
    container.querySelector('[data-bars]')?.classList.add('is-in');
    container.querySelector('.ring')?.classList.add('is-in');
  }
}

/*
 * Coreografía de entrada (propuesta aprobada con GIF el 2026-12-15). Tokens de
 * Herramientas/Motion/Motion_Graphics/nucleo/MOTION.md: revelado 420 ms, firma 900 ms (cifras que
 * cuentan), barra 600 ms, escalonado amplio 90 ms (tarjetas, barras), estándar 60 ms (chips),
 * ajustado 40 ms (filas); easing "entrada" (expo.out). Las clases intro-* están en app.css.
 */
const INTRO = {
  reveal: 420, firma: 900, bar: 600,
  amplio: 90, estandar: 60, ajustado: 40,
  kpi0: 250, // las tarjetas KPI entran tras el encabezado
  sec0: 770, // las dos secciones, tras las KPI (kpi0 + 3 × amplio + 250)
  rows: 14, // filas del semáforo con entrada escalonada (el resto aparece con su sección)
};
let introDone = false;
let introObserver = null;

const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));

/** Marca un elemento con una entrada (rise | slide | fade-rise | pop) que arranca a los `delay` ms. */
function enter(el, kind, delay) {
  if (!el) return;
  el.style.setProperty('--d', `${Math.round(delay)}ms`);
  el.classList.add(`intro-${kind}`);
  // Se quita al terminar: el encabezado es fijo y no debe repetir la entrada
  const done = (e) => {
    if (e.target !== el) return; // el evento sube desde los hijos que también animan
    el.removeEventListener('animationend', done);
    el.classList.remove(`intro-${kind}`);
    el.style.removeProperty('--d');
  };
  el.addEventListener('animationend', done);
}

/**
 * Cifra que cuenta desde 0 hasta su texto final, con el mismo formato (decimales y separador).
 * Mientras cuenta, #view lleva aria-busy para que el lector de pantalla no anuncie cada número.
 */
let counting = 0;
function countUp(el, delay, duration) {
  const final = el?.textContent;
  const m = final?.match(/[\d.,]+/);
  if (!m) return;
  const decimals = (m[0].split(',')[1] || '').length;
  const value = parseFloat(m[0].replace(/\./g, '').replace(',', '.'));
  const view = document.getElementById('view');
  const show = (x) => {
    el.textContent = final.replace(m[0], x.toLocaleString('es-CO', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  };
  counting += 1;
  view.setAttribute('aria-busy', 'true');
  show(0);
  const t0 = performance.now() + delay;
  const step = (now) => {
    const p = easeOutExpo(Math.max(0, (now - t0) / duration));
    if (p < 1) { show(value * p); requestAnimationFrame(step); return; }
    el.textContent = final;
    counting -= 1;
    if (!counting) view.removeAttribute('aria-busy');
  };
  requestAnimationFrame(step);
}

function intro(container) {
  const t0 = performance.now();
  const I = INTRO;

  // 1. Encabezado: símbolo, título, tema e insignia de origen
  enter(document.querySelector('.brand-symbol'), 'pop', 0);
  enter(document.getElementById('page-title'), 'slide', I.estandar);
  enter(document.querySelector('.page-head .eyebrow'), 'slide', 2 * I.estandar);
  enter(document.getElementById('data-source'), 'fade-rise', 3 * I.estandar);

  // 2. Tarjetas KPI de izquierda a derecha; 3. sus cifras cuentan cuando la tarjeta casi se asentó
  container.querySelectorAll('.kpi').forEach((card, i) => {
    const d = I.kpi0 + i * I.amplio;
    enter(card, 'rise', d);
    enter(card.querySelector('.kpi-label'), 'slide', d + 80);
    card.querySelectorAll('.kpi-value').forEach((v, j) => countUp(v, d + 150 + j * I.estandar, I.firma));
  });
  const ring = container.querySelector('.ring');
  if (ring) {
    ring.style.setProperty('--ring-delay', `${I.kpi0 + I.amplio + 150}ms`);
    requestAnimationFrame(() => requestAnimationFrame(() => ring.classList.add('is-in')));
  }

  // 4. Secciones: entran tras las KPI o, si están fuera de la pantalla (celular), al aparecer al bajar
  const sections = [...container.querySelectorAll('.dash-cols > section')];
  sections.forEach((sec) => sec.classList.add('intro-wait'));
  const startSection = (sec, i) => {
    const d = Math.max(0, I.sec0 + i * I.amplio - (performance.now() - t0));
    sec.classList.remove('intro-wait');
    enter(sec, 'rise', d);
    enter(sec.querySelector('.section-title'), 'slide', d + 80);
    enter(sec.querySelector('.hint'), 'fade-rise', d + 140);
    const inner = d + 300; // lo de adentro arranca cuando la tarjeta ya está casi en su lugar
    const bars = sec.querySelector('[data-bars]');
    if (bars) {
      // 5. Barras: receta fija (una por una, de mayor a menor, barrido a la derecha); la cifra cuenta con su barra
      bars.querySelectorAll('.bar-row').forEach((row, k) => {
        const b = inner + k * I.amplio;
        enter(row.querySelector('.bar-label'), 'slide', b - 50);
        enter(row.querySelector('.bar-value'), 'fade-rise', b);
        countUp(row.querySelector('.bar-value'), b, I.bar);
      });
      setTimeout(() => bars.classList.add('is-in'), inner);
    }
    // 6. Semáforo: chips escalonados y las primeras filas de la lista en cascada
    sec.querySelectorAll('.level-filter').forEach((c, k) => enter(c, 'pop', inner + k * I.estandar));
    enter(sec.querySelector('.deadline-count'), 'fade-rise', inner + 250);
    [...sec.querySelectorAll('.deadline-list li')].slice(0, I.rows)
      .forEach((li, k) => enter(li, 'slide', inner + 300 + k * I.ajustado));
  };
  introObserver = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e) => {
      introObserver.unobserve(e.target);
      startSection(e.target, sections.indexOf(e.target));
    });
  }, { threshold: 0.1 });
  sections.forEach((sec) => introObserver.observe(sec));
}

/**
 * Títulos con versión corta: si el largo no cabe en el ancho disponible de la tarjeta,
 * se marca la etiqueta con .is-short. Se vuelve a medir cada vez que la tarjeta cambia de ancho.
 */
let titleObserver = null;
function fitShortTitles(container) {
  titleObserver?.disconnect();
  const labels = [...container.querySelectorAll('.kpi-label')].filter((l) => l.querySelector('.kpi-title-long'));
  const SAFETY_PX = 4; // margen para que el título no quede justo al borde
  const fit = () => labels.forEach((label) => {
    const card = label.closest('.kpi');
    const s = getComputedStyle(card);
    const room = card.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    // Ancho que necesita el título largo: texto + ícono + espacio entre ambos
    const icon = label.querySelector('.kpi-icon').getBoundingClientRect().width;
    const gap = parseFloat(getComputedStyle(label).columnGap) || 0;
    const text = label.querySelector('.kpi-title-long').scrollWidth;
    label.classList.toggle('is-short', text + icon + gap + SAFETY_PX > room);
  });
  titleObserver = new ResizeObserver(fit);
  labels.forEach((l) => titleObserver.observe(l.closest('.kpi')));
  fit();
}
