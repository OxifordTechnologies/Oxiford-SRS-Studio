'use strict';

const Auth = require('../lib/auth');

module.exports = function logout(req, res) {
  Auth.setPrivateHeaders(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return Auth.sendJson(res, 405, { error: 'Method not allowed.' });
  }
  if (!Auth.isSameOrigin(req, process.env)) return Auth.sendJson(res, 403, { error: 'Request origin not allowed.' });
  Auth.clearSessionCookie(res, process.env);
  return Auth.sendJson(res, 200, { authenticated: false });
};
