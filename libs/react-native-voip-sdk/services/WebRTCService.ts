import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
  MediaStream,
} from 'react-native-webrtc';
import {io, Socket} from 'socket.io-client';
import CallKeep from 'react-native-callkeep';
import {PBXConfig, CallInfo, CallState} from '../types';
import {Platform} from 'react-native';

// Test import
console.log('🔌 Socket.io-client imported:', typeof io);
if (typeof io !== 'function') {
  console.error('❌ Socket.io-client NOT loaded correctly!');
} else {
  console.log('✅ Socket.io-client loaded OK!');
}

interface SignalingMessage {
  type: 'offer' | 'answer' | 'ice-candidate' | 'call' | 'call-response' | 'hangup';
  from?: string;
  to: string;
  data?: any;
}

export class WebRTCService {
  private static instance: WebRTCService;
  private socket: Socket | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private currentCall: CallInfo | null = null;
  private callListeners: Map<string, (call: CallInfo) => void> = new Map();
  private config: PBXConfig | null = null;
  private navigationRef: any = null;
  private extension: string = '';

  // WebRTC configuration
  private readonly rtcConfiguration = {
    iceServers: [
      {urls: 'stun:stun.l.google.com:19302'},
      {urls: 'stun:stun1.l.google.com:19302'},
    ],
  };

  private constructor() {
    this.initializeCallKeep();
  }

  static getInstance(): WebRTCService {
    if (!WebRTCService.instance) {
      WebRTCService.instance = new WebRTCService();
    }
    return WebRTCService.instance;
  }

  private initializeCallKeep(): void {
    try {
      const options = {
        ios: {
          appName: 'VoIP App',
          supportsVideo: false,
          maximumCallGroups: 1,
          maximumCallsPerCallGroup: 1,
        },
        android: {
          alertTitle: 'Quyền truy cập cuộc gọi',
          alertDescription: 'Ứng dụng cần quyền để thực hiện cuộc gọi',
          cancelButton: 'Hủy',
          okButton: 'OK',
          imageName: 'phone_account_icon',
          additionalPermissions: [],
        },
      };

      CallKeep.setup(options as never);
      CallKeep.setAvailable(true);

      // Xử lý sự kiện từ CallKeep
      CallKeep.addEventListener('answerCall', this.handleAnswerCallKeep);
      CallKeep.addEventListener('endCall', this.handleEndCallKeep);
      CallKeep.addEventListener('didDisplayIncomingCall', this.handleDisplayIncomingCall);
    } catch (error) {
      console.error('Error initializing CallKeep:', error);
    }
  }

  async start(config: PBXConfig): Promise<void> {
    try {
      this.config = config;
      this.extension = config.extension;

      // Kết nối đến signaling server qua IP máy dev (cùng WiFi)
      const socketUrl = `http://172.16.1.119:3000`; // IP máy dev
      console.log('🔌 Step 1: Creating socket to:', socketUrl);
      
      try {
        this.socket = io(socketUrl, {
          auth: {
            extension: config.extension,
            password: config.password,
          },
          reconnection: true,
          reconnectionDelay: 1000,
          reconnectionAttempts: 5,
          transports: ['websocket', 'polling'],
          timeout: 10000,
        });
        
        console.log('🔌 Step 2: Socket created, ID:', this.socket?.id || 'pending');
        console.log('🔌 Step 3: Socket connected:', this.socket?.connected);
        
      } catch (err) {
        console.error('❌ Error creating socket:', err);
        throw err;
      }
      
      console.log('🔌 Step 4: Registering event listeners...');
      
      // Log ALL socket events for debugging
      this.socket.onAny((eventName, ...args) => {
        console.log(`🔌 Socket event: ${eventName}`, args);
      });
      
      // Log connection events
      this.socket.on('connect', () => {
        console.log('✅ Socket.io connected! ID:', this.socket?.id);
      });
      
      this.socket.on('disconnect', (reason) => {
        console.log('❌ Socket.io disconnected:', reason);
      });
      
      this.socket.on('connect_error', (error) => {
        console.error('❌ Socket.io connect_error:', error);
        console.error('❌ Error details:', JSON.stringify(error, null, 2));
      });
      
      this.socket.on('error', (error) => {
        console.error('❌ Socket.io error:', error);
      });
      
      console.log('🔌 Step 4.5: About to connect, socket.connected =', this.socket.connected);

      console.log('🔌 Step 5: Event listeners registered');
      this.setupSocketListeners();
      console.log('🔌 Step 6: Call listeners setup complete');

      return new Promise((resolve, reject) => {
        console.log('🔌 Step 7: Waiting for connection (10s timeout)...');
        const timeout = setTimeout(() => {
          console.error('❌ CONNECTION TIMEOUT! No response after 10s');
          console.error('Socket state:', {
            connected: this.socket?.connected,
            id: this.socket?.id,
          });
          reject(new Error('Connection timeout'));
        }, 10000);

        this.socket!.on('connect', () => {
          clearTimeout(timeout);
          console.log('Connected to signaling server');
          // Đăng ký extension
          this.socket!.emit('register', {
            extension: config.extension,
          });
          resolve();
        });

        this.socket!.on('connect_error', (error) => {
          clearTimeout(timeout);
          console.error('Connection error:', error);
          reject(error);
        });

        this.socket!.on('registered', () => {
          console.log('Extension registered successfully');
        });

        this.socket!.on('registration-error', (error) => {
          console.error('Registration error:', error);
          reject(new Error('Registration failed'));
        });
      });
    } catch (error) {
      console.error('Error starting WebRTC service:', error);
      throw error;
    }
  }

