const Sesion = (() => {
  const oyentes = [];
  let usuario = Api.getToken() ? Api.usuarioGuardado() : null;
  let modal = null;

  const el = id => document.getElementById(id);
  const zonaHoraria = () => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch (e) {
      return undefined;
    }
  };

  function avisar() {
    oyentes.forEach(fn => fn(usuario));
  }

  function establecerUsuario(u) {
    usuario = u;
    renderizarZonaSesion();
    avisar();
  }

  function iniciales(nombre) {
    const partes = String(nombre || '?').trim().split(/\s+/).filter(Boolean);
    return ((partes[0] || '?')[0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  }

  function colorDeNombre(nombre) {
    let h = 0;
    for (const c of String(nombre)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h}, 55%, 45%)`;
  }

  function crearAvatar(nombre, avatarUrl, tam = 32) {
    const caja = document.createElement('span');
    caja.className = 'avatar-usuario';
    caja.style.width = caja.style.height = `${tam}px`;
    caja.style.fontSize = `${Math.round(tam * 0.4)}px`;

    const ponerIniciales = () => {
      caja.textContent = iniciales(nombre);
      caja.style.backgroundColor = colorDeNombre(nombre);
    };

    if (avatarUrl) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        img.remove();
        ponerIniciales();
      });
      caja.appendChild(img);
    } else {
      ponerIniciales();
    }
    return caja;
  }

  function renderizarZonaSesion() {
    const zona = el('zona-sesion');
    if (!zona) return;
    zona.replaceChildren();

    if (!usuario) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-dark btn-sm';
      btn.id = 'btn-abrir-login';
      btn.textContent = '👤 Iniciar sesión';
      btn.addEventListener('click', abrirModal);
      zona.appendChild(btn);
      return;
    }

    const grupo = document.createElement('div');
    grupo.className = 'dropdown';

    const disparador = document.createElement('button');
    disparador.type = 'button';
    disparador.className = 'btn btn-sm btn-light border d-flex align-items-center gap-2 boton-usuario';
    disparador.setAttribute('data-bs-toggle', 'dropdown');
    disparador.setAttribute('aria-expanded', 'false');
    disparador.appendChild(crearAvatar(usuario.nombre, usuario.avatarUrl, 24));
    const nombre = document.createElement('span');
    nombre.className = 'd-none d-sm-inline text-truncate';
    nombre.style.maxWidth = '130px';
    nombre.textContent = usuario.nombre;
    disparador.appendChild(nombre);

    const menu = document.createElement('ul');
    menu.className = 'dropdown-menu dropdown-menu-end shadow-sm';
    menu.innerHTML = '<li><h6 class="dropdown-header"></h6></li>' +
      '<li><button type="button" class="dropdown-item" id="menu-cerrar-sesion">Cerrar sesión</button></li>';
    menu.querySelector('.dropdown-header').textContent = usuario.email;
    menu.querySelector('#menu-cerrar-sesion').addEventListener('click', cerrarSesion);

    grupo.append(disparador, menu);
    zona.appendChild(grupo);
  }

  function mostrarError(mensaje) {
    const caja = el('auth-error');
    caja.textContent = mensaje || '';
    caja.classList.toggle('d-none', !mensaje);
  }

  function cambiarPestana(cual) {
    const esLogin = cual === 'login';
    el('auth-tab-login').classList.toggle('active', esLogin);
    el('auth-tab-registro').classList.toggle('active', !esLogin);
    el('form-login').classList.toggle('d-none', !esLogin);
    el('form-registro').classList.toggle('d-none', esLogin);
    mostrarError('');
  }

  function abrirModal() {
    if (!modal) modal = new bootstrap.Modal(el('modal-auth'));
    cambiarPestana('login');
    modal.show();
  }

  function ocupado(boton, estaOcupado, textoOriginal) {
    boton.disabled = estaOcupado;
    boton.textContent = estaOcupado ? 'Un momento…' : textoOriginal;
  }

  function textoDeError(e) {
    if (e && e.errores && Object.keys(e.errores).length) return Object.values(e.errores).join(' ');
    return (e && e.message) || 'Ocurrió un error inesperado.';
  }

  const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function enviarLogin(evento) {
    evento.preventDefault();
    const email = el('login-email').value.trim();
    const password = el('login-password').value;
    if (!EMAIL_VALIDO.test(email)) return mostrarError('Escribe un correo válido.');
    if (!password) return mostrarError('Escribe tu contraseña.');

    const boton = el('btn-login-enviar');
    ocupado(boton, true);
    mostrarError('');
    try {
      const respuesta = await Api.login({ email, password });
      terminarInicioDeSesion(respuesta);
    } catch (e) {
      mostrarError(textoDeError(e));
    } finally {
      ocupado(boton, false, 'Iniciar sesión');
    }
  }

  async function enviarRegistro(evento) {
    evento.preventDefault();
    const nombre = el('registro-nombre').value.trim();
    const email = el('registro-email').value.trim();
    const password = el('registro-password').value;
    const repetir = el('registro-password2').value;

    if (nombre.length < 2) return mostrarError('Escribe tu nombre (mínimo 2 letras).');
    if (!EMAIL_VALIDO.test(email)) return mostrarError('Escribe un correo válido.');
    if (password.length < 8) return mostrarError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== repetir) return mostrarError('Las contraseñas no coinciden.');

    const boton = el('btn-registro-enviar');
    ocupado(boton, true);
    mostrarError('');
    try {
      const respuesta = await Api.registrar({ nombre, email, password, zonaHoraria: zonaHoraria() });
      terminarInicioDeSesion(respuesta);
    } catch (e) {
      mostrarError(textoDeError(e));
    } finally {
      ocupado(boton, false, 'Crear cuenta');
    }
  }

  function terminarInicioDeSesion(respuestaAuth) {
    Api.guardarSesion(respuestaAuth);
    ['login-password', 'registro-password', 'registro-password2'].forEach(id => (el(id).value = ''));
    if (modal) modal.hide();
    establecerUsuario(respuestaAuth.usuario);
    Swal.fire({
      toast: true, position: 'top-end', icon: 'success',
      title: `¡Hola, ${respuestaAuth.usuario.nombre}!`, timer: 1800, showConfirmButton: false
    });
  }

  let antesDeCerrar = null;

  async function cerrarSesion() {
    if (antesDeCerrar) {
      try {
        await antesDeCerrar();
      } catch (e) {
      }
    }
    Api.limpiarSesionLocal();
    establecerUsuario(null);
    Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'Sesión cerrada', timer: 1500, showConfirmButton: false });
  }

  function iniciar() {
    el('auth-tab-login').addEventListener('click', () => cambiarPestana('login'));
    el('auth-tab-registro').addEventListener('click', () => cambiarPestana('registro'));
    el('form-login').addEventListener('submit', enviarLogin);
    el('form-registro').addEventListener('submit', enviarRegistro);

    Api.alExpirarSesion(() => {
      if (usuario) {
        establecerUsuario(null);
        Swal.fire({ toast: true, position: 'top-end', icon: 'warning', title: 'Tu sesión venció. Inicia sesión de nuevo.', timer: 3000, showConfirmButton: false });
      }
    });

    renderizarZonaSesion();
  }

  iniciar();

  return {
    get usuario() { return usuario; },
    estaAutenticado: () => !!usuario && !!Api.getToken(),
    alCambiar: fn => oyentes.push(fn),
    abrirModal,
    cerrarSesion,
    set antesDeCerrar(fn) { antesDeCerrar = fn; },
    actualizarUsuarioLocal(u) {
      usuario = u;
      localStorage.setItem('planificador_usuario', JSON.stringify(u));
      renderizarZonaSesion();
    },
    crearAvatar
  };
})();
