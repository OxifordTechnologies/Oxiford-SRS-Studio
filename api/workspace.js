'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Auth = require('../lib/auth');

module.exports = function workspace(req, res) {
  Auth.setPrivateHeaders(res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.statusCode = 405;
    return res.end('Method not allowed.');
  }

  const config = Auth.configuration(process.env);
  if (!config) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Sign-in is not configured. Set OX_ADMIN_PASSWORD and OX_SESSION_SECRET in Vercel.');
  }
  if (!Auth.isAuthenticated(req, config.secret)) {
    res.statusCode = 302;
    res.setHeader('Location', '/login.html');
    return res.end();
  }

  const htmlPath = path.join(process.cwd(), 'index.html');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.end(fs.readFileSync(htmlPath));
};
