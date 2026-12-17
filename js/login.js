(function () {
  'use strict';

  function mountLogin() {
    const form = document.getElementById('loginForm');
    const errorBox = document.getElementById('loginError');
    if (!form || !errorBox) return;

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

    fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('Session check failed.');
        return response.json();
      })
      .then(function (result) {
        if (result.authenticated) window.location.replace('/index.html');
      })
      .catch(function () {
        errorBox.textContent = 'Sign-in service is unavailable. Please try again later.';
      });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      errorBox.textContent = '';
      try {
        const response = await fetch('/api/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: password.value })
        });
        if (response.ok) {
          window.location.replace('/index.html');
        } else if (response.status === 401) {
          errorBox.textContent = 'Incorrect password. Please try again.';
          password.value = '';
          password.focus();
        } else if (response.status === 503) {
          errorBox.textContent = 'Sign-in is not configured. In Vercel Project Settings → Environment Variables, set OX_ADMIN_PASSWORD (at least 16 characters) and OX_SESSION_SECRET (at least 32 random bytes), then redeploy.';
        } else {
          errorBox.textContent = 'Could not sign in. Please try again later.';
        }
      } catch (error) {
        errorBox.textContent = 'Sign-in service is unavailable. Please try again later.';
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