  async stop(): Promise<void> {
    try {
      if (this.currentCall) {
        await this.hangupCall(this.currentCall.id);
      }

      if (this.socket) {
        this.socket.disconnect();
        this.socket = null;
      }

      this.config = null;
      this.extension = '';
    } catch (error) {
      console.error('Error stopping WebRTC service:', error);
      throw error;
    }
  }

  private setupSocketListeners(): void {
    if (!this.socket) return;

    // Nhận cuộc gọi đến
    this.socket.on('incoming-call', async (data: {from: string; callId: string}) => {
      await this.handleIncomingCall(data);
    });

    // Nhận offer từ caller
    this.socket.on('offer', async (data: {from: string; offer: any}) => {
      await this.handleOffer(data);
    });

    // Nhận answer từ callee
    this.socket.on('answer', async (data: {from: string; answer: any}) => {
      await this.handleAnswer(data);
    });

    // Nhận ICE candidate
    this.socket.on('ice-candidate', async (data: {from: string; candidate: any}) => {
      await this.handleIceCandidate(data);
    });

    // Cuộc gọi bị từ chối
    this.socket.on('call-rejected', (data: {from: string}) => {
      this.handleCallRejected(data);
    });

    // Cuộc gọi bị kết thúc
    this.socket.on('hangup', (data: {from: string}) => {
      this.handleRemoteHangup(data);
    });
  }

  setNavigationRef(ref: any): void {
    this.navigationRef = ref;
  }

