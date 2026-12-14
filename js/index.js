const taskManager = new TaskManager();

const CLAVE_CONFIGURACION = 'configuracion_planificador';

const configuracionPorDefecto = {
  minPomodoro: 25,
  minCorto: 5,
  minLargo: 15,
  autoDescansos: false,
  autoPomodoros: false,
  intervaloDescansoLargo: 4,
  autoCompletarTarea: false,
  ordenarPrioridad: true,
  sonidoAlarma: 'campana',
  volumenAlarma: 60,
  repetirAlarma: 1,
  recordatorioMin: 0,
  colorAcento: '#68b0ab',
  colorSuave: '#eef4f4',
  modoOscuroCorriendo: false,
  inicioSemana: 'Lunes',
  metaEnfoqueMin: 120,
  metaTareasDia: 3,
  resumenDiario: false,
  horaResumen: '18:00'
};

let configuracion = {
  ...configuracionPorDefecto,
  ...(JSON.parse(localStorage.getItem(CLAVE_CONFIGURACION) || '{}'))
};

function guardarConfiguracion() {
  localStorage.setItem(CLAVE_CONFIGURACION, JSON.stringify(configuracion));
}

function aplicarTemaVisual() {
  document.documentElement.style.setProperty('--color-acento', configuracion.colorAcento || '#68b0ab');
  document.documentElement.style.setProperty('--color-acento-hover', configuracion.colorAcento || '#539691');
  document.documentElement.style.setProperty('--color-tarjeta-suave', configuracion.colorSuave || '#eef4f4');

  document.querySelectorAll('.color-swatch-8').forEach(btn => {
    btn.classList.toggle('activo', btn.dataset.color === configuracion.colorAcento);
  });

  const badgeSemana = document.getElementById('badge-inicio-semana');
  if (badgeSemana) {
    badgeSemana.textContent = `Semana inicia: ${configuracion.inicioSemana}`;
  }

  actualizarModoOscuroEnEjecucion();
}

function actualizarModoOscuroEnEjecucion() {
  const activarOscuro = configuracion.modoOscuroCorriendo && estaCorriendo;
  document.body.classList.toggle('modo-oscuro-activo', activarOscuro);
}

function reproducirSonidoAlarma() {
  if (configuracion.sonidoAlarma === 'silencio') return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const volumen = Math.max(0.05, (configuracion.volumenAlarma || 60) / 100);
  const repeticiones = Math.max(1, Math.min(5, Number(configuracion.repetirAlarma) || 1));

  for (let i = 0; i < repeticiones; i++) {
    const inicio = ctx.currentTime + i * 0.45;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = configuracion.sonidoAlarma === 'digital' ? 'square' : 'sine';
    osc.frequency.setValueAtTime(configuracion.sonidoAlarma === 'digital' ? 880 : 660, inicio);

    gain.gain.setValueAtTime(volumen * 0.3, inicio);
    gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(inicio);
    osc.stop(inicio + 0.36);
  }
}

const CLAVE_ESTADISTICAS = 'estadisticas_planificador';

