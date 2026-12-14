class TaskManager {
  constructor(currentId = 0) {
    this.tasks = [];
    this.currentId = currentId;

    this.persistirLocal = true;

    this.alCambiarEstado = null;
  }

  reemplazarTareas(lista) {
    this.tasks = Array.isArray(lista) ? lista : [];
    const maxId = this.tasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0);
    this.currentId = Math.max(0, maxId);
  }

  addTask(name, description, dueDate, status = 'PORHACER', category = 'Desarrollo', priority = 'Media') {
    this.currentId++;

    this.tasks.push({
      id: this.currentId,
      name: name,
      description: description,
      dueDate: dueDate,
      status: status || 'PORHACER',
      estado: 'Pendiente',
      categoria: category,
      prioridad: priority
    });
  }

  deleteTask(taskId) {
    const idNumerico = Number(taskId);
    const newTasks = [];

    for (let task of this.tasks) {
      if (Number(task.id) !== idNumerico) {
        newTasks.push(task);
      }
    }

    this.tasks = newTasks;
  }

  actualizarTarea(taskId, datos) {
    const tarea = this.tasks.find(t => Number(t.id) === Number(taskId));
    if (!tarea) return null;
    tarea.name = datos.nombre;
    tarea.description = datos.descripcion;
    tarea.dueDate = datos.fecha;
    tarea.categoria = datos.categoria;
    tarea.prioridad = datos.prioridad;
    delete tarea.nombre;
    delete tarea.descripcion;
    delete tarea.fecha;
    this.save();
    return tarea;
  }

  completarTarea(taskId) {
    const tareaEncontrada = this.tasks.find(tarea => Number(tarea.id) === Number(taskId));
    if (tareaEncontrada && tareaEncontrada.estado !== 'Completada') {
      const anterior = tareaEncontrada.estado;
      tareaEncontrada.estado = 'Completada';
      tareaEncontrada.status = 'COMPLETADA';
      tareaEncontrada.completadaEn = new Date().toISOString();
      this.save();
      if (this.alCambiarEstado) this.alCambiarEstado(tareaEncontrada, anterior);
    }
  }

  alternarEstadoTarea(taskId) {
    const tareaEncontrada = this.tasks.find(tarea => Number(tarea.id) === Number(taskId));
    if (tareaEncontrada) {
      const anterior = tareaEncontrada.estado;
      const vaACompletar = tareaEncontrada.estado !== 'Completada';
      tareaEncontrada.estado = vaACompletar ? 'Completada' : 'Pendiente';
      tareaEncontrada.status = vaACompletar ? 'COMPLETADA' : 'PORHACER';
      tareaEncontrada.completadaEn = vaACompletar ? new Date().toISOString() : null;
      this.save();
      if (this.alCambiarEstado) this.alCambiarEstado(tareaEncontrada, anterior);
    }
  }

  save() {
    if (!this.persistirLocal) return;
    localStorage.setItem('lista_tareas', JSON.stringify(this.tasks));
  }

  cargarDesdeLocalStorage() {
    const tareasAlmacenadas = localStorage.getItem('lista_tareas');
    if (tareasAlmacenadas) {
      this.tasks = JSON.parse(tareasAlmacenadas);
      const maxId = this.tasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0);
      this.currentId = Math.max(this.currentId, maxId);
    } else {
      this.addTask(
        "Implementar Wireframe en Figma",
        "Crear la maqueta con la distribución del dashboard y la paleta de colores pastel.",
        "2026-11-05",
        "PORHACER",
        "Desarrollo",
        "Crítica"
      );
      this.addTask(
        "Estudiar Fundamentos de Spring Boot",
        "Revisar la configuración de controladores, servicios y conexión a bases de datos SQL.",
        "2026-11-08",
        "PORHACER",
        "Estudio",
        "Alta"
      );
      this.save();
    }
  }
}
