export interface PBXConfig {
  /** Domain hoặc IP (vd: vts.telehub.com.vn) — app tự ghép cổng/path WebSocket mặc định */
  serverIp: string;
  extension: string;
  password: string;
  useTls?: boolean;
  /** Cổng WebSocket khi chỉ nhập domain (mặc định WSS 4443, WS 8087) */
  wsPort?: number;
  /** Đường dẫn WebSocket (mặc định /). Asterisk thường /ws — có thể nhập ...:8089/ws trong serverIp */
  wsPath?: string;
  stunServers?: string[];
  /** Realm/host trong SIP URI nếu khác serverIp đã chuẩn hóa */
  sipDomain?: string;
}

export interface Extension {
  id: string;
  number: string;
  name?: string;
}

export type CallState = 'idle' | 'calling' | 'ringing' | 'connected' | 'ended' | 'failed';

export interface CallInfo {
  id: string;
  remoteNumber: string;
  state: CallState;
  direction: 'incoming' | 'outgoing';
  startTime?: Date;
  endTime?: Date;
  errorMessage?: string;
}
