'use strict';

const Auth = require('../lib/auth');

module.exports = function session(req, res) {
  Auth.setPrivateHeaders(res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return Auth.sendJson(res, 405, { error: 'Method not allowed.' });
  }

  const config = Auth.configuration(process.env);
  if (!config) return Auth.sendJson(res, 503, { error: 'Sign-in is not configured.' });
  return Auth.sendJson(res, 200, { authenticated: Auth.isAuthenticated(req, config.secret) });
};
