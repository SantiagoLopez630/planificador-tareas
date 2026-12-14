const BB = {
  ANCHO: 420,
  ALTO: 320,
  SUELO_Y: 296,
  RADIO: 15,
  GRAVEDAD: 1000,

  ARO: { izq: 256, der: 334, y: 150, radioExtremo: 4 },
  TABLERO: { x: 358, y: 48, ancho: 10, alto: 126 },
  POSTE: { x: 358, y: 174, ancho: 14, alto: 122 },
  RED: { alto: 54, anchoFondo: 46 },

  ANCLA: { x: 120, y: 206 },

  TIRO: { radioMax: 100, factor: 10, minimo: 12 },

  REST: { suelo: 0.62, aro: 0.55, tablero: 0.45, pared: 0.5, paredDer: 0.05 },

  PREVIEW_SEGUNDOS: 0.6
};

class JuegoBaloncesto {
  constructor(canvas, opciones = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opciones = opciones;

    this.estado = 'vacio';
    this.tarea = null;
    this.bola = this._nuevaBola(BB.ANCLA.x, BB.ANCLA.y);
    this.intentos = 0;
    this.arrastrando = false;
    this.haJalado = false;
    this.cursorSobreBola = false;

    this.reloj = 0;
    this.tEstado = 0;
    this.entrada = { desdeX: 0, desdeY: 0 };
    this.tiro = null;
    this.efectos = { redSwish: 0, aroVibra: 0, textos: [], particulas: [] };

    this.escala = 1;
    this.sprite = this._crearSpriteBalon(192);

    this._ultimoFrame = null;
    this._raf = null;

    this._bindEventos();
    this.redimensionar();

    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this.dibujar());
    }
  }

  get tareaId() {
    return this.tarea ? this.tarea.id : null;
  }

  puedeRecibirTarea() {
    return this.estado === 'vacio' || this.estado === 'apuntando';
  }

  diametroBalonCss() {
    const rect = this.canvas.getBoundingClientRect();
    return (BB.RADIO * 2 * rect.width) / BB.ANCHO;
  }

  recibirTarea(tarea, clientX, clientY) {
    if (!this.puedeRecibirTarea()) return false;

    const p = this.aMundo(clientX, clientY);
    return this._tomarTarea(tarea, p.x, p.y);
  }

  recibirTareaEnSoporte(tarea) {
    if (!this.puedeRecibirTarea()) return false;
    return this._tomarTarea(tarea, BB.ANCLA.x + 70, BB.ANCLA.y - 110);
  }

  _tomarTarea(tarea, mundoX, mundoY) {
    const anterior = this.tarea;
    if (anterior && String(anterior.id) !== String(tarea.id)) {
      this.opciones.onCancelar && this.opciones.onCancelar(anterior.id);
    }

    this.tarea = { id: tarea.id, nombre: tarea.nombre };
    this.intentos = 0;
    this.haJalado = false;
    this.arrastrando = false;
    this.tiro = null;

    this.entrada = {
      desdeX: Math.max(BB.RADIO, Math.min(BB.ANCHO - BB.RADIO, mundoX)),
      desdeY: Math.max(BB.RADIO, Math.min(BB.SUELO_Y - BB.RADIO, mundoY))
    };
    this.bola = this._nuevaBola(this.entrada.desdeX, this.entrada.desdeY);
    this._cambiarEstado('entrando');
    this.opciones.onCambioTarea && this.opciones.onCambioTarea(this.tarea.id);
    this._solicitarFrame();
    return true;
  }

  cancelar() {
    if (!this.tarea) return;
    if (this.estado === 'volando' || this.estado === 'encestado') return;
    const id = this.tarea.id;
    this.tarea = null;
    this.arrastrando = false;
    this._cambiarEstado('vacio');
    this.opciones.onCancelar && this.opciones.onCancelar(id);
    this.opciones.onCambioTarea && this.opciones.onCambioTarea(null);
  }

  aMundo(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * BB.ANCHO,
      y: ((clientY - rect.top) / rect.height) * BB.ALTO
    };
  }

  redimensionar() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round((rect.width * dpr * BB.ALTO) / BB.ANCHO);
    this.escala = this.canvas.width / BB.ANCHO;
    this.dibujar();
  }

  iniciar() {
    this.dibujar();
  }

  _solicitarFrame() {
    if (this._raf || typeof requestAnimationFrame === 'undefined') return;
    this._raf = requestAnimationFrame((t) => this._frame(t));
  }

  _frame(ahora) {
    this._raf = null;
    const dt = this._ultimoFrame === null ? 0 : (ahora - this._ultimoFrame) / 1000;
    this._ultimoFrame = ahora;

    this.avanzar(dt);
    this.dibujar();

    if (this._necesitaAnimar()) {
      this._solicitarFrame();
    } else {
      this._ultimoFrame = null;
    }
  }

  _necesitaAnimar() {
    const e = this.efectos;
    return (
      this.estado === 'entrando' ||
      this.estado === 'volando' ||
      this.estado === 'encestado' ||
      this.estado === 'fallado' ||
      this.arrastrando ||
      e.redSwish > 0.01 ||
      e.aroVibra > 0.01 ||
      e.textos.length > 0 ||
      e.particulas.length > 0
    );
  }

  avanzar(dtReal) {
    const dt = Math.min(Math.max(dtReal, 0), 0.05);
    this.reloj += dt;
    this.tEstado += dt;

    switch (this.estado) {
      case 'entrando': {
        const t = Math.min(1, this.tEstado / 0.3);
        const k = 1 - Math.pow(1 - t, 3);
        this.bola.x = this.entrada.desdeX + (BB.ANCLA.x - this.entrada.desdeX) * k;
        this.bola.y = this.entrada.desdeY + (BB.ANCLA.y - this.entrada.desdeY) * k;
        this.bola.alpha = Math.min(1, this.bola.alpha + dt * 6);
        if (t >= 1) {
          this.bola.x = BB.ANCLA.x;
          this.bola.y = BB.ANCLA.y;
          this._cambiarEstado('apuntando');
        }
        break;
      }
      case 'volando':
      case 'encestado': {
        const pasos = Math.max(1, Math.ceil(dt / (1 / 120)));
        const h = dt / pasos;
        for (let i = 0; i < pasos; i++) this._pasoFisico(h);
        this.tiro.tiempo += dt;
        this._comprobarFinDeTiro();
        break;
      }
      case 'fallado': {
        this.bola.alpha = Math.max(0, 1 - this.tEstado / 0.35);
        if (this.tEstado >= 0.45) this._reiniciarEnAncla();
        break;
      }
      default:
        break;
    }

    this._actualizarEfectos(dt);
  }

  _actualizarEfectos(dt) {
    const e = this.efectos;
    e.redSwish = Math.max(0, e.redSwish - dt * 1.1);
    e.aroVibra = Math.max(0, e.aroVibra - dt * 2.2);

    e.textos = e.textos.filter((t) => {
      t.edad += dt;
      t.y -= 22 * dt;
      return t.edad < t.vida;
    });

    e.particulas = e.particulas.filter((p) => {
      p.edad += dt;
      p.vy += 700 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.edad < p.vida;
    });
  }

  _nuevaBola(x, y) {
    return { x, y, vx: 0, vy: 0, rot: 0, omega: 0, alpha: 1 };
  }

  _cambiarEstado(nuevo) {
    this.estado = nuevo;
    this.tEstado = 0;
    this._solicitarFrame();
  }

  _lanzar() {
    const b = this.bola;
    const v = this._velocidadDeTiro();
    b.vx = v.vx;
    b.vy = v.vy;
    b.omega = (b.vx / BB.RADIO) * 0.5;
    this.intentos += 1;
    this.tiro = {
      tiempo: 0,
      encestado: false,
      rebotesSuelo: 0,
      tocoAro: false,
      yAnterior: b.y,
      aroTocadoEn: -1
    };
    this.arrastrando = false;
    this._cambiarEstado('volando');
    this.opciones.onSonido && this.opciones.onSonido('lanzar', Math.min(1, Math.hypot(v.vx, v.vy) / 800));
  }

  _velocidadDeTiro() {
    const b = this.bola;
    return {
      vx: (BB.ANCLA.x - b.x) * BB.TIRO.factor,
      vy: (BB.ANCLA.y - b.y) * BB.TIRO.factor
    };
  }

  _pasoFisico(h) {
    const b = this.bola;
    const T = this.tiro;
    T.yAnterior = b.y;

    b.vy += BB.GRAVEDAD * h;

    if (this._dentroDeRed(b)) {
      const f = Math.exp(-3.2 * h);
      b.vx *= f;
      b.vy *= Math.exp(-1.4 * h);
    }

    b.x += b.vx * h;
    b.y += b.vy * h;
    b.rot += b.omega * h;

    if (b.x < BB.RADIO) {
      b.x = BB.RADIO;
      b.vx = Math.abs(b.vx) * BB.REST.pared;
    } else if (b.x > BB.ANCHO - BB.RADIO) {
      b.x = BB.ANCHO - BB.RADIO;
      b.vx = -Math.abs(b.vx) * BB.REST.paredDer;
    }

    if (b.y > BB.SUELO_Y - BB.RADIO) {
      b.y = BB.SUELO_Y - BB.RADIO;
      if (b.vy > 60) {
        T.rebotesSuelo += 1;
        this.opciones.onSonido && this.opciones.onSonido('rebote', Math.min(1, b.vy / 600));
      }
      b.vy = b.vy > 40 ? -b.vy * BB.REST.suelo : 0;
      b.vx *= 0.94;
      b.omega = b.vx / BB.RADIO;
    }

    this._chocarRect(BB.TABLERO, BB.REST.tablero, 'tablero');
    this._chocarRect(BB.POSTE, BB.REST.pared, 'tablero');

    const aro = BB.ARO;
    this._chocarCirculo(aro.izq, aro.y, aro.radioExtremo, BB.REST.aro);
    this._chocarCirculo(aro.der, aro.y, aro.radioExtremo, BB.REST.aro);

    if (
      !T.encestado &&
      T.yAnterior < aro.y &&
      b.y >= aro.y &&
      b.vy > 0 &&
      b.x > aro.izq &&
      b.x < aro.der
    ) {
      this._registrarCanasta();
    }
  }

  _dentroDeRed(b) {
    const aro = BB.ARO;
    return b.x > aro.izq && b.x < aro.der && b.y > aro.y && b.y < aro.y + BB.RED.alto;
  }

  _chocarCirculo(cx, cy, cr, e) {
    const b = this.bola;
    const dx = b.x - cx;
    const dy = b.y - cy;
    const dist = Math.hypot(dx, dy);
    const min = BB.RADIO + cr;
    if (dist >= min || dist === 0) return;

    const nx = dx / dist;
    const ny = dy / dist;
    b.x = cx + nx * min;
    b.y = cy + ny * min;

    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
      b.omega += nx * 3;
      this.efectos.aroVibra = Math.min(1, Math.abs(vn) / 300);
      if (this.tiro) this.tiro.tocoAro = true;
      this.opciones.onSonido && this.opciones.onSonido('aro', Math.min(1, Math.abs(vn) / 500));
    }
  }

  _chocarRect(r, e, sonido) {
    const b = this.bola;
    const px = Math.max(r.x, Math.min(b.x, r.x + r.ancho));
    const py = Math.max(r.y, Math.min(b.y, r.y + r.alto));
    let dx = b.x - px;
    let dy = b.y - py;
    let dist = Math.hypot(dx, dy);
    if (dist >= BB.RADIO) return;

    let nx;
    let ny;
    if (dist === 0) {
      const izq = b.x - r.x;
      const der = r.x + r.ancho - b.x;
      if (Math.min(izq, der) < Math.min(b.y - r.y, r.y + r.alto - b.y)) {
        nx = izq < der ? -1 : 1;
        ny = 0;
      } else {
        nx = 0;
        ny = b.y - r.y < r.y + r.alto - b.y ? -1 : 1;
      }
      dist = 0;
    } else {
      nx = dx / dist;
      ny = dy / dist;
    }

    b.x = px + nx * BB.RADIO;
    b.y = py + ny * BB.RADIO;

    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx;
      b.vy -= (1 + e) * vn * ny;
      this.opciones.onSonido && this.opciones.onSonido(sonido, Math.min(1, Math.abs(vn) / 500));
    }
  }

  _registrarCanasta() {
    const T = this.tiro;
    T.encestado = true;
    this._cambiarEstado('encestado');
    this.efectos.redSwish = 1;

    const colorAcento =
      (typeof getComputedStyle !== 'undefined' &&
        getComputedStyle(document.documentElement).getPropertyValue('--color-acento').trim()) ||
      '#68b0ab';
    const colores = ['#ff6b1a', colorAcento, '#ffd166', '#ef476f', '#ffffff'];
    for (let i = 0; i < 26; i++) {
      const ang = Math.random() * Math.PI * 2;
      const vel = 80 + Math.random() * 180;
      this.efectos.particulas.push({
        x: this.bola.x,
        y: BB.ARO.y + 6,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel - 120,
        edad: 0,
        vida: 0.7 + Math.random() * 0.5,
        r: 2 + Math.random() * 2.5,
        color: colores[i % colores.length]
      });
    }
    this.efectos.textos.push({
      txt: T.tocoAro ? '¡Canasta de rebote! 🏀' : '¡Canasta! 🏀',
      x: BB.ANCHO / 2,
      y: 96,
      edad: 0,
      vida: 1.3,
      color: '#e8590c'
    });
    this.opciones.onSonido && this.opciones.onSonido('red', 1);
  }

  _comprobarFinDeTiro() {
    const T = this.tiro;
    const b = this.bola;

    if (T.encestado) {
      if (this.tEstado >= 1.0) {
        const id = this.tarea.id;
        this.tarea = null;
        this.tiro = null;
        this.bola = this._nuevaBola(BB.ANCLA.x, BB.ANCLA.y);
        this._cambiarEstado('vacio');
        this.opciones.onCambioTarea && this.opciones.onCambioTarea(null);
        this.opciones.onEncestar && this.opciones.onEncestar(id);
      }
      return;
    }

    const enReposo =
      b.y >= BB.SUELO_Y - BB.RADIO - 0.5 && Math.abs(b.vx) < 12 && Math.abs(b.vy) < 12;
    if (T.rebotesSuelo >= 2 || enReposo || T.tiempo > 6) {
      this.efectos.textos.push({
        txt: T.tocoAro ? '¡Uy, por poco!' : '¡Fallaste! Intenta otra vez',
        x: BB.ANCHO / 2,
        y: 96,
        edad: 0,
        vida: 1.2,
        color: '#6c757d'
      });
      this._cambiarEstado('fallado');
      this.opciones.onFallar && this.opciones.onFallar(this.tarea.id, this.intentos);
    }
  }

  _reiniciarEnAncla() {
    this.bola = this._nuevaBola(BB.ANCLA.x, BB.ANCLA.y);
    this.bola.alpha = 0;
    this.entrada = { desdeX: BB.ANCLA.x, desdeY: BB.ANCLA.y };
    this.tiro = null;
    this._cambiarEstado('entrando');
  }

  _bindEventos() {
    const c = this.canvas;

    c.addEventListener('pointerdown', (e) => {
      if (this.estado !== 'apuntando') return;
      const p = this.aMundo(e.clientX, e.clientY);
      const d = Math.hypot(p.x - this.bola.x, p.y - this.bola.y);
      if (d > BB.RADIO * 2.6) return;
      this.arrastrando = true;
      this.haJalado = true;
      c.setPointerCapture && c.setPointerCapture(e.pointerId);
      this._jalar(p);
      e.preventDefault();
      this._solicitarFrame();
    });

    c.addEventListener('pointermove', (e) => {
      const p = this.aMundo(e.clientX, e.clientY);
      if (this.arrastrando) {
        this._jalar(p);
        this._solicitarFrame();
        return;
      }
      const sobre =
        this.estado === 'apuntando' && Math.hypot(p.x - this.bola.x, p.y - this.bola.y) <= BB.RADIO * 2.6;
      if (sobre !== this.cursorSobreBola) {
        this.cursorSobreBola = sobre;
        c.style.cursor = sobre ? 'grab' : 'default';
      }
    });

    const soltar = () => {
      if (!this.arrastrando) return;
      this.arrastrando = false;
      const jale = Math.hypot(this.bola.x - BB.ANCLA.x, this.bola.y - BB.ANCLA.y);
      if (jale >= BB.TIRO.minimo) {
        this._lanzar();
      } else {
        this.bola.x = BB.ANCLA.x;
        this.bola.y = BB.ANCLA.y;
        this.dibujar();
      }
    };
    c.addEventListener('pointerup', soltar);
    c.addEventListener('pointercancel', soltar);

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.redimensionar()).observe(c);
    }
  }

  _jalar(p) {
    let dx = p.x - BB.ANCLA.x;
    let dy = p.y - BB.ANCLA.y;
    const largo = Math.hypot(dx, dy);
    if (largo > BB.TIRO.radioMax) {
      dx = (dx / largo) * BB.TIRO.radioMax;
      dy = (dy / largo) * BB.TIRO.radioMax;
    }
    this.bola.x = Math.max(BB.RADIO, BB.ANCLA.x + dx);
    this.bola.y = Math.min(BB.SUELO_Y - BB.RADIO, BB.ANCLA.y + dy);
  }

  _crearSpriteBalon(tam) {
    const c = document.createElement('canvas');
    c.width = tam;
    c.height = tam;
    const x = c.getContext('2d');
    const r = tam / 2;

    const g = x.createRadialGradient(r * 0.72, r * 0.6, r * 0.08, r, r, r);
    g.addColorStop(0, '#ffb06b');
    g.addColorStop(0.55, '#f26a1b');
    g.addColorStop(1, '#b5440b');
    x.fillStyle = g;
    x.beginPath();
    x.arc(r, r, r - 1, 0, Math.PI * 2);
    x.fill();

    x.save();
    x.beginPath();
    x.arc(r, r, r - 1, 0, Math.PI * 2);
    x.clip();
    x.strokeStyle = '#3a1a08';
    x.lineWidth = tam * 0.04;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(r, 0);
    x.lineTo(r, tam);
    x.moveTo(0, r);
    x.lineTo(tam, r);
    x.stroke();
    x.beginPath();
    x.arc(-r * 0.15, r, r * 0.95, -0.95, 0.95);
    x.stroke();
    x.beginPath();
    x.arc(tam + r * 0.15, r, r * 0.95, Math.PI - 0.95, Math.PI + 0.95);
    x.stroke();
    x.restore();

    x.strokeStyle = '#4a1d06';
    x.lineWidth = tam * 0.045;
    x.beginPath();
    x.arc(r, r, r - tam * 0.025, 0, Math.PI * 2);
    x.stroke();

    return c;
  }

  dibujar() {
    const ctx = this.ctx;
    if (!ctx || !this.canvas.width) return;

    ctx.setTransform(this.escala, 0, 0, this.escala, 0, 0);
    ctx.clearRect(0, 0, BB.ANCHO, BB.ALTO);

    this._dibujarCancha();
    this._dibujarSoporte();
    this._dibujarTablero();
    this._dibujarSombra();
    this._dibujarBalon();
    this._dibujarRed();
    this._dibujarAro();
    this._dibujarGuia();
    this._dibujarParticulas();
    this._dibujarTextos();
    this._dibujarHud();
  }

  _dibujarCancha() {
    const ctx = this.ctx;

    const fondo = ctx.createLinearGradient(0, 0, 0, BB.SUELO_Y);
    fondo.addColorStop(0, '#dcecf5');
    fondo.addColorStop(1, '#f7fbfd');
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, BB.ANCHO, BB.SUELO_Y);

    const piso = ctx.createLinearGradient(0, BB.SUELO_Y, 0, BB.ALTO);
    piso.addColorStop(0, '#e8c99b');
    piso.addColorStop(1, '#d8b27c');
    ctx.fillStyle = piso;
    ctx.fillRect(0, BB.SUELO_Y, BB.ANCHO, BB.ALTO - BB.SUELO_Y);
    ctx.strokeStyle = '#b98a4e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, BB.SUELO_Y);
    ctx.lineTo(BB.ANCHO, BB.SUELO_Y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 105, 55, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 35; x < BB.ANCHO; x += 70) {
      ctx.moveTo(x, BB.SUELO_Y);
      ctx.lineTo(x - 12, BB.ALTO);
    }
    ctx.stroke();
  }

  _dibujarSoporte() {
    const ctx = this.ctx;
    const { x, y } = BB.ANCLA;
    const base = BB.SUELO_Y;

    ctx.fillStyle = '#cfd6de';
    ctx.fillRect(x - 4, y + BB.RADIO + 8, 8, base - (y + BB.RADIO + 8));
    ctx.fillStyle = '#b8c1cc';
    ctx.beginPath();
    ctx.ellipse(x, base, 26, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#aab4c0';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y + 2, BB.RADIO + 6, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }

  _dibujarTablero() {
    const ctx = this.ctx;
    const t = BB.TABLERO;
    const p = BB.POSTE;
    const aro = BB.ARO;

    ctx.fillStyle = '#cfd6de';
    ctx.fillRect(p.x, p.y, p.ancho, p.alto);
    ctx.fillStyle = '#b8c1cc';
    ctx.beginPath();
    ctx.ellipse(p.x + p.ancho / 2, BB.SUELO_Y, 24, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'rgba(30, 50, 70, 0.25)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 3;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e8590c';
    ctx.lineWidth = 3;
    this._rectRedondeado(t.x, t.y, t.ancho, t.alto, 4);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#e8590c';
    ctx.lineWidth = 3;
    this._rectRedondeado(t.x, t.y, t.ancho, t.alto, 4);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeRect(t.x + 2, aro.y - 34, t.ancho - 4, 34);

    ctx.strokeStyle = '#ff6b1a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(aro.der, aro.y);
    ctx.lineTo(t.x, aro.y);
    ctx.stroke();
  }

  _rectRedondeado(x, y, w, h, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  _dibujarSombra() {
    if (this.estado === 'vacio' || !this.bola || this.bola.alpha <= 0) return;
    const ctx = this.ctx;
    const b = this.bola;
    const altura = Math.max(0, BB.SUELO_Y - b.y);
    const k = Math.max(0.25, 1 - altura / 330);
    ctx.save();
    ctx.globalAlpha = 0.18 * k * b.alpha;
    ctx.fillStyle = '#5a4630';
    ctx.beginPath();
    ctx.ellipse(b.x, BB.SUELO_Y + 3, BB.RADIO * 1.1 * k, 3.2 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _dibujarBalon() {
    if (this.estado === 'vacio' || !this.bola) return;
    const ctx = this.ctx;
    const b = this.bola;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, b.alpha));
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.drawImage(this.sprite, -BB.RADIO, -BB.RADIO, BB.RADIO * 2, BB.RADIO * 2);
    ctx.restore();
  }

  _dibujarRed() {
    const ctx = this.ctx;
    const aro = BB.ARO;
    const sw = this.efectos.redSwish;
    const vib = this.efectos.aroVibra;

    let empuje = 0;
    if (this.estado !== 'vacio' && this._dentroDeRed(this.bola)) {
      empuje = Math.min(10, (this.bola.y - aro.y) * 0.25);
    }
    const ondaX = Math.sin(this.reloj * 24) * 5 * sw;
    const alto = BB.RED.alto + empuje + 6 * sw * Math.abs(Math.sin(this.reloj * 14));
    const y0 = aro.y + vib * Math.sin(this.reloj * 60) * 1.5;
    const anchoTop = aro.der - aro.izq;
    const margen = (anchoTop - BB.RED.anchoFondo) / 2;

    const puntoEn = (i, n, nivel) => {
      const xTop = aro.izq + (anchoTop * i) / n;
      const xBot = aro.izq + margen + (BB.RED.anchoFondo * i) / n + ondaX;
      return {
        x: xTop + (xBot - xTop) * nivel,
        y: y0 + alto * nivel
      };
    };

    ctx.save();
    ctx.strokeStyle = 'rgba(92, 104, 118, 0.95)';
    ctx.lineWidth = 1.9;
    const n = 7;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a0 = puntoEn(i, n, 0);
      const a1 = puntoEn(i + 1, n, 1);
      const b0 = puntoEn(i + 1, n, 0);
      const b1 = puntoEn(i, n, 1);
      ctx.moveTo(a0.x, a0.y);
      ctx.lineTo(a1.x, a1.y);
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
    }
    ctx.stroke();
    for (const nivel of [0.34, 0.68, 1]) {
      ctx.beginPath();
      const p0 = puntoEn(0, n, nivel);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i <= n; i++) {
        const p = puntoEn(i, n, nivel);
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _dibujarAro() {
    const ctx = this.ctx;
    const aro = BB.ARO;
    const dy = this.efectos.aroVibra * Math.sin(this.reloj * 60) * 1.5;

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#b8430a';
    ctx.lineWidth = aro.radioExtremo * 2 + 3;
    ctx.beginPath();
    ctx.moveTo(aro.izq, aro.y + dy);
    ctx.lineTo(aro.der, aro.y + dy);
    ctx.stroke();
    ctx.strokeStyle = '#ff7a1f';
    ctx.lineWidth = aro.radioExtremo * 2;
    ctx.beginPath();
    ctx.moveTo(aro.izq, aro.y + dy);
    ctx.lineTo(aro.der, aro.y + dy);
    ctx.stroke();
  }

  _dibujarGuia() {
    if (!this.arrastrando || this.estado !== 'apuntando') return;
    const ctx = this.ctx;
    const b = this.bola;
    const v = this._velocidadDeTiro();

    ctx.strokeStyle = 'rgba(255, 107, 26, 0.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(BB.ANCLA.x, BB.ANCLA.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const paso = 0.045;
    const n = Math.floor(BB.PREVIEW_SEGUNDOS / paso);
    for (let i = 1; i <= n; i++) {
      const t = i * paso;
      const px = b.x + v.vx * t;
      const py = b.y + v.vy * t + 0.5 * BB.GRAVEDAD * t * t;
      if (py > BB.SUELO_Y) break;
      ctx.globalAlpha = 1 - (i / n) * 0.75;
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.arc(px, py, 3.2 - (i / n) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const potencia = Math.min(1, Math.hypot(b.x - BB.ANCLA.x, b.y - BB.ANCLA.y) / BB.TIRO.radioMax);
    const bx = BB.ANCLA.x - 26;
    const by = BB.SUELO_Y + 12;
    ctx.fillStyle = '#e6ebf2';
    this._rectRedondeado(bx, by, 52, 6, 3);
    ctx.fill();
    ctx.fillStyle = potencia > 0.85 ? '#ef476f' : '#ff6b1a';
    this._rectRedondeado(bx, by, Math.max(6, 52 * potencia), 6, 3);
    ctx.fill();
  }

  _dibujarParticulas() {
    const ctx = this.ctx;
    for (const p of this.efectos.particulas) {
      ctx.globalAlpha = Math.max(0, 1 - p.edad / p.vida);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _dibujarTextos() {
    const ctx = this.ctx;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = '700 17px "Work Sans", system-ui, sans-serif';
    for (const t of this.efectos.textos) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (t.vida - t.edad) / 0.4));
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeText(t.txt, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.txt, t.x, t.y);
    }
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  _dibujarHud() {
    const ctx = this.ctx;
    ctx.textBaseline = 'middle';

    if (this.estado === 'vacio') {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = '#c5ced8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(BB.ANCLA.x, BB.ANCLA.y, BB.RADIO, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#7b8794';
      ctx.font = '600 15px "Work Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Arrastra una tarea hasta aquí', BB.ANCHO * 0.47, 42);
      ctx.font = '400 12px "Work Sans", system-ui, sans-serif';
      ctx.fillStyle = '#9aa4af';
      ctx.fillText('se convertirá en balón 🏀', BB.ANCHO * 0.47, 63);
      ctx.textAlign = 'left';
      return;
    }

    if (this.tarea) {
      ctx.font = '600 13px "Work Sans", system-ui, sans-serif';
      const maxAncho = 220;
      let txt = this.tarea.nombre || '';
      while (ctx.measureText(txt).width > maxAncho && txt.length > 4) txt = txt.slice(0, -2);
      if (txt !== this.tarea.nombre) txt += '…';
      const ancho = ctx.measureText(txt).width + 22;
      ctx.fillStyle = '#fff1e8';
      ctx.strokeStyle = '#ffc9a8';
      ctx.lineWidth = 1;
      this._rectRedondeado(10, 10, ancho, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b8430a';
      ctx.fillText(txt, 21, 22.5);

      ctx.fillStyle = '#9aa4af';
      ctx.font = '500 11px "Work Sans", system-ui, sans-serif';
      ctx.fillText(`Intento ${Math.max(1, this.intentos + (this.estado === 'apuntando' || this.estado === 'entrando' ? 1 : 0))}`, 14, 46);
    }

    if (this.estado === 'apuntando' && !this.haJalado) {
      ctx.fillStyle = '#7b8794';
      ctx.font = '600 14px "Work Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Jala el balón hacia atrás y suéltalo', BB.ANCHO * 0.47, 100);
      ctx.textAlign = 'left';
    }
  }
}

window.JuegoBaloncesto = JuegoBaloncesto;
window.BB_CONFIG = BB;
