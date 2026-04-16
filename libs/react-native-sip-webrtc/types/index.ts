export interface PBXConfig {
  serverIp: string;
  extension: string;
  password: string;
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
}


