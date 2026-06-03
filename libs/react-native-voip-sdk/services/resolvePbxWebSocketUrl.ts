import {PBXConfig} from '../types';
import {
  DEFAULT_WSS_PORT,
  DEFAULT_WS_PORT,
  DEFAULT_WEBSOCKET_PATH,
} from '../config/pbxConnectionDefaults';

export type ResolvedPbxConnection = {
  /** URL đầy đủ cho new WebSocket(...) */
  wsUrl: string;
  /** Host/IP không có cổng — dùng trong REGISTER / From / To SIP */
  sipHost: string;
};

function stripScheme(raw: string): string {
  return raw.replace(/^(wss?|https?):\/\//i, '').trim();
}

/**
 * Tách authority (host[:port]) và path. Hỗ trợ IPv6 trong [...]
 */
function splitAuthorityAndPath(input: string): {authority: string; path: string | null} {
  if (input.startsWith('[')) {
    const close = input.indexOf(']');
    if (close < 0) {
      return {authority: input, path: null};
    }
    const rest = input.slice(close + 1);
    if (rest.startsWith('/')) {
      return {authority: input.slice(0, close + 1), path: rest};
    }
    if (rest.startsWith(':')) {
      const slash = rest.indexOf('/');
      if (slash >= 0) {
        return {
          authority: input.slice(0, close + 1) + rest.slice(0, slash),
          path: rest.slice(slash),
        };
      }
      return {authority: input.slice(0, close + 1) + rest, path: null};
    }
    return {authority: input.slice(0, close + 1), path: null};
  }

  const slash = input.indexOf('/');
  if (slash >= 0) {
    return {authority: input.slice(0, slash), path: input.slice(slash)};
  }
  return {authority: input, path: null};
}

function parseHostPort(authority: string): {host: string; port: number | null} {
  if (authority.startsWith('[')) {
    const close = authority.indexOf(']');
    if (close < 0) {
      return {host: authority, port: null};
    }
    const host = authority.slice(0, close + 1);
    const tail = authority.slice(close + 1);
    if (tail.startsWith(':')) {
      const p = parseInt(tail.slice(1), 10);
      return {host, port: Number.isFinite(p) ? p : null};
    }
    return {host, port: null};
  }

  const lastColon = authority.lastIndexOf(':');
  if (lastColon > 0) {
    const maybePort = authority.slice(lastColon + 1);
    if (/^\d+$/.test(maybePort)) {
      const p = parseInt(maybePort, 10);
      return {host: authority.slice(0, lastColon), port: p};
    }
  }
  return {host: authority, port: null};
}

/**
 * Chỉ nhập domain → wss://domain:4443/ (mặc định).
 * Nhập đủ host:port/path → giữ nguyên (Asterisk nội bộ).
 */
export function resolvePbxWebSocketConnection(config: PBXConfig): ResolvedPbxConnection {
  const raw = stripScheme(config.serverIp);
  const useTls = config.useTls !== false;
  const proto = useTls ? 'wss' : 'ws';
  const defaultPort = useTls
    ? config.wsPort ?? DEFAULT_WSS_PORT
    : config.wsPort ?? DEFAULT_WS_PORT;
  const defaultPath = config.wsPath ?? DEFAULT_WEBSOCKET_PATH;
  const pathNorm =
    defaultPath === '' || defaultPath.startsWith('/')
      ? defaultPath || '/'
      : `/${defaultPath}`;

  const {authority, path} = splitAuthorityAndPath(raw);
  const {host, port} = parseHostPort(authority);
  const sipHost = host.replace(/^\[|\]$/g, ''); // SIP URI thường không bọc []

  const explicitPath = path && path.length > 0 ? path : null;
  const finalPath = explicitPath ?? pathNorm;
  const finalPort = port ?? defaultPort;

  const wsUrl = `${proto}://${host}:${finalPort}${finalPath}`;

  return {wsUrl, sipHost};
}
