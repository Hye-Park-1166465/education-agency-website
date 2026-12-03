import { complete, settings, unavailable } from '../../../lib/github-oauth.js';

export function onRequestGet({ request, env }) {
  const config = settings(request, env);
  return config ? complete(request, config) : unavailable();
}
