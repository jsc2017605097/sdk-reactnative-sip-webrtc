import type {RTCPeerConnection as RNRTCPeerConnection} from 'react-native-webrtc';

declare module 'react-native-webrtc' {
  interface RTCPeerConnection extends RNRTCPeerConnection {
    onicecandidate: ((event: unknown) => void) | null;
    ontrack: ((event: unknown) => void) | null;
    onconnectionstatechange: (() => void) | null;
    oniceconnectionstatechange: (() => void) | null;
  }
}