  async makeCall(remoteNumber: string): Promise<string> {
    try {
      if (!this.socket || !this.socket.connected) {
        throw new Error('Not connected to signaling server');
      }

      const callId = `call-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      this.currentCall = {
        id: callId,
        remoteNumber,
        state: 'calling',
        direction: 'outgoing',
        startTime: new Date(),
      };

      // Lấy local media stream
      await this.setupLocalStream();

      // Tạo peer connection
      await this.createPeerConnection();

      // Gửi yêu cầu cuộc gọi
      this.socket.emit('call', {
        to: remoteNumber,
        from: this.extension,
        callId,
      });

      // Tạo và gửi offer
      const offer = await this.peerConnection!.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: false,
      });

      await this.peerConnection!.setLocalDescription(offer);

      this.socket.emit('offer', {
        to: remoteNumber,
        from: this.extension,
        offer: offer,
      });

      // Điều hướng đến màn hình cuộc gọi
      if (this.navigationRef?.isReady()) {
        this.navigationRef.navigate('Call', {
          callId,
          remoteNumber,
          remoteName: remoteNumber,
        });
      }

      this.notifyCallListeners(this.currentCall);
      return callId;
    } catch (error) {
      console.error('Error making call:', error);
      throw error;
    }
  }

  async answerCall(callId: string): Promise<void> {
    try {
      if (!this.currentCall || this.currentCall.id !== callId) {
        throw new Error('No active incoming call');
      }

      // Setup local stream và peer connection đã được tạo ở handleIncomingCall
      
      this.currentCall.state = 'connected';
      this.notifyCallListeners(this.currentCall);
    } catch (error) {
      console.error('Error answering call:', error);
      throw error;
    }
  }

  async hangupCall(callId: string): Promise<void> {
    try {
      if (this.socket && this.currentCall) {
        this.socket.emit('hangup', {
          to: this.currentCall.remoteNumber,
          from: this.extension,
        });
      }

      await this.cleanupCall();

      if (this.currentCall && this.currentCall.id === callId) {
        this.currentCall.state = 'ended';
        this.currentCall.endTime = new Date();
        this.notifyCallListeners(this.currentCall);
        this.currentCall = null;
      }
    } catch (error) {
      console.error('Error hanging up call:', error);
      throw error;
    }
  }

  private async setupLocalStream(): Promise<void> {
    try {
      const stream = await mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      this.localStream = stream;
    } catch (error) {
      console.error('Error getting user media:', error);
      throw error;
    }
  }

  private async createPeerConnection(): Promise<void> {
    try {
      this.peerConnection = new RTCPeerConnection(this.rtcConfiguration);

      // Thêm local stream tracks
      if (this.localStream) {
        this.localStream.getTracks().forEach(track => {
          this.peerConnection!.addTrack(track, this.localStream!);
        });
      }

      // Xử lý ICE candidates
      this.peerConnection.onicecandidate = (event: any) => {
        if (event.candidate && this.socket && this.currentCall) {
          this.socket.emit('ice-candidate', {
            to: this.currentCall.remoteNumber,
            from: this.extension,
            candidate: event.candidate,
          });
        }
      };

      // Xử lý remote stream
      this.peerConnection.ontrack = (event: any) => {
        if (event.streams && event.streams[0]) {
          this.remoteStream = event.streams[0];
          console.log('Received remote stream');
        }
      };

      // Xử lý connection state changes
      this.peerConnection.onconnectionstatechange = () => {
        const state = this.peerConnection?.connectionState;
        console.log('Connection state:', state);

        if (state === 'connected' && this.currentCall) {
          this.currentCall.state = 'connected';
          this.notifyCallListeners(this.currentCall);
        } else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
          this.cleanupCall();
        }
      };
    } catch (error) {
      console.error('Error creating peer connection:', error);
      throw error;
    }
  }

  private async handleIncomingCall(data: {from: string; callId: string}): Promise<void> {
    try {
      this.currentCall = {
        id: data.callId,
        remoteNumber: data.from,
        state: 'ringing',
        direction: 'incoming',
        startTime: new Date(),
      };

      // Setup local stream và peer connection
      await this.setupLocalStream();
      await this.createPeerConnection();

      // Hiển thị native call UI
      try {
        CallKeep.displayIncomingCall(
          data.callId,
          data.from,
          data.from,
          'number',
          false,
        );
      } catch (error) {
        console.error('Error displaying incoming call:', error);
      }

      // Điều hướng đến màn hình cuộc gọi
      if (this.navigationRef?.isReady()) {
        this.navigationRef.navigate('Call', {
          callId: data.callId,
          remoteNumber: data.from,
          remoteName: data.from,
        });
      }

      this.notifyCallListeners(this.currentCall);
    } catch (error) {
      console.error('Error handling incoming call:', error);
    }
  }

  private async handleOffer(data: {from: string; offer: any}): Promise<void> {
    try {
      if (!this.peerConnection) {
        console.error('No peer connection for offer');
        return;
      }

      await this.peerConnection.setRemoteDescription(
        new RTCSessionDescription(data.offer),
      );

      // Tạo answer
      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);

      // Gửi answer
      if (this.socket) {
        this.socket.emit('answer', {
          to: data.from,
          from: this.extension,
          answer: answer,
        });
      }

      if (this.currentCall) {
        this.currentCall.state = 'ringing';
        this.notifyCallListeners(this.currentCall);
      }
    } catch (error) {
      console.error('Error handling offer:', error);
    }
  }

  private async handleAnswer(data: {from: string; answer: any}): Promise<void> {
    try {
      if (!this.peerConnection) {
        console.error('No peer connection for answer');
        return;
      }

      await this.peerConnection.setRemoteDescription(
        new RTCSessionDescription(data.answer),
      );
    } catch (error) {
      console.error('Error handling answer:', error);
    }
  }

  private async handleIceCandidate(data: {from: string; candidate: any}): Promise<void> {
    try {
      if (!this.peerConnection) {
        console.error('No peer connection for ICE candidate');
        return;
      }

      await this.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
    } catch (error) {
      console.error('Error handling ICE candidate:', error);
    }
  }

  private handleCallRejected(data: {from: string}): void {
    if (this.currentCall) {
      this.currentCall.state = 'failed';
      this.notifyCallListeners(this.currentCall);
      this.cleanupCall();
    }
  }

  private handleRemoteHangup(data: {from: string}): void {
    if (this.currentCall) {
      this.currentCall.state = 'ended';
      this.currentCall.endTime = new Date();
      this.notifyCallListeners(this.currentCall);
      this.cleanupCall();
    }
  }

  private async cleanupCall(): Promise<void> {
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }

    this.remoteStream = null;
  }

  private handleAnswerCallKeep = (data: {callUUID: string}): void => {
    this.answerCall(data.callUUID);
  };

  private handleEndCallKeep = (data: {callUUID: string}): void => {
    this.hangupCall(data.callUUID);
  };

  private handleDisplayIncomingCall = (data: any): void => {
    // Call đã được hiển thị
  };

  getCurrentCall(): CallInfo | null {
    return this.currentCall;
  }

  onCallStateChange(listenerId: string, callback: (call: CallInfo) => void): void {
    this.callListeners.set(listenerId, callback);
  }

  removeCallStateListener(listenerId: string): void {
    this.callListeners.delete(listenerId);
  }

  private notifyCallListeners(call: CallInfo): void {
    this.callListeners.forEach(callback => {
      callback(call);
    });
  }

  isRegistered(): boolean {
    return this.socket !== null && this.socket.connected;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }
}

