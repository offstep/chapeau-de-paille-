const password = document.querySelector('#auth-password');
const toggle = document.querySelector('#toggle-password');

// The registration field is synchronized by main.js so its visibility,
// required state and form mode always change in one place.
toggle?.addEventListener('click', () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.setAttribute('aria-label', reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  toggle.setAttribute('aria-pressed', String(reveal));
});
