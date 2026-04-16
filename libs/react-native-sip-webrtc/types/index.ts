export interface PBXConfig {
  serverIp: string;
  extension: string;
  password: string;
  useTls?: boolean;
  stunServers?: string[];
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
