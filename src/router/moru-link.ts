import { readStoredValue, writeStoredValue } from '../utils/browser-storage';
import type { LocationQuery, RouteLocationRaw } from 'vue-router';
import type { MoruLinkRequest } from '../types';

const KEY = 'teamflow_moru_pending_link';
const LOGIN_WINDOW_MS = 15 * 60_000;

export function readMoruLink(query: LocationQuery): MoruLinkRequest | null {
  const { redirect_uri: redirectUri, state, code_challenge: codeChallenge } = query;
  if (typeof redirectUri !== 'string' || !redirectUri || redirectUri.length > 2048 ||
      typeof state !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(state) ||
      typeof codeChallenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) return null;
  return { redirectUri, state, codeChallenge };
}

export function rememberMoruLink(query: LocationQuery) {
  const request = readMoruLink(query);
  if (request) writeStoredValue(KEY, JSON.stringify({ request, expiresAt: Date.now() + LOGIN_WINDOW_MS }), true);
  else writeStoredValue(KEY, null, true);
}

export function afterLoginLocation(): RouteLocationRaw {
  const pending = readStoredValue(KEY, true);
  writeStoredValue(KEY, null, true);
  if (pending) {
    try {
      const { request, expiresAt } = JSON.parse(pending);
      if (expiresAt > Date.now() && request) {
        const query = { redirect_uri: request.redirectUri, state: request.state, code_challenge: request.codeChallenge };
        if (readMoruLink(query)) return { name: 'MoruConnect', query };
      }
    } catch {
      // A missing or expired request falls back to the project list.
    }
  }
  return { name: 'Projects' };
}
