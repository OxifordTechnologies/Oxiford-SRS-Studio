(function () {
  'use strict';

  const SESSION_KEY = 'oxiford_demo_authenticated';
  const RETURN_HASH_KEY = 'oxiford_demo_return_hash';
  const EXPECTED_PASSWORD_HASH = '398771df8725ce9dc4f6a591ac1b3bd51a233aac81147eafeabd4a0fdc687bce';
  const PASSWORD_SALT = new TextEncoder().encode('oxiford-srs-demo-v1');
  const loginPage = /(?:^|\/)login\.html$/.test(location.pathname);
  let authenticated = false;
  let storageError = '';

  try {
    authenticated = sessionStorage.getItem(SESSION_KEY) === '1';
  } catch (error) {
    storageError = 'This browser is blocking session storage, so demo sign-in cannot continue.';
  }

  if (!loginPage) {
    if (authenticated) {
      window.OX_DEMO_AUTHENTICATED = true;
    } else {
      if (location.hash.indexOf('#/') === 0) {
        try {
          sessionStorage.setItem(RETURN_HASH_KEY, location.hash);
        } catch (error) {
          storageError = 'This browser is blocking session storage, so demo sign-in cannot continue.';
        }
      }
      location.replace('login.html');
    }
    return;
  }

  if (authenticated) {
    location.replace('index.html');
    return;
  }

  function mountLogin() {
    const form = document.getElementById('loginForm');
    const errorBox = document.getElementById('loginError');
    if (!form || !errorBox) return;
    if (storageError) errorBox.textContent = storageError;
    const password = document.getElementById('loginPassword');
    const toggle = document.getElementById('togglePassword');
    toggle.addEventListener('click', function () {
      const show = password.type === 'password';
      password.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      const eye = toggle.querySelector('[data-eye]');
      const eyeOff = toggle.querySelector('[data-eye-off]');
      if (show) eye.setAttribute('hidden', '');
      else eye.removeAttribute('hidden');
      if (show) eyeOff.removeAttribute('hidden');
      else eyeOff.setAttribute('hidden', '');
      password.focus();
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      errorBox.textContent = '';
      try {
        const keyMaterial = await crypto.subtle.importKey(
          'raw', new TextEncoder().encode(password.value), 'PBKDF2', false, ['deriveBits']
        );
        const verifier = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', hash: 'SHA-256', salt: PASSWORD_SALT, iterations: 120000 },
          keyMaterial,
          256
        );
        const passwordHash = Array.from(new Uint8Array(verifier), (byte) => byte.toString(16).padStart(2, '0')).join('');
        if (passwordHash !== EXPECTED_PASSWORD_HASH) {
          errorBox.textContent = 'Incorrect password. Please try again.';
          password.value = '';
          password.focus();
          return;
        }
        sessionStorage.setItem(SESSION_KEY, '1');
        const returnHash = sessionStorage.getItem(RETURN_HASH_KEY) || '#/dashboard';
        sessionStorage.removeItem(RETURN_HASH_KEY);
        location.replace('index.html' + (returnHash.indexOf('#/') === 0 ? returnHash : '#/dashboard'));
      } catch (error) {
        errorBox.textContent = 'Could not verify the password or start a demo session in this browser.';
      } finally {
        submit.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountLogin, { once: true });
  } else {
    mountLogin();
  }
})();
