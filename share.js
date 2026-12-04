const button = document.querySelector('.share-link');
const status = document.querySelector('.share-status');

if (button && status && navigator.clipboard?.writeText) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    status.textContent = '';
    const address = new URL(button.dataset.path, window.location.origin);
    try {
      await navigator.clipboard.writeText(address.href);
      status.textContent = button.dataset.confirmation;
    } catch {
      status.textContent = button.dataset.failure;
    }
  });
}
