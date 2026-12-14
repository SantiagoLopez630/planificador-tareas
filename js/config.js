const enMiComputador = ['localhost', '127.0.0.1'].includes(location.hostname);

window.APP_CONFIG = {
  API_URL: enMiComputador
    ? 'http://localhost:8080'
    : 'https://planificador-backend-5fql.onrender.com'
};
