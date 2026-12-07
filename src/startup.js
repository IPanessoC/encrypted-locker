import('./main.js').catch(error => {
  const status = document.querySelector('#startup-status');
  if (status) {
    status.setAttribute('role', 'alert');
    status.textContent = 'No se pudieron cargar las opciones. Vuelve a abrir la dirección que indica el servidor local.';
  }
  console.error('Encrypted Locker no pudo iniciar.', error);
});
