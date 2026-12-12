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
  temaColor: 'pastel',
  modoOscuroCorriendo: false,
  inicioSemana: 'Lunes'
};

let configuracion = {
  ...configuracionPorDefecto,
  ...(JSON.parse(localStorage.getItem(CLAVE_CONFIGURACION) || '{}'))
};

function guardarConfiguracion() {
  localStorage.setItem(CLAVE_CONFIGURACION, JSON.stringify(configuracion));
}

function aplicarTemaVisual() {
  document.body.classList.remove('tema-terracota', 'tema-azul');
  if (configuracion.temaColor === 'terracota') {
    document.body.classList.add('tema-terracota');
  } else if (configuracion.temaColor === 'azul') {
    document.body.classList.add('tema-azul');
  }

  document.querySelectorAll('.color-swatch').forEach(btn => {
    btn.classList.toggle('activo', btn.dataset.tema === configuracion.temaColor);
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
        tareasEliminadas: 0
      };

  if (!Array.isArray(stats.diasAccedidos)) {
    stats.diasAccedidos = [hoy];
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
  localStorage.setItem(CLAVE_ESTADISTICAS, JSON.stringify(datos));
}

function formatearHorasMinutos(totalSegundos) {
  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

function actualizarVistaEstadisticas() {
  const totalMinutosEnfoque = Math.floor(estadisticas.segundosEnfoque / 60);
  const horasDecimales = (estadisticas.segundosEnfoque / 3600).toFixed(1);

  document.getElementById('stat-horas-enfoque').textContent = `${horasDecimales}h`;
  document.getElementById('stat-minutos-enfoque').textContent = `${totalMinutosEnfoque} min acumulados`;
  document.getElementById('stat-dias-acceso').textContent = estadisticas.diasAccedidos.length;
  document.getElementById('stat-racha-dias').textContent = estadisticas.rachaDias;
  document.getElementById('stat-tiempo-hhmm').textContent = formatearHorasMinutos(estadisticas.segundosEnfoque);

  document.getElementById('stat-lofi-tiempo').textContent = formatearHorasMinutos(estadisticas.segundosLofi);
  document.getElementById('stat-lofi-pistas').textContent = estadisticas.pistasLofiCompletadas;
  document.getElementById('stat-lofi-subidas').textContent = pistasSubidasUsuario.length;
  document.getElementById('stat-lofi-ultima').textContent = `Última pista: ${estadisticas.ultimaPistaLofi}`;

  const completadas = taskManager.tasks.filter(t => t.estado === 'Completada').length;
  const pendientes = taskManager.tasks.filter(t => t.estado !== 'Completada').length;

  document.getElementById('stat-tareas-completadas').textContent = completadas;
  document.getElementById('stat-tareas-pendientes').textContent = pendientes;
  document.getElementById('stat-tareas-eliminadas').textContent = estadisticas.tareasEliminadas || 0;
}

const tabSummary = document.getElementById('tab-stats-summary');
const tabLofi = document.getElementById('tab-stats-lofi');
const tabTareas = document.getElementById('tab-stats-tareas');

const vistaSummary = document.getElementById('vista-stats-summary');
const vistaLofi = document.getElementById('vista-stats-lofi');
const vistaTareas = document.getElementById('vista-stats-tareas');

function cambiarPestanaEstadisticas(pestanaActiva) {
  tabSummary.classList.toggle('activa', pestanaActiva === 'summary');
  tabLofi.classList.toggle('activa', pestanaActiva === 'lofi');
  tabTareas.classList.toggle('activa', pestanaActiva === 'tareas');

  vistaSummary.classList.toggle('d-none', pestanaActiva !== 'summary');
  vistaLofi.classList.toggle('d-none', pestanaActiva !== 'lofi');
  vistaTareas.classList.toggle('d-none', pestanaActiva !== 'tareas');

  actualizarVistaEstadisticas();
}

tabSummary.addEventListener('click', () => cambiarPestanaEstadisticas('summary'));
tabLofi.addEventListener('click', () => cambiarPestanaEstadisticas('lofi'));
tabTareas.addEventListener('click', () => cambiarPestanaEstadisticas('tareas'));

function validFormFieldInput(datos) {
  if (!datos.nombre || datos.nombre.trim() === "") {
    Swal.fire({
      icon: 'warning',
      title: 'Campo incompleto',
      text: 'El nombre de la tarea no puede estar vacío.',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  if (!datos.descripcion || datos.descripcion.trim() === "") {
    Swal.fire({
      icon: 'warning',
      title: 'Campo incompleto',
      text: 'La descripción de la tarea no puede estar vacía.',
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

  if (!datos.fecha) {
    Swal.fire({
      icon: 'warning',
      title: 'Fecha requerida',
      text: 'Debe ingresar una fecha límite válida.',
      confirmButtonColor: '#68B0AB'
    });
    return false;
  }

  return true;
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
    <div class="card mb-2 ${claseBorde} shadow-sm tarea-item tarjeta-arrastrable"
         draggable="true"
         data-task-id="${tarea.id}">
      <div class="card-body p-3" data-task-id="${tarea.id}">
        <div class="d-flex justify-content-between align-items-start mb-1">
          <h6 class="card-title m-0 fw-bold" style="${estiloTextoNombre}">🏀 ${nombreTarea}</h6>
          <div>
            <span class="badge ${claseBadgeCategoria}">${categoriaTarea}</span>
            <span class="badge ${claseBadgePrioridad}">${prioridadTarea}</span>
          </div>
        </div>
        <p class="card-text text-muted small mb-2">${descripcionTarea}</p>
        <div class="d-flex justify-content-between align-items-center" data-task-id="${tarea.id}">
          <small class="fw-bold text-muted">Vence: ${fechaTarea}</small>
          <div class="d-flex gap-1 align-items-center" data-task-id="${tarea.id}">
            <button type="button" class="btn ${claseBotonEstado} btn-sm boton-estado" data-task-id="${tarea.id}">${textoBotonEstado}</button>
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
        <div class="badge-categoria-mini">${categoriaTarea}</div>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex justify-content-between align-items-center">
            <span class="fw-semibold text-dark text-truncate">${nombreTarea}</span>
            <span class="small fw-semibold text-success ms-2">Completada</span>
          </div>
          <div class="small text-muted">${fechaTarea}</div>
          <div class="barra-completada-verde"></div>
        </div>
        <div class="d-flex align-items-center gap-1">
          <button type="button" class="btn btn-sm btn-light border boton-estado" data-task-id="${tarea.id}" title="Devolver a pendientes">↩</button>
          <button type="button" class="btn btn-sm btn-outline-danger delete-button" data-task-id="${tarea.id}" title="Eliminar">✕</button>
          <span class="check-completado" title="Tarea completada">✓</span>
        </div>
      </div>
    `;
  });

  activarEventosArrastre();
  actualizarVistaEstadisticas();
}

function activarEventosArrastre() {
  const tarjetas = document.querySelectorAll('.tarjeta-arrastrable');
  tarjetas.forEach(tarjeta => {
    tarjeta.addEventListener('dragstart', (e) => {
      tarjeta.classList.add('tarjeta-arrastrando');
      e.dataTransfer.setData('text/plain', tarjeta.dataset.taskId);
    });

    tarjeta.addEventListener('dragend', () => {
      tarjeta.classList.remove('tarjeta-arrastrando');
    });
  });
}

const zonaCanasta = document.getElementById('zona-canasta');

zonaCanasta.addEventListener('dragover', (e) => {
  e.preventDefault();
  zonaCanasta.classList.add('sobre-aro');
});

zonaCanasta.addEventListener('dragleave', () => {
  zonaCanasta.classList.remove('sobre-aro');
});

zonaCanasta.addEventListener('drop', (e) => {
  e.preventDefault();
  zonaCanasta.classList.remove('sobre-aro');

  const taskId = e.dataTransfer.getData('text/plain');
  if (taskId) {
    taskManager.completarTarea(taskId);
    renderizarTareas();

    Swal.fire({
      icon: 'success',
      title: '¡Canasta! 🏀',
      text: 'Tarea encestada y marcada como completada.',
      timer: 1300,
      showConfirmButton: false
    });
  }
});

function manejarAccionesLista(event) {
  const elementoTarjeta = event.target.closest('[data-task-id]');
  const taskId = elementoTarjeta ? Number(elementoTarjeta.dataset.taskId) : null;
  if (taskId === null) return;

  if (event.target.classList.contains('boton-estado')) {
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
    }).then((resultado) => {
      if (resultado.isConfirmed) {
        taskManager.deleteTask(taskId);
        taskManager.save();
        estadisticas.tareasEliminadas = (estadisticas.tareasEliminadas || 0) + 1;
        guardarEstadisticas();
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

newTaskForm.addEventListener('submit', function(event) {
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

  taskManager.addTask(name, description, dueDate, status, category, priority);
  taskManager.save();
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
        estadisticas.segundosEnfoque++;
        guardarEstadisticas();
        actualizarVistaEstadisticas();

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
}

document.getElementById('cfg-volumen-alarma').addEventListener('input', (e) => {
  document.getElementById('lbl-volumen-alarma').textContent = e.target.value;
});

document.querySelectorAll('.color-swatch').forEach(btn => {
  btn.addEventListener('click', () => {
    configuracion.temaColor = btn.dataset.tema;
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

  guardarConfiguracion();
  aplicarTemaVisual();

  if (!estaCorriendo) {
    segundosRestantes = obtenerMinutosPorModo(modoActual) * 60;
    actualizarPantallaPomodoro();
  }

  renderizarTareas();
});


const CLAVE_PISTAS_LOFI_USUARIO = 'pistas_lofi_usuario';

const pistasBaseProyecto = [
  { id: 'base-1', titulo: 'Pista 1 - Lofi Rain & Study', url: 'audio/lofi-1.mp3', origen: 'local' },
  { id: 'base-2', titulo: 'Pista 2 - Midnight Coding', url: 'audio/lofi-2.mp3', origen: 'local' },
  { id: 'base-3', titulo: 'Pista 3 - Coffee & Beats', url: 'audio/lofi-3.mp3', origen: 'local' }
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

// Bucle automático: pasa a la siguiente y al llegar al final vuelve al inicio
reproductorAudio.addEventListener('ended', () => {
  estadisticas.pistasLofiCompletadas = (estadisticas.pistasLofiCompletadas || 0) + 1;
  guardarEstadisticas();
  cargarPista(indiceCancionActual + 1);
  reproducirPistaActual();
});

document.addEventListener('DOMContentLoaded', () => {
  sincronizarFormularioConfiguracion();
  aplicarTemaVisual();
  taskManager.cargarDesdeLocalStorage();
  renderizarTareas();
  actualizarPantallaPomodoro();
  cargarPista(indiceCancionActual);
  actualizarEstadoVisualLofi();
  actualizarVistaEstadisticas();
});