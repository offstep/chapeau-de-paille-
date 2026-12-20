const password = document.querySelector('#auth-password');
const toggle = document.querySelector('#toggle-password');
const nameField = document.querySelector('#auth-name-field');
const nameInput = document.querySelector('#auth-name');
const emailInput = document.querySelector('#auth-email');
const emailField = emailInput?.closest('.auth-field');
const nameModeToggle = document.querySelector('#auth-mode-toggle');

function syncAuthFields() {
  if (nameField && nameInput) nameField.hidden = nameInput.hidden;
  if (emailField && emailInput) emailField.hidden = emailInput.hidden;
}

nameModeToggle?.addEventListener('click', syncAuthFields);
syncAuthFields();

toggle?.addEventListener('click', () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.setAttribute('aria-label', reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  toggle.setAttribute('aria-pressed', String(reveal));
});

document.querySelector('#auth-form')?.addEventListener('submit', () => {
  syncAuthFields();
});
