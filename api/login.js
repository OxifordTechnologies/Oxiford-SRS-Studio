'use strict';

const Auth = require('../lib/auth');

module.exports = function login(req, res) {
  Auth.setPrivateHeaders(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return Auth.sendJson(res, 405, { error: 'Method not allowed.' });
  }
  if (!Auth.isSameOrigin(req, process.env)) return Auth.sendJson(res, 403, { error: 'Request origin not allowed.' });

  const config = Auth.configuration(process.env);
  if (!config) return Auth.sendJson(res, 503, { error: 'Sign-in is not configured.' });

  const body = Auth.parseJsonBody(req);
  if (!body || !Auth.passwordMatches(body.password, config.password)) {
    return Auth.sendJson(res, 401, { error: 'Invalid credentials.' });
  }

  Auth.setSessionCookie(res, Auth.createSession(config.secret), process.env);
  return Auth.sendJson(res, 200, { authenticated: true });
};
