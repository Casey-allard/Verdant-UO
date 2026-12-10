import('./main.js').catch((error) => {
  const message = document.getElementById('form-error');
  if (message) {
    message.textContent =
      'The game files could not load. Refresh this page in a current browser to try again.';
  }
  console.error('Greyhaven startup failed', error);
});
