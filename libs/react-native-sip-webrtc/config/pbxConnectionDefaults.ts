/**
 * Giá trị mặc định khi người dùng chỉ nhập domain (vd: vts.telehub.com.vn).
 * WebSocket URL = wss://<domain>:DEFAULT_WSS_PORT + DEFAULT_WEBSOCKET_PATH
 *
 * Asterisk/FreePBX thường dùng path /ws và cổng 8089 — khi đó nhập đủ dạng:
 *   172.16.2.245:8089/ws
 */
export const DEFAULT_WSS_PORT = 4443;
export const DEFAULT_WS_PORT = 8087;
/** Telehub/JsSIP: wss://host:4443 (path /). Asterisk HTTP WS: thường /ws */
export const DEFAULT_WEBSOCKET_PATH = '/';
