import { begin, settings, unavailable } from '../../../lib/github-oauth.js';

export function onRequestGet({ request, env }) {
  const config = settings(request, env);
  return config ? begin(request, config) : unavailable();
}
