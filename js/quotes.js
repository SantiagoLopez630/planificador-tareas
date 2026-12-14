const FrasesDelDia = (() => {
  const CLAVE = 'frase_del_dia';
  const TIEMPO_MAX_MS = 4000;

  const URL_CITAS = 'https://dummyjson.com/quotes/random';
  const URL_TRADUCCION = 'https://api.mymemory.translated.net/get';

  const RESPALDO = [
    { texto: 'El éxito es la suma de pequeños esfuerzos repetidos día tras día.', autor: 'Robert Collier' },
    { texto: 'No cuentes los días, haz que los días cuenten.', autor: 'Muhammad Ali' },
    { texto: 'La mejor manera de predecir el futuro es crearlo.', autor: 'Peter Drucker' },
    { texto: 'Empieza donde estás. Usa lo que tienes. Haz lo que puedas.', autor: 'Arthur Ashe' },
    { texto: 'Lo que haces hoy puede mejorar todos tus mañanas.', autor: 'Ralph Marston' },
    { texto: 'La disciplina es el puente entre las metas y los logros.', autor: 'Jim Rohn' },
    { texto: 'Un viaje de mil millas comienza con un solo paso.', autor: 'Lao Tse' },
    { texto: 'Hazlo con miedo, pero hazlo.', autor: 'Proverbio popular' },
    { texto: 'La motivación te pone en marcha; el hábito te mantiene en camino.', autor: 'Jim Ryun' },
    { texto: 'No esperes. Nunca será el momento perfecto.', autor: 'Napoleon Hill' },
    { texto: 'Cree que puedes y ya estás a mitad de camino.', autor: 'Theodore Roosevelt' },
    { texto: 'El único modo de hacer un gran trabajo es amar lo que haces.', autor: 'Steve Jobs' },
    { texto: 'Tu futuro se crea por lo que haces hoy, no mañana.', autor: 'Robert Kiyosaki' },
    { texto: 'La constancia vence a la inteligencia cuando la inteligencia no es constante.', autor: 'Proverbio popular' },
    { texto: 'Cada día es una nueva oportunidad para cambiar tu vida.', autor: 'Proverbio popular' },
    { texto: 'Haz una cosa cada día que te dé miedo.', autor: 'Eleanor Roosevelt' },
    { texto: 'Lo importante no es lo que te sucede, sino cómo reaccionas ante ello.', autor: 'Epicteto' },
    { texto: 'Pequeños progresos cada día suman grandes resultados.', autor: 'Proverbio popular' },
    { texto: 'La acción es la clave fundamental de todo éxito.', autor: 'Pablo Picasso' },
    { texto: 'Cuanto más practico, más suerte tengo.', autor: 'Gary Player' },
    { texto: 'Concéntrate en el proceso y los resultados llegarán solos.', autor: 'Proverbio popular' },
    { texto: 'No hay atajos para llegar a un lugar que valga la pena.', autor: 'Beverly Sills' },
    { texto: 'Aprender nunca agota la mente.', autor: 'Leonardo da Vinci' },
    { texto: 'Hoy es un buen día para terminar eso que dejaste pendiente.', autor: 'Proverbio popular' },
    { texto: 'La paciencia y la perseverancia tienen un efecto mágico ante el cual las dificultades desaparecen.', autor: 'John Quincy Adams' },
    { texto: 'Haz tu mejor esfuerzo hasta que sepas más; cuando sepas más, hazlo mejor.', autor: 'Maya Angelou' },
    { texto: 'Descansar también es parte del trabajo bien hecho.', autor: 'Proverbio popular' },
    { texto: 'El secreto para avanzar es comenzar.', autor: 'Mark Twain' },
    { texto: 'Lo que no se empieza hoy, nunca se termina mañana.', autor: 'Johann Wolfgang von Goethe' },
    { texto: 'Una tarea a la vez: así se construyen las grandes cosas.', autor: 'Proverbio popular' }
  ];

  const el = id => document.getElementById(id);

  function hoyISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  async function pedirJson(url) {
    const control = new AbortController();
    const temporizador = setTimeout(() => control.abort(), TIEMPO_MAX_MS);
    try {
      const respuesta = await fetch(url, { signal: control.signal, headers: { Accept: 'application/json' } });
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      return await respuesta.json();
    } finally {
      clearTimeout(temporizador);
    }
  }

  async function traducirAlEspanol(textoIngles) {
    const datos = await pedirJson(`${URL_TRADUCCION}?q=${encodeURIComponent(textoIngles)}&langpair=en|es`);
    const traducido = datos && datos.responseData && datos.responseData.translatedText;
    const estadoOk = String(datos && datos.responseStatus) === '200';
    if (!estadoOk || !traducido || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(traducido)) {
      throw new Error('Traducción no disponible');
    }
    return traducido;
  }

  async function desdeApi() {
    const cita = await pedirJson(URL_CITAS);
    if (!cita || typeof cita.quote !== 'string' || !cita.quote.trim()) throw new Error('Respuesta inesperada');
    const texto = await traducirAlEspanol(cita.quote.trim());
    return { texto, autor: String(cita.author || 'Anónimo'), origen: 'api' };
  }

  function desdeRespaldo({ aleatoria = false, excluir = '' } = {}) {
    let candidatas = RESPALDO.filter(f => f.texto !== excluir);
    if (candidatas.length === 0) candidatas = RESPALDO;
    let elegida;
    if (aleatoria) {
      elegida = candidatas[Math.floor(Math.random() * candidatas.length)];
    } else {
      const d = new Date();
      const diaDelAnio = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
      elegida = RESPALDO[diaDelAnio % RESPALDO.length];
    }
    return { ...elegida, origen: 'local' };
  }

  function leerGuardada() {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      return g && g.fecha === hoyISO() && g.texto ? g : null;
    } catch (e) {
      return null;
    }
  }

  function guardar(frase) {
    localStorage.setItem(CLAVE, JSON.stringify({ ...frase, fecha: hoyISO() }));
  }

  function mostrar(frase) {
    el('frase-texto').textContent = `“${frase.texto}”`;
    el('frase-autor').textContent = `— ${frase.autor}`;
    el('seccion-frase').title = frase.origen === 'api' ? 'Frase obtenida de una API en línea' : 'Frase del respaldo local';
  }

  async function cargar({ nueva = false } = {}) {
    const actual = el('frase-texto').textContent.replace(/[“”]/g, '');

    if (!nueva) {
      const guardada = leerGuardada();
      if (guardada) return mostrar(guardada);
    }

    const boton = el('btn-frase-nueva');
    boton.disabled = true;
    boton.classList.add('girando');
    let frase;
    try {
      frase = await desdeApi();
    } catch (e) {
      frase = desdeRespaldo({ aleatoria: nueva, excluir: actual });
    }
    guardar(frase);
    mostrar(frase);
    boton.disabled = false;
    boton.classList.remove('girando');
  }

  function iniciar() {
    el('btn-frase-nueva').addEventListener('click', () => cargar({ nueva: true }));
    const guardada = leerGuardada();
    mostrar(guardada || desdeRespaldo());
    if (!guardada) cargar();
  }

  iniciar();
  return { cargar, RESPALDO };
})();
