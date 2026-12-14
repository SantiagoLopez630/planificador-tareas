const Ranking = (() => {
  const el = id => document.getElementById(id);
  let cargando = false;

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function fechaCorta(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${String(d).padStart(2, '0')} ${MESES[m - 1]}`;
  }

  function mensaje(contenedor, texto, { boton, accion } = {}) {
    contenedor.replaceChildren();
    const caja = document.createElement('div');
    caja.className = 'ranking-mensaje text-center text-muted small py-4';
    const p = document.createElement('p');
    p.className = 'mb-2';
    p.textContent = texto;
    caja.appendChild(p);
    if (boton) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm btn-boton-personalizado';
      b.textContent = boton;
      b.addEventListener('click', accion);
      caja.appendChild(b);
    }
    contenedor.appendChild(caja);
  }

  function crearFila(entrada) {
    const fila = document.createElement('div');
    fila.className = 'ranking-fila' + (entrada.esUsuarioActual ? ' ranking-fila-yo' : '');

    const pos = document.createElement('span');
    pos.className = 'ranking-pos' + (entrada.posicion <= 3 ? ` ranking-pos-${entrada.posicion}` : '');
    pos.textContent = entrada.posicion;

    const nombre = document.createElement('span');
    nombre.className = 'ranking-nombre';
    nombre.textContent = entrada.nombre + (entrada.esUsuarioActual ? ' (tú)' : '');

    const tiempo = document.createElement('span');
    tiempo.className = 'ranking-tiempo';
    tiempo.textContent = entrada.tiempo;

    fila.append(pos, Sesion.crearAvatar(entrada.nombre, entrada.avatarUrl, 40), nombre, tiempo);
    return fila;
  }

  async function cargar() {
    const contenido = el('ranking-contenido');
    const rango = el('ranking-rango-fechas');

    if (!Sesion.estaAutenticado()) {
      rango.textContent = '';
      return mensaje(contenido, 'Inicia sesión para ver el ranking semanal y competir con otros usuarios.', {
        boton: 'Iniciar sesión',
        accion: () => Sesion.abrirModal()
      });
    }
    if (cargando) return;
    cargando = true;
    mensaje(contenido, 'Cargando ranking…');

    try {
      if (typeof vaciarEnfoquePendiente === 'function') await vaciarEnfoquePendiente();
      const datos = await Api.obtenerRanking();
      rango.textContent = `Semana del ${fechaCorta(datos.inicioSemana)} al ${fechaCorta(datos.finSemana)} · ${datos.totalParticipantes} participante(s)`;

      if (!datos.entradas.length) {
        return mensaje(contenido, 'Todavía nadie ha acumulado tiempo de enfoque esta semana. ¡Inicia un Pomodoro y sé el primero!');
      }

      const cabecera = document.createElement('div');
      cabecera.className = 'ranking-cabecera';
      cabecera.innerHTML = '<span>USUARIO</span><span>TIEMPO (HH:MM)</span>';

      const lista = document.createElement('div');
      lista.className = 'ranking-lista';
      datos.entradas.forEach(e => lista.appendChild(crearFila(e)));

      const pie = document.createElement('div');
      pie.className = 'ranking-pie small text-muted';
      if (datos.miPosicion) {
        pie.textContent = `Tu posición: #${datos.miPosicion} · ${datos.miTiempo}`;
      } else {
        pie.textContent = 'Aún no apareces esta semana: acumula tiempo de enfoque (y revisa que "Aparecer en el ranking" esté activo en Opciones).';
      }
      contenido.replaceChildren(cabecera, lista, pie);
    } catch (e) {
      mensaje(contenido, e.message || 'No se pudo cargar el ranking.', { boton: 'Reintentar', accion: cargar });
    } finally {
      cargando = false;
    }
  }

  el('btn-ranking-refrescar').addEventListener('click', cargar);
  Sesion.alCambiar(() => {
    if (!el('vista-stats-ranking').classList.contains('d-none')) cargar();
  });

  return { cargar };
})();