function obtenerFechaHoyISO() {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function esDiaAnterior(fechaAnteriorISO, fechaHoyISO) {
  const f1 = new Date(`${fechaAnteriorISO}T00:00:00`);
  const f2 = new Date(`${fechaHoyISO}T00:00:00`);
  const diffDias = Math.round((f2 - f1) / (1000 * 60 * 60 * 24));
  return diffDias === 1;
}

function cargarEstadisticas() {
  const hoy = obtenerFechaHoyISO();
  const guardadas = localStorage.getItem(CLAVE_ESTADISTICAS);

  let stats = guardadas
    ? JSON.parse(guardadas)
    : {
        segundosEnfoque: 0,
        diasAccedidos: [hoy],
        rachaDias: 1,
        ultimoDiaAcceso: hoy,
        segundosLofi: 0,
        pistasLofiCompletadas: 0,
        ultimaPistaLofi: 'Ninguna aún',
        tareasEliminadas: 0,
        enfoquePorDia: {}
      };

  if (!Array.isArray(stats.diasAccedidos)) {
    stats.diasAccedidos = [hoy];
  }
  if (!stats.enfoquePorDia || typeof stats.enfoquePorDia !== 'object') {
    stats.enfoquePorDia = {};
  }

  if (stats.ultimoDiaAcceso !== hoy) {
    if (!stats.diasAccedidos.includes(hoy)) {
      stats.diasAccedidos.push(hoy);
    }
    if (stats.ultimoDiaAcceso && esDiaAnterior(stats.ultimoDiaAcceso, hoy)) {
      stats.rachaDias = (stats.rachaDias || 0) + 1;
    } else {
      stats.rachaDias = 1;
    }
    stats.ultimoDiaAcceso = hoy;
    guardarEstadisticas(stats);
  }

  return stats;
}

let estadisticas = cargarEstadisticas();

function guardarEstadisticas(datos = estadisticas) {
  const dias = Object.keys(datos.enfoquePorDia || {}).sort();
  dias.slice(0, Math.max(0, dias.length - 30)).forEach(d => delete datos.enfoquePorDia[d]);
  localStorage.setItem(CLAVE_ESTADISTICAS, JSON.stringify(datos));
}

function formatearHorasMinutos(totalSegundos) {
  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

let estadisticasRemotas = null;
let enfoquePendiente = 0;
let enviandoEnfoque = false;
let metasInicializadas = false;

function datosEstadisticasActivas() {
  if (Sesion.estaAutenticado() && estadisticasRemotas) {
    return {
      segundosEnfoque: estadisticasRemotas.segundosEnfoqueTotal,
      dias: estadisticasRemotas.diasAccedidos,
      racha: estadisticasRemotas.rachaDias,
      eliminadas: estadisticasRemotas.tareasEliminadas,
      enfoqueHoy: estadisticasRemotas.segundosEnfoqueHoy,
      origen: 'cuenta'
    };
  }
  return {
    segundosEnfoque: estadisticas.segundosEnfoque,
    dias: estadisticas.diasAccedidos.length,
    racha: estadisticas.rachaDias,
    eliminadas: estadisticas.tareasEliminadas || 0,
    enfoqueHoy: (estadisticas.enfoquePorDia || {})[obtenerFechaHoyISO()] || 0,
    origen: 'local'
  };
}

function actualizarVistaEstadisticas() {
  const datos = datosEstadisticasActivas();
  const totalMinutosEnfoque = Math.floor(datos.segundosEnfoque / 60);
  const horasDecimales = (datos.segundosEnfoque / 3600).toFixed(1);

  document.getElementById('stat-horas-enfoque').textContent = `${horasDecimales}h`;
  document.getElementById('stat-minutos-enfoque').textContent = `${totalMinutosEnfoque} min acumulados`;
  document.getElementById('stat-dias-acceso').textContent = datos.dias;
  document.getElementById('stat-racha-dias').textContent = datos.racha;
  document.getElementById('stat-tiempo-hhmm').textContent = formatearHorasMinutos(datos.segundosEnfoque);

  document.getElementById('stat-lofi-tiempo').textContent = formatearHorasMinutos(estadisticas.segundosLofi);
  document.getElementById('stat-lofi-pistas').textContent = estadisticas.pistasLofiCompletadas;
  document.getElementById('stat-lofi-subidas').textContent = pistasSubidasUsuario.length;
  document.getElementById('stat-lofi-ultima').textContent = `Última pista: ${estadisticas.ultimaPistaLofi}`;

  const completadas = taskManager.tasks.filter(t => t.estado === 'Completada').length;
  const pendientes = taskManager.tasks.filter(t => t.estado !== 'Completada').length;

  document.getElementById('stat-tareas-completadas').textContent = completadas;
  document.getElementById('stat-tareas-pendientes').textContent = pendientes;
  document.getElementById('stat-tareas-eliminadas').textContent = datos.eliminadas;

  document.getElementById('origen-estadisticas').textContent = datos.origen === 'cuenta'
    ? '☁ Estadísticas guardadas en tu cuenta.'
    : 'Estadísticas guardadas solo en este navegador. Inicia sesión para guardarlas en tu cuenta y entrar al ranking.';

  actualizarMetasDiarias();
}

const tabSummary = document.getElementById('tab-stats-summary');
const tabLofi = document.getElementById('tab-stats-lofi');
const tabTareas = document.getElementById('tab-stats-tareas');

const tabRanking = document.getElementById('tab-stats-ranking');

const vistaSummary = document.getElementById('vista-stats-summary');
const vistaLofi = document.getElementById('vista-stats-lofi');
const vistaTareas = document.getElementById('vista-stats-tareas');
const vistaRanking = document.getElementById('vista-stats-ranking');

function cambiarPestanaEstadisticas(pestanaActiva) {
  tabSummary.classList.toggle('activa', pestanaActiva === 'summary');
  tabLofi.classList.toggle('activa', pestanaActiva === 'lofi');
  tabTareas.classList.toggle('activa', pestanaActiva === 'tareas');
  tabRanking.classList.toggle('activa', pestanaActiva === 'ranking');

  vistaSummary.classList.toggle('d-none', pestanaActiva !== 'summary');
  vistaLofi.classList.toggle('d-none', pestanaActiva !== 'lofi');
  vistaTareas.classList.toggle('d-none', pestanaActiva !== 'tareas');
  vistaRanking.classList.toggle('d-none', pestanaActiva !== 'ranking');

  actualizarVistaEstadisticas();
  if (pestanaActiva === 'ranking') Ranking.cargar();
}

tabSummary.addEventListener('click', () => cambiarPestanaEstadisticas('summary'));
tabLofi.addEventListener('click', () => cambiarPestanaEstadisticas('lofi'));
tabTareas.addEventListener('click', () => cambiarPestanaEstadisticas('tareas'));
tabRanking.addEventListener('click', () => cambiarPestanaEstadisticas('ranking'));

function esFechaValidaRazonable(fechaStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) return false;
  const [anioStr, mesStr, diaStr] = fechaStr.split('-');
  const anio = Number(anioStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);

  if (anio < 2020 || anio > 2099) return false;
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;

  const fechaObj = new Date(anio, mes - 1, dia);
  return (
    fechaObj.getFullYear() === anio &&
    fechaObj.getMonth() === mes - 1 &&
    fechaObj.getDate() === dia
  );
}

function validFormFieldInput(datos) {
  if (!datos.nombre || datos.nombre.trim().length < 2) {
    Swal.fire({
      icon: 'warning',
      title: 'Nombre inválido',
      text: 'Ingresa un nombre de tarea de al menos 2 caracteres.',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  if (!datos.descripcion || datos.descripcion.trim().length < 3) {
    Swal.fire({
      icon: 'warning',
      title: 'Descripción incompleta',
      text: 'Ingresa una descripción válida para la tarea.',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  if (!datos.categoria) {
    Swal.fire({
      icon: 'warning',
      title: 'Selección requerida',
      text: 'Debe seleccionar una categoría para la tarea.',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  if (!datos.prioridad) {
    Swal.fire({
      icon: 'warning',
      title: 'Selección requerida',
      text: 'Debe seleccionar un nivel de prioridad.',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  if (!datos.fecha || !esFechaValidaRazonable(datos.fecha)) {
    Swal.fire({
      icon: 'warning',
      title: 'Fecha límite inválida',
      text: 'Ingresa una fecha válida con año entre 2020 y 2099 (evita años de más de 4 dígitos).',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  return true;
}

let tareaEnJuegoId = null;

function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function avisarError(e, titulo) {
  const detalle = (e && e.errores && Object.values(e.errores).join(' ')) || (e && e.message) || '';
  Swal.fire({ icon: 'error', title: titulo, text: detalle });
}

function createTaskHtml(tarea) {
  const nombreTarea = tarea.nombre || tarea.name;
  const descripcionTarea = tarea.descripcion || tarea.description;
  const fechaTarea = tarea.fecha || tarea.dueDate;
  const categoriaTarea = tarea.categoria || 'Desarrollo';
  const prioridadTarea = tarea.prioridad || 'Media';

  let claseBorde = 'border-secondary';
  let claseBadgePrioridad = 'bg-secondary';

  if (prioridadTarea === 'Crítica') {
    claseBorde = 'border-danger';
    claseBadgePrioridad = 'bg-danger';
  } else if (prioridadTarea === 'Alta') {
    claseBorde = 'border-warning';
    claseBadgePrioridad = 'bg-warning text-dark';
  } else if (prioridadTarea === 'Media') {
    claseBorde = 'border-info';
    claseBadgePrioridad = 'bg-info text-dark';
  }

  let claseBadgeCategoria = 'bg-primary';
  if (categoriaTarea === 'Estudio') claseBadgeCategoria = 'bg-success';
  else if (categoriaTarea === 'Personal') claseBadgeCategoria = 'bg-secondary';

  const estaCompletada = tarea.estado === 'Completada';
  const estiloTextoNombre = estaCompletada ? 'text-decoration: line-through; color: #6c757d;' : '';
  const textoBotonEstado = estaCompletada ? 'Devolver' : 'Completar';
  const claseBotonEstado = estaCompletada ? 'btn-outline-secondary' : 'btn-outline-success';

  return `
    <div class="card mb-2 ${claseBorde} shadow-sm tarea-item tarjeta-arrastrable${String(tarea.id) === String(tareaEnJuegoId) ? ' tarjeta-en-juego' : ''}"
         data-task-id="${tarea.id}">
      <div class="card-body p-3" data-task-id="${tarea.id}">
        <div class="d-flex justify-content-between align-items-start mb-1">
          <h6 class="card-title m-0 fw-bold" style="${estiloTextoNombre}"><span class="asa-arrastre" title="Arrastra la tarea a la cancha">⠿</span>🏀 ${escaparHtml(nombreTarea)}</h6>
          <div>
            <span class="badge ${claseBadgeCategoria}">${escaparHtml(categoriaTarea)}</span>
            <span class="badge ${claseBadgePrioridad}">${escaparHtml(prioridadTarea)}</span>
          </div>
        </div>
        <p class="card-text text-muted small mb-2">${escaparHtml(descripcionTarea)}</p>
        <div class="d-flex justify-content-between align-items-center" data-task-id="${tarea.id}">
          <small class="fw-bold text-muted">Vence: ${escaparHtml(fechaTarea)}</small>
          <div class="d-flex gap-1 align-items-center" data-task-id="${tarea.id}">
            ${estaCompletada ? '' : `<button type="button" class="btn btn-outline-primary btn-sm boton-lanzar" data-task-id="${tarea.id}" title="Enviar esta tarea a la cancha (alternativa a arrastrar)">🏀 Lanzar</button>`}
            <button type="button" class="btn ${claseBotonEstado} btn-sm boton-estado" data-task-id="${tarea.id}">${textoBotonEstado}</button>
            ${estaCompletada ? '' : `<button type="button" class="btn btn-outline-secondary btn-sm boton-editar" data-task-id="${tarea.id}" title="Editar esta tarea">✏️ Editar</button>`}
            <button type="button" class="delete-button btn btn-danger btn-sm" data-task-id="${tarea.id}">Eliminar</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function obtenerTareasPendientesOrdenadas() {
  const pendientes = taskManager.tasks.filter(t => t.estado !== 'Completada');
  if (!configuracion.ordenarPrioridad) return pendientes;

  const pesoPrioridad = { 'Crítica': 1, 'Alta': 2, 'Media': 3, 'Baja': 4 };
  return [...pendientes].sort((a, b) => {
    const pa = pesoPrioridad[a.prioridad] || 5;
    const pb = pesoPrioridad[b.prioridad] || 5;
    return pa - pb;
  });
}

function renderizarTareas() {
  const contenedorPendientes = document.getElementById('contenedor-lista-tareas');
  const contenedorCompletadas = document.getElementById('contenedor-tareas-completadas');
  const contadorEncestadas = document.getElementById('contador-encestadas');

  contenedorPendientes.innerHTML = '';
  contenedorCompletadas.innerHTML = '';

  const pendientes = obtenerTareasPendientesOrdenadas();
  const completadas = taskManager.tasks.filter(t => t.estado === 'Completada');

  if (contadorEncestadas) {
    contadorEncestadas.textContent = completadas.length;
  }

  if (pendientes.length === 0) {
    contenedorPendientes.innerHTML = '<p class="text-center text-muted my-3">No hay tareas pendientes. ¡Cancha limpia!</p>';
  } else {
    pendientes.forEach(tarea => {
      contenedorPendientes.innerHTML += createTaskHtml(tarea);
    });
  }

  completadas.forEach(tarea => {
    const nombreTarea = tarea.nombre || tarea.name;
    const categoriaTarea = (tarea.categoria || 'TASK').slice(0, 4);
    const fechaTarea = tarea.fecha || tarea.dueDate || '';

    contenedorCompletadas.innerHTML += `
      <div class="tarjeta-completada-item" data-task-id="${tarea.id}">
        <div class="badge-categoria-mini">${escaparHtml(categoriaTarea)}</div>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex align-items-center justify-content-between gap-1">
            <span class="fw-semibold text-dark text-truncate">${escaparHtml(nombreTarea)}</span>
            <span class="small fw-semibold text-success flex-shrink-0">Completada</span>
          </div>
          <div class="small text-muted">${escaparHtml(fechaTarea)}</div>
          <div class="barra-completada-verde"></div>
        </div>
        <div class="d-flex align-items-center gap-1 flex-shrink-0">
          <button type="button" class="btn btn-sm btn-light border boton-estado px-2 py-0" data-task-id="${tarea.id}" title="Devolver a pendientes">↩</button>
          <button type="button" class="btn btn-sm btn-outline-danger delete-button px-2 py-0" data-task-id="${tarea.id}" title="Eliminar">✕</button>
          <span class="check-completado" title="Tarea completada">✓</span>
        </div>
      </div>
    `;
  });

  marcarTarjetaEnJuego();
  actualizarVistaEstadisticas();
}

const zonaCanasta = document.getElementById('zona-canasta');
const canvasBaloncesto = document.getElementById('canvas-baloncesto');
const btnDevolverBalon = document.getElementById('btn-devolver-balon');
const contenedorListaTareas = document.getElementById('contenedor-lista-tareas');

function marcarTarjetaEnJuego() {
  document.querySelectorAll('#contenedor-lista-tareas .tarjeta-arrastrable').forEach(tarjeta => {
    const enJuego = tareaEnJuegoId !== null && String(tarjeta.dataset.taskId) === String(tareaEnJuegoId);
    tarjeta.classList.toggle('tarjeta-en-juego', enJuego);
  });
}

let contextoAudioJuego = null;

function reproducirSonidoJuego(tipo, intensidad = 1) {
  if (configuracion.sonidoAlarma === 'silencio') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  contextoAudioJuego = contextoAudioJuego || new AudioCtx();
  const ctx = contextoAudioJuego;
  if (ctx.state === 'suspended') ctx.resume();

  const volumen = Math.max(0.05, (configuracion.volumenAlarma || 60) / 100) * 0.3 * Math.max(0.25, intensidad);

  const tono = (onda, f0, f1, duracion, vol, retraso = 0) => {
    const inicio = ctx.currentTime + retraso;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = onda;
    osc.frequency.setValueAtTime(f0, inicio);
    osc.frequency.exponentialRampToValueAtTime(f1, inicio + duracion);
    gain.gain.setValueAtTime(vol, inicio);
    gain.gain.exponentialRampToValueAtTime(0.001, inicio + duracion);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(inicio);
    osc.stop(inicio + duracion + 0.02);
  };

  switch (tipo) {
    case 'lanzar': tono('sine', 300, 560, 0.12, volumen * 0.5); break;
    case 'rebote': tono('sine', 150, 60, 0.16, volumen); break;
    case 'aro': tono('triangle', 760, 520, 0.22, volumen * 0.7); break;
    case 'tablero': tono('square', 230, 150, 0.09, volumen * 0.45); break;
    case 'red':
      tono('sine', 523, 523, 0.14, volumen * 0.8);
      tono('sine', 784, 784, 0.22, volumen * 0.8, 0.1);
      break;
  }
}

const juegoBaloncesto = new JuegoBaloncesto(canvasBaloncesto, {
  onCambioTarea(id) {
    tareaEnJuegoId = id;
    marcarTarjetaEnJuego();
    btnDevolverBalon.classList.toggle('d-none', id === null);
  },

  onEncestar(taskId) {
    taskManager.completarTarea(taskId);
    renderizarTareas();

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: '¡Canasta! Tarea completada',
      timer: 1800,
      timerProgressBar: true,
      showConfirmButton: false
    });
  },

  onSonido: reproducirSonidoJuego
});
juegoBaloncesto.iniciar();

btnDevolverBalon.addEventListener('click', () => juegoBaloncesto.cancelar());

const UMBRAL_ARRASTRE_PX = 6;
let arrastre = null;

function puntoSobreCancha(x, y) {
  const r = zonaCanasta.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function crearFantasma(nombre, ancho) {
  const el = document.createElement('div');
  el.className = 'fantasma-tarea';
  el.innerHTML = '<span class="fantasma-texto"></span>';
  el.firstChild.textContent = `🏀 ${nombre}`;
  el.style.width = `${Math.max(120, ancho)}px`;
  el.style.height = '40px';
  el.style.setProperty('--sprite-balon', `url(${juegoBaloncesto.sprite.toDataURL()})`);
  document.body.appendChild(el);
  return el;
}

function posicionarFantasma(x, y) {
  arrastre.fantasma.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}

function alternarFantasmaBalon(esBalon) {
  const f = arrastre.fantasma;
  f.classList.toggle('es-balon', esBalon);
  if (esBalon) {
    const d = Math.round(juegoBaloncesto.diametroBalonCss());
    f.style.width = `${d}px`;
    f.style.height = `${d}px`;
  } else {
    f.style.width = `${Math.max(120, Math.min(arrastre.tarjeta.offsetWidth, 230))}px`;
    f.style.height = '40px';
  }
}

function limpiarArrastre() {
  if (!arrastre) return;
  window.removeEventListener('pointermove', moverArrastre);
  window.removeEventListener('pointerup', soltarArrastre);
  window.removeEventListener('pointercancel', cancelarArrastre);
  window.removeEventListener('keydown', teclaDuranteArrastre);

  if (arrastre.fantasma) arrastre.fantasma.remove();
  arrastre.tarjeta.classList.remove('tarjeta-arrastrando');
  document.body.classList.remove('arrastrando-tarea');
  zonaCanasta.classList.remove('sobre-aro');
  arrastre = null;
}

function moverArrastre(e) {
  if (!arrastre || e.pointerId !== arrastre.pointerId) return;

  if (!arrastre.activo) {
    const distancia = Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0);
    if (distancia < UMBRAL_ARRASTRE_PX) return;

    if (!juegoBaloncesto.puedeRecibirTarea()) {
      limpiarArrastre();
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: 'Espera a que termine el tiro 🏀',
        timer: 1400,
        showConfirmButton: false
      });
      return;
    }

    arrastre.activo = true;
    document.body.classList.add('arrastrando-tarea');
    arrastre.tarjeta.classList.add('tarjeta-arrastrando');
    if (window.getSelection) window.getSelection().removeAllRanges();
    arrastre.fantasma = crearFantasma(arrastre.nombre, Math.min(arrastre.tarjeta.offsetWidth, 230));
  }

  posicionarFantasma(e.clientX, e.clientY);

  const sobre = puntoSobreCancha(e.clientX, e.clientY);
  if (sobre !== arrastre.sobreCancha) {
    arrastre.sobreCancha = sobre;
    zonaCanasta.classList.toggle('sobre-aro', sobre);
    alternarFantasmaBalon(sobre);
  }
}

function soltarArrastre(e) {
  if (!arrastre || e.pointerId !== arrastre.pointerId) return;

  const { activo, id, nombre } = arrastre;
  const sobreCancha = activo && puntoSobreCancha(e.clientX, e.clientY);
  limpiarArrastre();

  if (sobreCancha) {
    juegoBaloncesto.recibirTarea({ id, nombre }, e.clientX, e.clientY);
  }
}

function cancelarArrastre() {
  limpiarArrastre();
}

function teclaDuranteArrastre(e) {
  if (e.key === 'Escape') limpiarArrastre();
}

contenedorListaTareas.addEventListener('pointerdown', (e) => {
  if (arrastre) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest('button, a, input, select, textarea')) return;

  const tarjeta = e.target.closest('.tarjeta-arrastrable');
  if (!tarjeta) return;

  if (e.pointerType === 'touch' && !e.target.closest('.asa-arrastre')) return;

  const tarea = taskManager.tasks.find(t => String(t.id) === String(tarjeta.dataset.taskId));
  if (!tarea) return;

  arrastre = {
    pointerId: e.pointerId,
    id: tarea.id,
    nombre: tarea.nombre || tarea.name,
    tarjeta,
    x0: e.clientX,
    y0: e.clientY,
    activo: false,
    sobreCancha: false,
    fantasma: null
  };

  window.addEventListener('pointermove', moverArrastre);
  window.addEventListener('pointerup', soltarArrastre);
  window.addEventListener('pointercancel', cancelarArrastre);
  window.addEventListener('keydown', teclaDuranteArrastre);
});

function manejarAccionesLista(event) {
  const elementoTarjeta = event.target.closest('[data-task-id]');
  const taskId = elementoTarjeta ? Number(elementoTarjeta.dataset.taskId) : null;
  if (taskId === null) return;

  if (event.target.classList.contains('boton-lanzar')) {
    const tarea = taskManager.tasks.find(t => Number(t.id) === Number(taskId));
    if (!tarea) return;
    if (!juegoBaloncesto.puedeRecibirTarea()) {
      Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'Espera a que termine el tiro 🏀', timer: 1400, showConfirmButton: false });
      return;
    }
    juegoBaloncesto.recibirTareaEnSoporte({ id: tarea.id, nombre: tarea.nombre || tarea.name });
    zonaCanasta.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  if (event.target.classList.contains('boton-editar')) {
    const tarea = taskManager.tasks.find(t => Number(t.id) === Number(taskId));
    if (tarea) empezarEdicion(tarea);
    return;
  }

  if (event.target.classList.contains('boton-estado')) {
    if (String(taskId) === String(tareaEnJuegoId)) juegoBaloncesto.cancelar();
    taskManager.alternarEstadoTarea(taskId);
    renderizarTareas();
  }

  if (event.target.classList.contains('delete-button')) {
    Swal.fire({
      title: '¿Estás seguro?',
      text: 'La tarea se eliminará permanentemente.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#68B0AB',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then(async (resultado) => {
      if (resultado.isConfirmed) {
        if (String(taskId) === String(tareaEnJuegoId)) juegoBaloncesto.cancelar();
        if (tareaEditandoId !== null && String(taskId) === String(tareaEditandoId)) salirDeEdicion();

        if (Sesion.estaAutenticado()) {
          try {
            await Api.eliminarTarea(taskId);
          } catch (e) {
            return avisarError(e, 'No se pudo eliminar la tarea');
          }
          taskManager.deleteTask(taskId);
          refrescarEstadisticasRemotas();
        } else {
          taskManager.deleteTask(taskId);
          taskManager.save();
          estadisticas.tareasEliminadas = (estadisticas.tareasEliminadas || 0) + 1;
          guardarEstadisticas();
        }
        renderizarTareas();

        Swal.fire({
          icon: 'success',
          title: '¡Eliminada!',
          text: 'La tarea ha sido borrada con éxito.',
          timer: 1400,
          showConfirmButton: false
        });
      }
    });
  }
}

document.getElementById('contenedor-lista-tareas').addEventListener('click', manejarAccionesLista);
document.getElementById('contenedor-tareas-completadas').addEventListener('click', manejarAccionesLista);

const newTaskForm = document.querySelector('#formulario-tarea');

let tareaEditandoId = null;

function salirDeEdicion() {
  tareaEditandoId = null;
  newTaskForm.reset();
  document.getElementById('titulo-formulario-tarea').textContent = 'Registrar Nueva Tarea';
  document.getElementById('btn-guardar-tarea').textContent = 'Agregar Tarea';
  document.getElementById('btn-cancelar-edicion').classList.add('d-none');
}

function empezarEdicion(tarea) {
  tareaEditandoId = tarea.id;
  document.querySelector('#campo-nombre').value = tarea.nombre || tarea.name || '';
  document.querySelector('#campo-descripcion').value = tarea.descripcion || tarea.description || '';
  document.querySelector('#selector-categoria').value = tarea.categoria || 'Desarrollo';
  document.querySelector('#selector-prioridad').value = tarea.prioridad || 'Media';
  document.querySelector('#campo-fecha').value = tarea.fecha || tarea.dueDate || '';
  document.getElementById('titulo-formulario-tarea').textContent = `Editar tarea #${tarea.id}`;
  document.getElementById('btn-guardar-tarea').textContent = 'Guardar cambios';
  document.getElementById('btn-cancelar-edicion').classList.remove('d-none');
  newTaskForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.querySelector('#campo-nombre').focus();
}

document.getElementById('btn-cancelar-edicion').addEventListener('click', salirDeEdicion);

newTaskForm.addEventListener('submit', async function(event) {
  event.preventDefault();

  const name = document.querySelector('#campo-nombre').value;
  const description = document.querySelector('#campo-descripcion').value;
  const category = document.querySelector('#selector-categoria').value;
  const priority = document.querySelector('#selector-prioridad').value;
  const dueDate = document.querySelector('#campo-fecha').value;
  const status = 'PORHACER';

  const datosFormulario = {
    nombre: name,
    descripcion: description,
    categoria: category,
    prioridad: priority,
    fecha: dueDate
  };

  if (!validFormFieldInput(datosFormulario)) {
    return;
  }

  if (tareaEditandoId !== null) {
    const idEditado = tareaEditandoId;
    const cambios = {
      nombre: name.trim(), descripcion: description.trim(), fecha: dueDate, categoria: category, prioridad: priority
    };
    if (Sesion.estaAutenticado()) {
      try {
        const actualizada = await Api.actualizarTarea(idEditado, cambios);
        const pos = taskManager.tasks.findIndex(t => Number(t.id) === Number(idEditado));
        if (pos >= 0) taskManager.tasks[pos] = actualizada;
      } catch (e) {
        return avisarError(e, 'No se pudo actualizar la tarea');
      }
    } else if (!taskManager.actualizarTarea(idEditado, cambios)) {
      salirDeEdicion();
      return;
    }
    salirDeEdicion();
    renderizarTareas();
    Swal.fire({ icon: 'success', title: '¡Tarea actualizada!', timer: 1400, showConfirmButton: false });
    return;
  }

  if (Sesion.estaAutenticado()) {
    try {
      const creada = await Api.crearTarea({
        nombre: name.trim(), descripcion: description.trim(), fecha: dueDate, categoria: category, prioridad: priority
      });
      taskManager.tasks.push(creada);
      taskManager.currentId = Math.max(taskManager.currentId, Number(creada.id) || 0);
    } catch (e) {
      return avisarError(e, 'No se pudo guardar la tarea');
    }
  } else {
    taskManager.addTask(name, description, dueDate, status, category, priority);
    taskManager.save();
  }
  renderizarTareas();
  newTaskForm.reset();

  Swal.fire({
    icon: 'success',
    title: '¡Tarea registrada!',
    text: 'La nueva tarea se ha guardado correctamente.',
    timer: 1600,
    showConfirmButton: false
  });
});

let modoActual = 'pomodoro';
let segundosRestantes = configuracion.minPomodoro * 60;
let intervaloPomodoro = null;
let estaCorriendo = false;
let pomodorosCompletados = 0;
let recordatorioDisparado = false;

const pantallaPomodoro = document.getElementById('pantalla-pomodoro');
const estadoPomodoro = document.getElementById('estado-pomodoro');
const btnPomodoroAlternar = document.getElementById('btn-pomodoro-alternar');
const btnPomodoroSaltar = document.getElementById('btn-pomodoro-saltar');
const btnPomodoroReiniciar = document.getElementById('btn-pomodoro-reiniciar');

const btnModoPomodoro = document.getElementById('modo-pomodoro');
const btnModoCorto = document.getElementById('modo-descanso-corto');
const btnModoLargo = document.getElementById('modo-descanso-largo');

function obtenerMinutosPorModo(modo) {
  if (modo === 'pomodoro') return configuracion.minPomodoro;
  if (modo === 'corto') return configuracion.minCorto;
  return configuracion.minLargo;
}

function obtenerTextoEstado() {
  const cicloActual = pomodorosCompletados + 1;
  if (modoActual === 'pomodoro') return `Tiempo de concentración · Ciclo ${cicloActual}`;
  if (modoActual === 'corto') return 'Descanso corto · Recarga energías';
  return 'Descanso largo · Pausa merecida';
}

function actualizarPantallaPomodoro() {
  const minutos = Math.floor(segundosRestantes / 60);
  const segundos = segundosRestantes % 60;
  pantallaPomodoro.textContent = `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
  estadoPomodoro.textContent = obtenerTextoEstado();
  btnPomodoroAlternar.textContent = estaCorriendo ? 'Pausar' : 'Iniciar';

  btnPomodoroSaltar.classList.toggle('d-none', !estaCorriendo);
  actualizarModoOscuroEnEjecucion();
}

function detenerIntervaloPomodoro() {
  clearInterval(intervaloPomodoro);
  intervaloPomodoro = null;
  estaCorriendo = false;
  actualizarModoOscuroEnEjecucion();
}

function cambiarModoPomodoro(nuevoModo, iniciarAutomaticamente = false) {
  detenerIntervaloPomodoro();
  modoActual = nuevoModo;
  segundosRestantes = obtenerMinutosPorModo(nuevoModo) * 60;
  recordatorioDisparado = false;

  btnModoPomodoro.classList.toggle('activo', nuevoModo === 'pomodoro');
  btnModoCorto.classList.toggle('activo', nuevoModo === 'corto');
  btnModoLargo.classList.toggle('activo', nuevoModo === 'largo');

  actualizarPantallaPomodoro();

  if (iniciarAutomaticamente) {
    iniciarPomodoro();
  }
}

function avanzarSiguienteBloque(esSaltoManual = false) {
  detenerIntervaloPomodoro();

  if (modoActual === 'pomodoro') {
    if (!esSaltoManual) {
      pomodorosCompletados++;
      reproducirSonidoAlarma();

      if (configuracion.autoCompletarTarea) {
        const pendientes = obtenerTareasPendientesOrdenadas();
        if (pendientes.length > 0) {
          taskManager.completarTarea(pendientes[0].id);
          renderizarTareas();
        }
      }
    }

    const intervalo = Math.max(2, Number(configuracion.intervaloDescansoLargo) || 4);
    const tocaDescansoLargo = pomodorosCompletados > 0 && pomodorosCompletados % intervalo === 0;
    const siguienteModo = tocaDescansoLargo ? 'largo' : 'corto';
    const autoIniciar = !esSaltoManual && configuracion.autoDescansos;

    cambiarModoPomodoro(siguienteModo, autoIniciar);

    if (!esSaltoManual) {
      Swal.fire({
        icon: 'info',
        title: siguienteModo === 'largo' ? '¡Toca descanso largo!' : '¡Tiempo de descanso corto!',
        text: `Has completado ${pomodorosCompletados} bloque(s) de enfoque.`,
        confirmButtonColor: '#68B0AB'
      });
    }
  } else {
    if (!esSaltoManual) {
      reproducirSonidoAlarma();
    }
    const autoIniciar = !esSaltoManual && configuracion.autoPomodoros;
    cambiarModoPomodoro('pomodoro', autoIniciar);

    if (!esSaltoManual) {
      Swal.fire({
        icon: 'success',
        title: '¡De vuelta al enfoque!',
        text: 'Comienza tu siguiente bloque de Pomodoro.',
        confirmButtonColor: '#68B0AB'
      });
    }
  }
}

function iniciarPomodoro() {
  if (estaCorriendo) return;
  estaCorriendo = true;
  actualizarPantallaPomodoro();

  intervaloPomodoro = setInterval(() => {
    if (segundosRestantes > 0) {
      segundosRestantes--;

      if (modoActual === 'pomodoro') {
        registrarSegundoDeEnfoque();

        const minRec = Number(configuracion.recordatorioMin) || 0;
        if (minRec > 0 && !recordatorioDisparado && segundosRestantes === minRec * 60) {
          recordatorioDisparado = true;
          reproducirSonidoAlarma();
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'info',
            title: `Quedan ${minRec} min para finalizar el Pomodoro`,
            showConfirmButton: false,
            timer: 3000
          });
        }
      }

      actualizarPantallaPomodoro();
    } else {
      avanzarSiguienteBloque(false);
    }
  }, 1000);
}

btnPomodoroAlternar.addEventListener('click', () => {
  if (estaCorriendo) {
    detenerIntervaloPomodoro();
    actualizarPantallaPomodoro();
  } else {
    iniciarPomodoro();
  }
});

btnPomodoroSaltar.addEventListener('click', () => {
  avanzarSiguienteBloque(true);
});

btnPomodoroReiniciar.addEventListener('click', () => {
  detenerIntervaloPomodoro();
  segundosRestantes = obtenerMinutosPorModo(modoActual) * 60;
  recordatorioDisparado = false;
  actualizarPantallaPomodoro();
});

btnModoPomodoro.addEventListener('click', () => cambiarModoPomodoro('pomodoro', false));
btnModoCorto.addEventListener('click', () => cambiarModoPomodoro('corto', false));
btnModoLargo.addEventListener('click', () => cambiarModoPomodoro('largo', false));

function sincronizarFormularioConfiguracion() {
  document.getElementById('cfg-min-pomodoro').value = configuracion.minPomodoro;
  document.getElementById('cfg-min-corto').value = configuracion.minCorto;
  document.getElementById('cfg-min-largo').value = configuracion.minLargo;
  document.getElementById('cfg-auto-descansos').checked = configuracion.autoDescansos;
  document.getElementById('cfg-auto-pomodoros').checked = configuracion.autoPomodoros;
  document.getElementById('cfg-intervalo-largo').value = configuracion.intervaloDescansoLargo;
  document.getElementById('cfg-auto-completar-tarea').checked = configuracion.autoCompletarTarea;
  document.getElementById('cfg-ordenar-prioridad').checked = configuracion.ordenarPrioridad;
  document.getElementById('cfg-sonido-alarma').value = configuracion.sonidoAlarma;
  document.getElementById('cfg-volumen-alarma').value = configuracion.volumenAlarma;
  document.getElementById('lbl-volumen-alarma').textContent = configuracion.volumenAlarma;
  document.getElementById('cfg-repetir-alarma').value = configuracion.repetirAlarma;
  document.getElementById('cfg-recordatorio-min').value = configuracion.recordatorioMin;
  document.getElementById('cfg-modo-oscuro-corriendo').checked = configuracion.modoOscuroCorriendo;
  document.getElementById('cfg-inicio-semana').value = configuracion.inicioSemana;
  document.getElementById('cfg-meta-enfoque-min').value = configuracion.metaEnfoqueMin;
  document.getElementById('cfg-meta-tareas').value = configuracion.metaTareasDia;
  document.getElementById('cfg-resumen-diario').checked = configuracion.resumenDiario;
  document.getElementById('cfg-hora-resumen').value = configuracion.horaResumen;
}

document.getElementById('cfg-volumen-alarma').addEventListener('input', (e) => {
  document.getElementById('lbl-volumen-alarma').textContent = e.target.value;
});

document.querySelectorAll('.color-swatch-8').forEach(btn => {
  btn.addEventListener('click', () => {
    configuracion.colorAcento = btn.dataset.color;
    configuracion.colorSuave = btn.dataset.suave;
    aplicarTemaVisual();
  });
});

document.getElementById('btn-guardar-configuracion').addEventListener('click', () => {
  configuracion.minPomodoro = Math.max(1, Math.min(120, Number(document.getElementById('cfg-min-pomodoro').value) || 25));
  configuracion.minCorto = Math.max(1, Math.min(60, Number(document.getElementById('cfg-min-corto').value) || 5));
  configuracion.minLargo = Math.max(1, Math.min(90, Number(document.getElementById('cfg-min-largo').value) || 15));
  configuracion.autoDescansos = document.getElementById('cfg-auto-descansos').checked;
  configuracion.autoPomodoros = document.getElementById('cfg-auto-pomodoros').checked;
  configuracion.intervaloDescansoLargo = Math.max(2, Math.min(10, Number(document.getElementById('cfg-intervalo-largo').value) || 4));
  configuracion.autoCompletarTarea = document.getElementById('cfg-auto-completar-tarea').checked;
  configuracion.ordenarPrioridad = document.getElementById('cfg-ordenar-prioridad').checked;
  configuracion.sonidoAlarma = document.getElementById('cfg-sonido-alarma').value;
  configuracion.volumenAlarma = Number(document.getElementById('cfg-volumen-alarma').value);
  configuracion.repetirAlarma = Math.max(1, Math.min(5, Number(document.getElementById('cfg-repetir-alarma').value) || 1));
  configuracion.recordatorioMin = Math.max(0, Math.min(30, Number(document.getElementById('cfg-recordatorio-min').value) || 0));
  configuracion.modoOscuroCorriendo = document.getElementById('cfg-modo-oscuro-corriendo').checked;
  configuracion.inicioSemana = document.getElementById('cfg-inicio-semana').value;
  configuracion.metaEnfoqueMin = Math.max(0, Math.min(720, Number(document.getElementById('cfg-meta-enfoque-min').value) || 0));
  configuracion.metaTareasDia = Math.max(0, Math.min(50, Number(document.getElementById('cfg-meta-tareas').value) || 0));
  configuracion.resumenDiario = document.getElementById('cfg-resumen-diario').checked;
  configuracion.horaResumen = document.getElementById('cfg-hora-resumen').value || '18:00';

  guardarConfiguracion();
  aplicarTemaVisual();
  guardarPreferenciasDeCuenta();
  comprobarResumenDiario();

  if (!estaCorriendo) {
    segundosRestantes = obtenerMinutosPorModo(modoActual) * 60;
    actualizarPantallaPomodoro();
  }

  renderizarTareas();
});

const CLAVE_PISTAS_LOFI_USUARIO = 'pistas_lofi_usuario';

const pistasBaseProyecto = [
  { id: 'base-1', titulo: 'Pista 1 - Memories', url: 'audio/Memories.mp3', origen: 'local' },
  { id: 'base-2', titulo: 'Pista 2 - For River', url: 'audio/For River-2.mp3', origen: 'local' },
  { id: 'base-3', titulo: 'Pista 3 - Song on the Beach', url: 'audio/Song on the Beach; Photograph.mp3', origen: 'local' },
  { id: 'base-4', titulo: 'Pista 4 - Time is Tearing Us Apart', url: 'audio/Time is Tearing Us Apart.mp3', origen: 'local' }
];

let pistasSubidasUsuario = JSON.parse(localStorage.getItem(CLAVE_PISTAS_LOFI_USUARIO) || '[]');
let indiceCancionActual = 0;
let estaReproduciendo = false;

const reproductorAudio = document.getElementById('reproductor-audio');
const nombrePistaLofi = document.getElementById('nombre-pista-lofi');
const btnLofiPlay = document.getElementById('btn-lofi-play');
const ecualizadorLofi = document.getElementById('ecualizador-lofi');
const barraProgresoLofi = document.getElementById('barra-progreso-lofi');
const tiempoActualLofi = document.getElementById('tiempo-actual-lofi');
const duracionTotalLofi = document.getElementById('duracion-total-lofi');
const listaReproduccionLofi = document.getElementById('lista-reproduccion-lofi');
const contadorPistasLofi = document.getElementById('contador-pistas-lofi');

function obtenerPlaylistCompleta() {
  return [...pistasBaseProyecto, ...pistasSubidasUsuario];
}

function guardarPistasUsuarioLocalStorage() {
  localStorage.setItem(CLAVE_PISTAS_LOFI_USUARIO, JSON.stringify(pistasSubidasUsuario));
}

function formatearTiempoAudio(segundos) {
  if (!Number.isFinite(segundos) || segundos < 0) return '00:00';
  const min = Math.floor(segundos / 60);
  const seg = Math.floor(segundos % 60);
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
}

function actualizarEstadoVisualLofi() {
  btnLofiPlay.textContent = estaReproduciendo ? '⏸' : '▶';
  ecualizadorLofi.classList.toggle('activo', estaReproduciendo);
}

function renderizarListaReproduccionLofi() {
  const playlist = obtenerPlaylistCompleta();
  contadorPistasLofi.textContent = `${playlist.length} pista(s)`;
  listaReproduccionLofi.innerHTML = '';

  playlist.forEach((pista, idx) => {
    const esActiva = idx === indiceCancionActual;
    const botonEliminar = pista.origen === 'usuario'
      ? `<button type="button" class="btn btn-sm text-danger p-0 ms-2 btn-eliminar-pista" data-pista-id="${pista.id}" title="Eliminar pista">✕</button>`
      : '';

    listaReproduccionLofi.innerHTML += `
      <li class="list-group-item d-flex justify-content-between align-items-center py-1 px-2 ${esActiva ? 'pista-activa-item' : ''}">
        <span class="text-truncate seleccion-pista-lofi" role="button" data-pista-idx="${idx}">
          ${esActiva ? '▶ ' : ''}${pista.titulo}
        </span>
        ${botonEliminar}
      </li>
    `;
  });
}

function cargarPista(indice) {
  const playlist = obtenerPlaylistCompleta();
  if (playlist.length === 0) return;

  indiceCancionActual = ((indice % playlist.length) + playlist.length) % playlist.length;
  const pista = playlist[indiceCancionActual];

  reproductorAudio.src = pista.url;
  nombrePistaLofi.textContent = pista.titulo;
  barraProgresoLofi.value = 0;
  tiempoActualLofi.textContent = '00:00';
  duracionTotalLofi.textContent = '00:00';
  renderizarListaReproduccionLofi();
}

function reproducirPistaActual() {
  const playlist = obtenerPlaylistCompleta();
  const pistaActual = playlist[indiceCancionActual];
  if (!pistaActual) return;

  reproductorAudio.play().then(() => {
    estaReproduciendo = true;
    estadisticas.ultimaPistaLofi = pistaActual.titulo;
    guardarEstadisticas();
    actualizarEstadoVisualLofi();
    actualizarVistaEstadisticas();
  }).catch(() => {
    estaReproduciendo = false;
    actualizarEstadoVisualLofi();
    Swal.fire({
      icon: 'warning',
      title: 'No se pudo reproducir la pista',
      text: `Verifica que exista ${pistaActual.url} o sube una pista desde "+ Subir pista".`,
      confirmButtonColor: '#68B0AB'
    });
  });
}

function pausarPistaActual() {
  reproductorAudio.pause();
  estaReproduciendo = false;
  actualizarEstadoVisualLofi();
}

document.getElementById('input-subir-musica').addEventListener('change', function(event) {
  const archivo = event.target.files[0];
  if (!archivo) return;

  const maxBytes = 3.5 * 1024 * 1024;
  if (archivo.size > maxBytes) {
    Swal.fire({
      icon: 'warning',
      title: 'Archivo demasiado grande para localStorage',
      text: 'Por ahora usa archivos menores a 3.5 MB (cuando conectes Spring Boot + PostgreSQL podrás subir archivos grandes).',
      confirmButtonColor: '#68B0AB'
    });
    this.value = '';
    return;
  }

  const lector = new FileReader();
  lector.onload = function(e) {
    const tituloLimpio = archivo.name.replace(/\.[^/.]+$/, '');
    const nuevaPista = {
      id: `usr-${Date.now()}`,
      titulo: tituloLimpio,
      nombreArchivo: archivo.name,
      tipoMime: archivo.type,
      url: e.target.result,
      origen: 'usuario'
    };

    try {
      pistasSubidasUsuario.push(nuevaPista);
      guardarPistasUsuarioLocalStorage();
      actualizarVistaEstadisticas();

      const nuevoIndice = obtenerPlaylistCompleta().length - 1;
      cargarPista(nuevoIndice);
      reproducirPistaActual();

      Swal.fire({
        icon: 'success',
        title: '¡Pista agregada!',
        text: `"${tituloLimpio}" se guardó en tu lista local.`,
        timer: 1500,
        showConfirmButton: false
      });
    } catch (err) {
      pistasSubidasUsuario.pop();
      Swal.fire({
        icon: 'error',
        title: 'Espacio lleno en localStorage',
        text: 'Elimina alguna pista subida para liberar espacio en el navegador.',
        confirmButtonColor: '#68B0AB'
      });
    }
  };

  lector.readAsDataURL(archivo);
  this.value = '';
});

listaReproduccionLofi.addEventListener('click', (event) => {
  if (event.target.classList.contains('seleccion-pista-lofi')) {
    const idx = Number(event.target.dataset.pistaIdx);
    cargarPista(idx);
    reproducirPistaActual();
  }

  if (event.target.classList.contains('btn-eliminar-pista')) {
    const pistaId = event.target.dataset.pistaId;
    pistasSubidasUsuario = pistasSubidasUsuario.filter(p => p.id !== pistaId);
    guardarPistasUsuarioLocalStorage();
    actualizarVistaEstadisticas();
    cargarPista(0);
    if (estaReproduciendo) reproducirPistaActual();
  }
});

btnLofiPlay.addEventListener('click', () => {
  if (!reproductorAudio.getAttribute('src')) {
    cargarPista(indiceCancionActual);
  }
  if (estaReproduciendo) {
    pausarPistaActual();
  } else {
    reproducirPistaActual();
  }
});

document.getElementById('btn-lofi-siguiente').addEventListener('click', () => {
  cargarPista(indiceCancionActual + 1);
  reproducirPistaActual();
});

document.getElementById('btn-lofi-anterior').addEventListener('click', () => {
  cargarPista(indiceCancionActual - 1);
  reproducirPistaActual();
});

reproductorAudio.addEventListener('loadedmetadata', () => {
  duracionTotalLofi.textContent = formatearTiempoAudio(reproductorAudio.duration);
});

reproductorAudio.addEventListener('timeupdate', () => {
  if (Number.isFinite(reproductorAudio.duration) && reproductorAudio.duration > 0) {
    const porcentaje = (reproductorAudio.currentTime / reproductorAudio.duration) * 100;
    barraProgresoLofi.value = porcentaje;
  }
  tiempoActualLofi.textContent = formatearTiempoAudio(reproductorAudio.currentTime);
});

setInterval(() => {
  if (estaReproduciendo && !reproductorAudio.paused) {
    estadisticas.segundosLofi++;
    guardarEstadisticas();
    actualizarVistaEstadisticas();
  }
}, 1000);

barraProgresoLofi.addEventListener('input', () => {
  if (Number.isFinite(reproductorAudio.duration) && reproductorAudio.duration > 0) {
    reproductorAudio.currentTime = (barraProgresoLofi.value / 100) * reproductorAudio.duration;
  }
});

reproductorAudio.addEventListener('ended', () => {
  estadisticas.pistasLofiCompletadas = (estadisticas.pistasLofiCompletadas || 0) + 1;
  guardarEstadisticas();
  cargarPista(indiceCancionActual + 1);
  reproducirPistaActual();
});

async function refrescarEstadisticasRemotas() {
  if (!Sesion.estaAutenticado()) return;
  try {
    estadisticasRemotas = await Api.obtenerEstadisticas();
    estadisticasRemotas.segundosEnfoqueTotal += enfoquePendiente;
    estadisticasRemotas.segundosEnfoqueHoy += enfoquePendiente;
    estadisticasRemotas.segundosEnfoqueSemana += enfoquePendiente;
    actualizarVistaEstadisticas();
  } catch (e) {
  }
}

function registrarSegundoDeEnfoque() {
  if (Sesion.estaAutenticado() && estadisticasRemotas) {
    estadisticasRemotas.segundosEnfoqueTotal++;
    estadisticasRemotas.segundosEnfoqueHoy++;
    estadisticasRemotas.segundosEnfoqueSemana++;
    enfoquePendiente++;
    if (enfoquePendiente >= 60) vaciarEnfoquePendiente();
  } else {
    estadisticas.segundosEnfoque++;
    const hoy = obtenerFechaHoyISO();
    estadisticas.enfoquePorDia[hoy] = (estadisticas.enfoquePorDia[hoy] || 0) + 1;
    guardarEstadisticas();
  }
  actualizarVistaEstadisticas();
}

async function vaciarEnfoquePendiente({ keepalive = false } = {}) {
  if (enviandoEnfoque || enfoquePendiente <= 0 || !Sesion.estaAutenticado()) return;

  const aEnviar = Math.min(enfoquePendiente, 3600);
  enviandoEnfoque = true;
  enfoquePendiente -= aEnviar;
  try {
    const respuesta = await Api.sumarEnfoque(aEnviar, { keepalive });
    if (Sesion.estaAutenticado()) {
      respuesta.segundosEnfoqueTotal += enfoquePendiente;
      respuesta.segundosEnfoqueHoy += enfoquePendiente;
      respuesta.segundosEnfoqueSemana += enfoquePendiente;
      estadisticasRemotas = respuesta;
    }
  } catch (e) {
    enfoquePendiente += aEnviar;
  } finally {
    enviandoEnfoque = false;
  }
}

setInterval(() => vaciarEnfoquePendiente(), 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') vaciarEnfoquePendiente({ keepalive: true });
});
window.addEventListener('pagehide', () => vaciarEnfoquePendiente({ keepalive: true }));

Sesion.antesDeCerrar = () => vaciarEnfoquePendiente();

async function recargarTareasDelServidor() {
  try {
    taskManager.reemplazarTareas(await Api.listarTareas());
    renderizarTareas();
  } catch (e) {
  }
}

taskManager.alCambiarEstado = async (tarea) => {
  if (!Sesion.estaAutenticado()) return;
  try {
    Object.assign(tarea, await Api.cambiarEstadoTarea(tarea.id, tarea.estado));
    refrescarEstadisticasRemotas();
    actualizarVistaEstadisticas();
  } catch (e) {
    if (e.status !== 401) avisarError(e, 'No se pudo guardar el cambio en el servidor');
    recargarTareasDelServidor();
  }
};

async function entrarModoCuenta() {
  taskManager.persistirLocal = false;
  estadisticasRemotas = null;
  enfoquePendiente = 0;

  try {
    const [tareas, estadisticasInicio] = await Promise.all([Api.listarTareas(), Api.registrarAcceso()]);
    taskManager.reemplazarTareas(tareas);
    estadisticasRemotas = estadisticasInicio;
    renderizarTareas();
    await ofrecerImportarTareasLocales();
  } catch (e) {
    if (e.status === 401) return;
    renderizarTareas();
    const r = await Swal.fire({
      icon: 'error',
      title: 'No se pudo sincronizar con el servidor',
      text: e.message,
      showCancelButton: true,
      confirmButtonText: 'Reintentar',
      cancelButtonText: 'Seguir sin conexión'
    });
    if (r.isConfirmed) return entrarModoCuenta();
  }
  renderizarTareas();
}

function salirModoCuenta() {
  taskManager.persistirLocal = true;
  estadisticasRemotas = null;
  enfoquePendiente = 0;
  juegoBaloncesto.cancelar();
  taskManager.tasks = [];
  taskManager.currentId = 0;
  taskManager.cargarDesdeLocalStorage();
  renderizarTareas();
}

async function ofrecerImportarTareasLocales() {
  const usuario = Sesion.usuario;
  if (!usuario) return;
  const clave = `tareas_locales_importadas_${usuario.id}`;
  if (localStorage.getItem(clave)) return;

  let locales = [];
  try {
    locales = JSON.parse(localStorage.getItem('lista_tareas') || '[]');
  } catch (e) {
    locales = [];
  }
  if (!Array.isArray(locales) || locales.length === 0) {
    localStorage.setItem(clave, '1');
    return;
  }

  const decision = await Swal.fire({
    icon: 'question',
    title: 'Tienes tareas guardadas en este navegador',
    text: `Encontré ${locales.length} tarea(s) creadas sin sesión. ¿Quieres importarlas a tu cuenta?`,
    showCancelButton: true,
    confirmButtonText: 'Sí, importar',
    cancelButtonText: 'No, gracias'
  });
  localStorage.setItem(clave, '1');
  if (!decision.isConfirmed) return;

  let importadas = 0;
  let fallidas = 0;
  for (const t of locales) {
    try {
      let creada = await Api.crearTarea({
        nombre: String(t.nombre || t.name || '').trim(),
        descripcion: String(t.descripcion || t.description || '').trim(),
        fecha: t.fecha || t.dueDate,
        categoria: t.categoria || 'Desarrollo',
        prioridad: t.prioridad || 'Media'
      });
      if (t.estado === 'Completada') creada = await Api.cambiarEstadoTarea(creada.id, 'Completada');
      taskManager.tasks.push(creada);
      importadas++;
    } catch (e) {
      fallidas++;
    }
  }
  taskManager.reemplazarTareas(taskManager.tasks);
  refrescarEstadisticasRemotas();
  renderizarTareas();
  Swal.fire({
    icon: fallidas ? 'warning' : 'success',
    title: `${importadas} tarea(s) importada(s)`,
    text: fallidas ? `${fallidas} no se pudieron importar (datos inválidos).` : 'Ya están en tu cuenta.',
    timer: 2600,
    showConfirmButton: false
  });
}

async function onCambioSesion(usuario) {
  salirDeEdicion();
  if (usuario) {
    await entrarModoCuenta();
  } else {
    salirModoCuenta();
  }
  actualizarSeccionCuentaConfig();
}
Sesion.alCambiar(onCambioSesion);

function actualizarSeccionCuentaConfig() {
  const seccion = document.getElementById('seccion-cuenta-config');
  const usuario = Sesion.usuario;
  seccion.classList.toggle('d-none', !Sesion.estaAutenticado());
  if (!usuario) return;
  document.getElementById('cfg-cuenta-email').textContent = usuario.email;
  document.getElementById('cfg-alertas-correo').checked = !!usuario.alertasCorreo;
  document.getElementById('cfg-mostrar-ranking').checked = !!usuario.mostrarEnRanking;
}

document.getElementById('modal-configuracion').addEventListener('show.bs.modal', actualizarSeccionCuentaConfig);

async function guardarPreferenciasDeCuenta() {
  if (!Sesion.estaAutenticado()) return;
  const alertasCorreo = document.getElementById('cfg-alertas-correo').checked;
  const mostrarEnRanking = document.getElementById('cfg-mostrar-ranking').checked;
  try {
    Sesion.actualizarUsuarioLocal(await Api.actualizarPerfil({ alertasCorreo, mostrarEnRanking }));
    refrescarEstadisticasRemotas();
  } catch (e) {
    if (e.status !== 401) avisarError(e, 'No se pudieron guardar tus preferencias de cuenta');
  }
}

document.getElementById('btn-probar-alertas').addEventListener('click', async (evento) => {
  const boton = evento.currentTarget;
  boton.disabled = true;
  try {
    const r = await Api.probarAlertas();
    Swal.fire({ icon: 'success', title: 'Correo enviado', text: `Revisa la bandeja de ${r.destino}.`, timer: 2500, showConfirmButton: false });
  } catch (e) {
    avisarError(e, 'No se pudo enviar el correo de prueba');
  } finally {
    boton.disabled = false;
  }
});

function fechaLocalISO(fecha) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

function tareasCompletadasHoy() {
  const hoy = obtenerFechaHoyISO();
  return taskManager.tasks.filter(t =>
    t.estado === 'Completada' && t.completadaEn && fechaLocalISO(new Date(t.completadaEn)) === hoy
  ).length;
}

function pintarBarraMeta(idBarra, idTexto, actual, meta, unidad) {
  const barra = document.getElementById(idBarra);
  const texto = document.getElementById(idTexto);
  if (meta > 0) {
    barra.style.width = `${Math.min(100, Math.round((actual / meta) * 100))}%`;
    barra.classList.toggle('meta-cumplida', actual >= meta);
    texto.textContent = `${actual} / ${meta}${unidad}`;
  } else {
    barra.style.width = '0%';
    barra.classList.remove('meta-cumplida');
    texto.textContent = `${actual}${unidad} · sin meta`;
  }
}

function actualizarMetasDiarias() {
  const datos = datosEstadisticasActivas();
  const minutosHoy = Math.floor(datos.enfoqueHoy / 60);
  const tareasHoy = tareasCompletadasHoy();
  const metaMin = Number(configuracion.metaEnfoqueMin) || 0;
  const metaTareas = Number(configuracion.metaTareasDia) || 0;

  pintarBarraMeta('meta-enfoque-barra', 'meta-enfoque-texto', minutosHoy, metaMin, ' min');
  pintarBarraMeta('meta-tareas-barra', 'meta-tareas-texto', tareasHoy, metaTareas, '');

  const partes = [`${minutosHoy}${metaMin ? ' / ' + metaMin : ''} min de enfoque`, `${tareasHoy}${metaTareas ? ' / ' + metaTareas : ''} tarea(s)`];
  document.getElementById('meta-diaria-linea').textContent = `🎯 Hoy: ${partes.join(' · ')}`;

  avisarMetasCumplidas(minutosHoy >= metaMin && metaMin > 0, tareasHoy >= metaTareas && metaTareas > 0);
}

function avisarMetasCumplidas(enfoqueCumplido, tareasCumplidas) {
  const hoy = obtenerFechaHoyISO();
  const revisar = (cumplida, clave, mensaje) => {
    if (!cumplida || localStorage.getItem(clave) === hoy) return;
    localStorage.setItem(clave, hoy);
    if (metasInicializadas) {
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: mensaje, timer: 3500, showConfirmButton: false });
    }
  };
  revisar(enfoqueCumplido, 'meta_enfoque_cumplida', '🎯 ¡Meta de enfoque de hoy cumplida!');
  revisar(tareasCumplidas, 'meta_tareas_cumplida', '🏀 ¡Meta de tareas de hoy cumplida!');
  metasInicializadas = true;
}

function mostrarResumenDiario() {
  const datos = datosEstadisticasActivas();
  const hoy = obtenerFechaHoyISO();
  const pendientes = taskManager.tasks.filter(t => t.estado !== 'Completada');
  const vencenHoy = pendientes.filter(t => (t.fecha || t.dueDate) === hoy);
  const vencidas = pendientes.filter(t => (t.fecha || t.dueDate) < hoy);
  const minutosHoy = Math.floor(datos.enfoqueHoy / 60);
  const metaMin = Number(configuracion.metaEnfoqueMin) || 0;
  const metaTareas = Number(configuracion.metaTareasDia) || 0;

  const lista = (titulo, tareas) => tareas.length
    ? `<p class="mb-1 mt-3 fw-semibold">${titulo}</p><ul class="text-start small mb-0">${tareas.slice(0, 5).map(t => `<li>${escaparHtml(t.nombre || t.name)}</li>`).join('')}</ul>`
    : '';

  Swal.fire({
    title: '📅 Resumen de hoy',
    html: `
      <p class="mb-1">⏱ Enfoque: <strong>${minutosHoy}${metaMin ? ' / ' + metaMin : ''} min</strong></p>
      <p class="mb-1">🏀 Tareas completadas: <strong>${tareasCompletadasHoy()}${metaTareas ? ' / ' + metaTareas : ''}</strong></p>
      <p class="mb-0">📋 Pendientes: <strong>${pendientes.length}</strong></p>
      ${lista('⚠ Vencidas', vencidas)}
      ${lista('⏰ Vencen hoy', vencenHoy)}`,
    confirmButtonText: 'Entendido',
    confirmButtonColor: configuracion.colorAcento
  });
}

function comprobarResumenDiario() {
  if (!configuracion.resumenDiario) return;
  const ahora = new Date();
  const [hora, minuto] = String(configuracion.horaResumen || '18:00').split(':').map(Number);
  if (ahora.getHours() * 60 + ahora.getMinutes() < hora * 60 + (minuto || 0)) return;

  const hoy = obtenerFechaHoyISO();
  if (localStorage.getItem('resumen_diario_fecha') === hoy) return;
  localStorage.setItem('resumen_diario_fecha', hoy);
  mostrarResumenDiario();
}

document.addEventListener('DOMContentLoaded', () => {
  sincronizarFormularioConfiguracion();
  aplicarTemaVisual();
  if (Sesion.estaAutenticado()) {
    taskManager.persistirLocal = false;
  } else {
    taskManager.cargarDesdeLocalStorage();
  }
  renderizarTareas();
  actualizarPantallaPomodoro();
  cargarPista(indiceCancionActual);
  actualizarEstadoVisualLofi();
  actualizarVistaEstadisticas();

  if (Sesion.estaAutenticado()) {
    actualizarSeccionCuentaConfig();
    entrarModoCuenta();
  }

  comprobarResumenDiario();
  setInterval(comprobarResumenDiario, 60000);
});
