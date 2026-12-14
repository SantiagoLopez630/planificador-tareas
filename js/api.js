const Api = (() => {
  const CLAVE_TOKEN = 'planificador_jwt';
  const CLAVE_USUARIO = 'planificador_usuario';

  let token = localStorage.getItem(CLAVE_TOKEN);
  const oyentesExpirada = [];

  class ApiError extends Error {
    constructor(mensaje, status = 0, errores = null) {
      super(mensaje);
      this.name = 'ApiError';
      this.status = status;
      this.errores = errores;
    }
  }

  function baseUrl() {
    return ((window.APP_CONFIG && window.APP_CONFIG.API_URL) || '').replace(/\/+$/, '');
  }

  function guardarSesion(respuestaAuth) {
    token = respuestaAuth.token;
    localStorage.setItem(CLAVE_TOKEN, token);
    localStorage.setItem(CLAVE_USUARIO, JSON.stringify(respuestaAuth.usuario));
  }

  function limpiarSesionLocal() {
    token = null;
    localStorage.removeItem(CLAVE_TOKEN);
    localStorage.removeItem(CLAVE_USUARIO);
  }

  function usuarioGuardado() {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_USUARIO) || 'null');
    } catch (e) {
      return null;
    }
  }

  async function solicitar(ruta, { metodo = 'GET', cuerpo, auth = true, keepalive = false } = {}) {
    const cabeceras = { Accept: 'application/json' };
    if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
    if (auth && token) cabeceras.Authorization = `Bearer ${token}`;

    let respuesta;
    try {
      respuesta = await fetch(baseUrl() + ruta, {
        method: metodo,
        headers: cabeceras,
        body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
        keepalive
      });
    } catch (e) {
      throw new ApiError('No se pudo conectar con el servidor. ¿Está encendido el backend?', 0);
    }

    if (respuesta.status === 204) return null;

    let datos = null;
    try {
      datos = await respuesta.json();
    } catch (e) {
    }

    if (!respuesta.ok) {
      if (respuesta.status === 401 && auth) {
        limpiarSesionLocal();
        oyentesExpirada.forEach(fn => fn());
      }
      throw new ApiError((datos && datos.mensaje) || `Error ${respuesta.status} del servidor`, respuesta.status, datos && datos.errores);
    }
    return datos;
  }

  function aTareaLocal(t) {
    return {
      id: t.id,
      name: t.nombre,
      nombre: t.nombre,
      description: t.descripcion,
      dueDate: t.fecha,
      status: t.status,
      estado: t.estado,
      categoria: t.categoria,
      prioridad: t.prioridad,
      completadaEn: t.completadaEn || null
    };
  }

  const inicioSemanaParam = () => {
    const cfg = typeof configuracion !== 'undefined' ? configuracion : null;
    return cfg && cfg.inicioSemana === 'Domingo' ? 'DOMINGO' : 'LUNES';
  };

  return {
    ApiError,

    getToken: () => token,
    usuarioGuardado,
    guardarSesion,
    limpiarSesionLocal,
    alExpirarSesion: fn => oyentesExpirada.push(fn),

    registrar: datos => solicitar('/api/auth/register', { metodo: 'POST', cuerpo: datos, auth: false }),
    login: datos => solicitar('/api/auth/login', { metodo: 'POST', cuerpo: datos, auth: false }),
    me: () => solicitar('/api/auth/me'),

    actualizarPerfil: datos => solicitar('/api/perfil', { metodo: 'PUT', cuerpo: datos }),
    probarAlertas: () => solicitar('/api/alertas/probar', { metodo: 'POST' }),

    listarTareas: async () => (await solicitar('/api/tareas')).map(aTareaLocal),
    crearTarea: async t => aTareaLocal(await solicitar('/api/tareas', { metodo: 'POST', cuerpo: t })),
    actualizarTarea: async (id, t) =>
      aTareaLocal(await solicitar(`/api/tareas/${id}`, { metodo: 'PUT', cuerpo: t })),
    cambiarEstadoTarea: async (id, estado) =>
      aTareaLocal(await solicitar(`/api/tareas/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado } })),
    eliminarTarea: id => solicitar(`/api/tareas/${id}`, { metodo: 'DELETE' }),

    obtenerEstadisticas: () => solicitar(`/api/estadisticas?inicio=${inicioSemanaParam()}`),
    registrarAcceso: () => solicitar(`/api/estadisticas/acceso?inicio=${inicioSemanaParam()}`, { metodo: 'POST' }),
    sumarEnfoque: (segundos, { keepalive = false } = {}) =>
      solicitar(`/api/estadisticas/enfoque?inicio=${inicioSemanaParam()}`, { metodo: 'POST', cuerpo: { segundos }, keepalive }),
    obtenerRanking: () => solicitar(`/api/ranking?inicio=${inicioSemanaParam()}&limite=50`)
  };
})();
