import {PBXConfig, CallInfo, CallState} from '../types';
import {resolvePbxWebSocketConnection} from './resolvePbxWebSocketUrl';
import {
  RTCPeerConnection,
  RTCSessionDescription,
  mediaDevices,
  MediaStream,
} from 'react-native-webrtc';
import CallKeep from 'react-native-callkeep';
import {PermissionsAndroid, Platform} from 'react-native';
import {upgradeWebRtcDebugError} from '../utils/webRtcDebugGuard';

/**
 * WebSocket SIP Service
 * Professional SIP implementation using WebSocket for signaling
 */

export class WebSocketSipService {
  private static instance: WebSocketSipService;
  private ws: WebSocket | null = null;
  private config: PBXConfig | null = null;
  /** Host SIP (không cổng), sau resolve từ serverIp */
  private sipHost: string = '';
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private callId: string = '';
  private branch: string = '';
  private tag: string = '';
  private currentCallInfo: CallInfo | null = null;
  private answered200OK: boolean = false; // Track if 200 OK for INVITE was handled
  private lastDialedNumber: string | null = null; // Lưu số vừa gọi để reuse khi proxy auth
  private inviteProxyAuthTried: boolean = false; // Tránh loop 407
  private lastInviteNonce: string = ''; // Lưu nonce 407 cuối cùng để phân biệt retry hợp lệ vs loop
  /** Dialog sau 200 OK INVITE — dùng cho BYE (RFC 3261) */
  private remoteContactUri: string = '';
  /** Giá trị header To đầy đủ từ 200 OK (URI + tag) */
  private remoteToHeader: string = '';
  private lastInviteCSeq: number = 1;
  private recordRoutes: string[] = [];
  private isSipRegistered: boolean = false; // Track SIP registration status
  private registerCSeq: number = 1; // CSeq counter cho REGISTER
  private registerTag: string = ''; // Tag cho REGISTER
  private registerCallId: string = ''; // Call-ID cho REGISTER
  private registerAuthTried: boolean = false; // Tránh loop 401 cho REGISTER
  private lastRegisterNonce: string = ''; // Lưu nonce đã thử để tránh loop
  private registerUriFormatTried: number = 0; // Track URI format đã thử (0=chưa, 1=sip:server, 2=sip:user@server, 3=server only, 4=sip:server no qop in header)
  
  private callStateListeners: Map<string, (callInfo: CallInfo) => void> = new Map();
  private navigationRef: any = null;

  private constructor() {
    // KHÔNG setup CallKeep trong constructor để tránh crash
  }

  static getInstance(): WebSocketSipService {
    if (!WebSocketSipService.instance) {
      WebSocketSipService.instance = new WebSocketSipService();
    }
    return WebSocketSipService.instance;
  }

  setNavigationRef(ref: any) {
    this.navigationRef = ref;
  }

  /** Domain/host dùng trong SIP URI (REGISTER, From, To, digest) */
  private getSipHost(): string {
    if (!this.config) {
      return '';
    }
    return this.config.sipDomain || this.sipHost || this.config.serverIp.trim();
  }

  /** Lưu Contact / To / CSeq / Record-Route từ 200 OK INVITE để BYE đúng dialog */
  private captureDialogFromInviteOk(message: string): void {
    const contactLine = message.match(/^Contact:\s*(.+)$/im)?.[1]?.trim();
    if (contactLine) {
      const angle = contactLine.match(/^<([^>]+)>/);
      const bare = contactLine.match(/^([^<;>\s]+)/);
      this.remoteContactUri = (angle?.[1] || bare?.[1] || contactLine).trim();
    }
    const toVal = message.match(/^To:\s*(.+)$/im)?.[1]?.trim();
    if (toVal) {
      this.remoteToHeader = toVal;
    }
    const cseqM = message.match(/CSeq:\s*(\d+)\s+INVITE/i);
    if (cseqM) {
      this.lastInviteCSeq = parseInt(cseqM[1], 10);
    }
    this.recordRoutes = [];
    for (const line of message.split(/\r?\n/)) {
      if (/^Record-Route:/i.test(line)) {
        this.recordRoutes.push(line.replace(/^Record-Route:\s*/i, '').trim());
      }
    }
  }

  private resetInviteDialog(): void {
    this.remoteContactUri = '';
    this.remoteToHeader = '';
    this.lastInviteCSeq = 1;
    this.recordRoutes = [];
  }

  /**
   * Đăng ký listener cho call state changes
   */
  onCallStateChange(listenerId: string, callback: (callInfo: CallInfo) => void) {
    this.callStateListeners.set(listenerId, callback);
  }

  /**
   * Xóa listener
   */
  removeCallStateListener(listenerId: string) {
    this.callStateListeners.delete(listenerId);
  }

  /**
   * Notify all listeners
   */
  private notifyCallStateChange(state: CallState, callInfo?: Partial<CallInfo>) {
    const fullCallInfo: CallInfo = {
      callId: this.callId,
      remoteNumber: callInfo?.remoteNumber || '',
      direction: callInfo?.direction || 'outgoing',
      state: state,
      startTime: callInfo?.startTime,
      errorMessage: callInfo?.errorMessage,
    };
    
    this.currentCallInfo = fullCallInfo;
    
    // Notify all listeners
    this.callStateListeners.forEach(callback => {
      callback(fullCallInfo);
    });
  }

  /**
   * Connect to WebSocket (LOGIN - KHÔNG SỬA)
   */
  async start(config: PBXConfig): Promise<void> {
    try {
      // LƯU CONFIG để dùng cho calling
      this.config = config;

      const {wsUrl, sipHost} = resolvePbxWebSocketConnection(config);
      this.sipHost = sipHost;

      console.log('🔌 Connecting WebSocket SIP Service');
      console.log('🔌 URL:', wsUrl);
      console.log('🔌 SIP host:', this.getSipHost());
      console.log('📞 Extension:', config.extension);

      return new Promise((resolve, reject) => {
        console.log('🔌 Creating WebSocket connection...');
        
        try {
          // Dùng subprotocol 'sip' giống JsSIP để Kamailio/Freeswitch chấp nhận WebSocket
          this.ws = new WebSocket(wsUrl, 'sip');
          
          console.log('✅ WebSocket created');
          console.log('🔌 ReadyState:', this.ws.readyState);
          console.log('🔌 URL:', this.ws.url);
          
        } catch (err: any) {
          console.error('❌ Error creating WebSocket:', err);
          console.error('❌ Error message:', err?.message);
          console.error('❌ Error stack:', err?.stack);
          reject(err);
          return;
        }

        let connected = false;

        this.ws.onopen = (event) => {
          connected = true;
          console.log('✅✅✅ WebSocket CONNECTED! ✅✅✅');
          console.log('🔌 ReadyState:', this.ws?.readyState);
          console.log('🔌 Event:', event);
          
          // ✅ Tự động REGISTER sau khi WebSocket connect thành công
          console.log('📝 Auto-registering SIP after WebSocket connection...');
          setTimeout(() => {
            this.register().catch(err => {
              console.error('❌ Auto-register failed:', err);
            });
          }, 500); // Đợi 500ms để WebSocket ổn định
          
          resolve();
        };

        this.ws.onmessage = (event) => {
          console.log('📥 Message received:', event.data);
          this.handleSipMessage(event.data);
        };

        this.ws.onerror = (event: any) => {
          console.error('❌❌❌ WebSocket ERROR! ❌❌❌');
          console.error('❌ Event:', event);
          console.error('❌ Type:', typeof event);
          console.error('❌ Keys:', Object.keys(event || {}));
          
          if (event.message) console.error('❌ Message:', event.message);
          if (event.error) console.error('❌ Error:', event.error);
          if (event.code) console.error('❌ Code:', event.code);
          
          if (!connected) {
            reject(new Error('WebSocket error'));
          }
        };

        this.ws.onclose = (event: any) => {
          console.log('❌ WebSocket CLOSED');
          console.log('❌ Code:', event?.code);
          console.log('❌ Reason:', event?.reason);
          console.log('❌ WasClean:', event?.wasClean);
          
          if (!connected) {
            reject(new Error('WebSocket closed before connecting'));
          }
        };

        // Timeout
        setTimeout(() => {
          if (!connected) {
            console.error('⏰ TIMEOUT! No connection after 10s');
            console.error('🔌 Final readyState:', this.ws?.readyState);
            reject(new Error('Connection timeout'));
          }
        }, 10000);
      });
    } catch (error) {
      console.error('❌ Fatal error:', error);
      throw error;
    }
  }

  /**
   * CHECK REGISTERED (THÊM MỚI)
   */
  isRegistered(): boolean {
    return this.isSipRegistered && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * REGISTER SIP với server
   */
  async register(): Promise<void> {
    try {
      if (!this.config || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        throw new Error('WebSocket not connected or config missing');
      }

      console.log('═══════════════════════════════════════════════════════');
      console.log('📝 ========== STARTING SIP REGISTER ==========');
      console.log('📝 Extension:', this.config.extension);
      console.log('📝 Server (nhập):', this.config.serverIp);
      console.log('📝 SIP host:', this.getSipHost());
      console.log('📝 Password Length:', this.config.password ? this.config.password.length : 0);
      console.log('📝 Password (first 2 chars):', this.config.password ? this.config.password.substring(0, 2) + '***' : 'MISSING');
      console.log('📝 WebSocket ReadyState:', this.ws.readyState);
      console.log('📝 WebSocket URL:', this.ws.url);
      console.log('═══════════════════════════════════════════════════════');

      // ✅ Reset flags cho register mới
      this.registerAuthTried = false;
      this.lastRegisterNonce = '';
      this.registerUriFormatTried = 0;
      this.registerCSeq = 1;

      // Tạo Call-ID, Tag, Branch cho REGISTER
      this.registerCallId = this.generateTag();
      this.registerTag = this.generateTag();
      const branch = this.generateBranch();
      const fakeDomain = `${this.generateTag()}.invalid`;

      const domainForFromTo = this.getSipHost();

      const fromUri = `sip:${this.config.extension}@${domainForFromTo}`;
      const toUri = `sip:${this.config.extension}@${domainForFromTo}`;
      const contactUri = `sip:${this.config.extension}@${fakeDomain};transport=ws`;

      const register = [
        `REGISTER sip:${this.getSipHost()} SIP/2.0`,
        `Via: SIP/2.0/${this.config.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${branch}`,
        `Max-Forwards: 69`,
        `To: <${toUri}>`,
        `From: <${fromUri}>;tag=${this.registerTag}`,
        `Call-ID: ${this.registerCallId}`,
        `CSeq: ${this.registerCSeq} REGISTER`,
        `Contact: <${contactUri}>;expires=3600`,
        `Expires: 3600`,
        `Allow: INVITE,ACK,CANCEL,BYE,UPDATE,MESSAGE,OPTIONS,REFER,INFO,NOTIFY`,
        `Supported: path,gruu,outbound`,
        `User-Agent: t3-mobile-app-rn/1.0.0`,
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');

      console.log('📤 Sending REGISTER request:');
      console.log(register.substring(0, 500));
      
      this.ws.send(register);
      console.log('✅ REGISTER request sent!');
      
    } catch (error) {
      console.error('❌ Error sending REGISTER:', error);
      throw error;
    }
  }

  /**
   * Xử lý 401 Unauthorized cho REGISTER (Digest Authentication)
   */
  private handle401RegisterAuth(message: string) {
    try {
      if (!this.config || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        console.error('❌ 401 but WebSocket or config is not ready');
        return;
      }

      // ✅ FIX: Tránh loop vô tận - thử tối đa 2 format URI
      const lines = message.split('\r\n');
      const wwwAuthLine = lines.find(l => l.toLowerCase().startsWith('www-authenticate:'));
      let currentNonce = '';
      if (wwwAuthLine) {
        const nonceMatch = wwwAuthLine.match(/nonce="([^"]+)"/i);
        currentNonce = nonceMatch ? nonceMatch[1] : '';
      }
      
      if (this.registerAuthTried) {
        // Nếu nonce giống lần trước → đã thử format này rồi
        if (currentNonce === this.lastRegisterNonce) {
          // Thử format tiếp theo
          if (this.registerUriFormatTried === 1) {
            console.log('🔄 Format 1 failed, trying format 2 (sip:user@server)...');
            this.registerAuthTried = false; // Reset để thử format 2
            this.registerUriFormatTried = 2;
          } else if (this.registerUriFormatTried === 2) {
            console.log('🔄 Format 2 failed, trying format 3 (server only, no sip:)...');
            this.registerAuthTried = false; // Reset để thử format 3
            this.registerUriFormatTried = 3;
          } else if (this.registerUriFormatTried === 3) {
            console.log('🔄 Format 3 failed, trying format 4 (sip:server, no qop in header)...');
            this.registerAuthTried = false; // Reset để thử format 4
            this.registerUriFormatTried = 4;
          } else {
            // Đã thử cả 4 format → dừng
            console.error('═══════════════════════════════════════════════════════');
            console.error('❌ REGISTER FAILED - All URI formats tried!');
            console.error('═══════════════════════════════════════════════════════');
            console.error('❌ Extension:', this.config?.extension);
            console.error('❌ Server:', this.config?.serverIp);
            console.error('❌ Đã thử 4 format URI khác nhau, tất cả đều bị 401');
            console.error('');
            console.error('💡 CÁC NGUYÊN NHÂN CÓ THỂ:');
            console.error('   1. Password SAI - Kiểm tra lại password');
            console.error('   2. Extension không được phép register từ WebSocket');
            console.error('   3. Server configuration issue');
            console.error('   4. Realm/Username không đúng');
            console.error('');
            console.error('🔍 CÁCH DEBUG:');
            console.error('   1. Thử đăng nhập với extension khác (ví dụ: 1002)');
            console.error('   2. Kiểm tra password có đúng không');
            console.error('   3. Kiểm tra trên server xem extension có được phép register không');
            console.error('   4. So sánh với MicroSIP - xem Authorization header có giống không');
            console.error('');
            console.error('📋 LOG CHI TIẾT:');
            console.error('   - Xem log phía trên để verify MD5 hash');
            console.error('   - Copy log và so sánh với MicroSIP packet');
            console.error('═══════════════════════════════════════════════════════');
            return;
          }
        } else {
          // Nonce mới → reset và thử lại format 1
          console.log('🔄 New nonce received, retrying REGISTER auth with format 1...');
          this.registerAuthTried = false;
          this.registerUriFormatTried = 1;
        }
      } else {
        // Lần đầu → thử format 1
        this.registerUriFormatTried = 1;
      }

      console.log('🔐 ========== HANDLING 401 FOR REGISTER ==========');

      // lines và wwwAuthLine đã được khai báo ở trên
      if (!wwwAuthLine) {
        console.error('❌ No WWW-Authenticate header in 401');
        return;
      }

      // Parse WWW-Authenticate header
      // WWW-Authenticate: Digest realm="...", nonce="...", qop="auth", algorithm=MD5
      const realmMatch = wwwAuthLine.match(/realm="([^"]+)"/i);
      const nonceMatch = wwwAuthLine.match(/nonce="([^"]+)"/i);
      const qopMatch = wwwAuthLine.match(/qop="([^"]+)"/i);

      const realm = realmMatch ? realmMatch[1] : this.getSipHost();
      const nonce = nonceMatch ? nonceMatch[1] : '';
      const qop = qopMatch ? qopMatch[1] : 'auth';

      if (!nonce) {
        console.error('❌ No nonce in WWW-Authenticate');
        return;
      }

      // Lưu nonce để kiểm tra loop
      this.lastRegisterNonce = nonce;
      this.registerAuthTried = true;

      const username = this.config.extension;
      const password = this.config.password;
      const method = 'REGISTER';
      
      console.log('🔐 REGISTER Digest Auth Credentials:');
      console.log('🔐 Username:', username);
      console.log('🔐 Password:', password);
      console.log('🔐 Realm:', realm);
      console.log('🔐 Nonce:', nonce);
      
      // ✅ FIX: Thử format URI khác cho REGISTER
      // Format 1: sip:serverIp (theo RFC, thường dùng cho REGISTER)
      // Format 2: sip:extension@serverIp (một số server yêu cầu)
      // Format 3: serverIp only (không có sip:) - một số server yêu cầu
      // Format 4: sip:serverIp nhưng không có qop trong header (một số server có bug)
      let digestUri: string;
      if (this.registerUriFormatTried === 1 || this.registerUriFormatTried === 4) {
        digestUri = `sip:${this.getSipHost()}`;
        if (this.registerUriFormatTried === 1) {
          console.log('🔐 Trying URI format 1 (sip:server):', digestUri);
        } else {
          console.log('🔐 Trying URI format 4 (sip:server, no qop in header):', digestUri);
        }
      } else if (this.registerUriFormatTried === 2) {
        digestUri = `sip:${this.config.extension}@${this.getSipHost()}`;
        console.log('🔐 Trying URI format 2 (sip:extension@server):', digestUri);
      } else {
        digestUri = this.getSipHost(); // Chỉ domain, không có sip:
        console.log('🔐 Trying URI format 3 (server only, no sip:):', digestUri);
      }
      
      const nc = '00000001';
      const cnonce = this.generateTag();

      // Tính HA1, HA2, response theo RFC 2617
      const ha1Input = `${username}:${realm}:${password}`;
      const ha1 = this.md5(ha1Input);
      
      const ha2Input = `${method}:${digestUri}`;
      const ha2 = this.md5(ha2Input);
      
      // ✅ FIX: Thử cả 2 cách tính response
      // Cách 1: Với qop (RFC 2617 chuẩn khi có qop)
      // Cách 2: Không có qop (một số server yêu cầu)
      let response: string;
      let responseFormula: string;
      let responseInput: string;
      
      if (this.registerUriFormatTried === 3) {
        // Format 3: Thử không có qop trong response calculation
        responseInput = `${ha1}:${nonce}:${ha2}`;
        response = this.md5(responseInput);
        responseFormula = 'MD5(HA1:nonce:HA2) - NO QOP';
      } else {
        // Format 1, 2, 4: Dùng qop trong calculation (RFC 2617 chuẩn)
        responseInput = `${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`;
        response = this.md5(responseInput);
        responseFormula = 'MD5(HA1:nonce:nc:cnonce:qop:HA2) - WITH QOP';
      }
      
      // 🔍 DEBUG: Log chi tiết để verify
      console.log('═══════════════════════════════════════════════════════');
      console.log('🔐 DIGEST AUTHENTICATION DEBUG:');
      console.log('🔐 Username:', username);
      console.log('🔐 Realm:', realm);
      console.log('🔐 Password:', password);
      console.log('🔐 Method:', method);
      console.log('🔐 Digest URI:', digestUri);
      console.log('🔐 Nonce:', nonce);
      console.log('🔐 QOP:', qop);
      console.log('🔐 NC:', nc);
      console.log('🔐 CNONCE:', cnonce);
      console.log('───────────────────────────────────────────────────────');
      console.log('🔐 HA1 Input:', ha1Input);
      console.log('🔐 HA1 (MD5):', ha1);
      console.log('🔐 HA2 Input:', ha2Input);
      console.log('🔐 HA2 (MD5):', ha2);
      console.log('───────────────────────────────────────────────────────');
      console.log('🔐 Response Formula:', responseFormula);
      console.log('🔐 Response Input:', responseInput);
      console.log('🔐 Response (MD5):', response);
      console.log('═══════════════════════════════════════════════════════');
      console.log('');
      console.log('💡 Bạn có thể verify MD5 online tại:');
      console.log('   https://www.md5hashgenerator.com/');
      console.log('   Hoặc dùng: echo -n "string" | md5sum');
      console.log('');

      // Tăng CSeq cho REGISTER lần 2
      this.registerCSeq++;
      const newBranch = this.generateBranch();
      const fakeDomain = `${this.generateTag()}.invalid`;

      const domainForFromTo = this.getSipHost();
      const fromUri = `sip:${this.config.extension}@${domainForFromTo}`;
      const toUri = `sip:${this.config.extension}@${domainForFromTo}`;
      const contactUri = `sip:${this.config.extension}@${fakeDomain};transport=ws`;

      // Tạo Authorization header
      // ✅ FIX: Theo packet MicroSIP thành công:
      // - qop=auth (KHÔNG có dấu ngoặc kép)
      // - algorithm=MD5 (KHÔNG có dấu ngoặc kép)
      // - username, realm, nonce, uri, response, cnonce CÓ dấu ngoặc kép
      // - nc không có dấu ngoặc kép (đã đúng)
      let authorization: string;
      if (this.registerUriFormatTried === 3 || this.registerUriFormatTried === 4) {
        // Format 3, 4: Không có qop, nc, cnonce trong header
        authorization =
          `Authorization: Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${digestUri}", ` +
          `response="${response}", algorithm=MD5`;
      } else {
        // Format 1, 2: Có qop, nc, cnonce trong header (theo MicroSIP format)
        authorization =
          `Authorization: Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${digestUri}", ` +
          `response="${response}", algorithm=MD5, cnonce="${cnonce}", qop=${qop}, nc=${nc}`;
      }
      
      console.log('🔐 Full Authorization header:');
      console.log(authorization);

      // ✅ CRITICAL FIX: Gửi ACK cho 401 TRƯỚC khi gửi REGISTER mới
      // Theo RFC 3261, client PHẢI gửi ACK cho bất kỳ final response nào (4xx/5xx/6xx)
      console.log('📤 Sending ACK for 401 REGISTER response...');
      
      // Parse To tag và CSeq từ 401 response
      const toHeaderMatch = message.match(/To:\s*<([^>]+)>;tag=([^\s\r\n]+)/i);
      const toTagFrom401 = toHeaderMatch ? toHeaderMatch[2] : '';
      const toUriFrom401 = toHeaderMatch ? toHeaderMatch[1] : `sip:${this.config.extension}@${this.getSipHost()}`;
      
      // Parse CSeq từ 401 response (CSeq của REGISTER request gốc)
      const cseqMatch = message.match(/CSeq:\s*(\d+)\s+REGISTER/i);
      const originalCSeq = cseqMatch ? parseInt(cseqMatch[1]) : this.registerCSeq - 1;
      
      // Tìm branch của REGISTER request gốc từ Via header trong 401 response
      const viaHeaderMatch = message.match(/Via:.*branch=([^\s;]+)/i);
      const originalBranch = viaHeaderMatch ? viaHeaderMatch[1] : this.generateBranch();
      
      const ack401 = [
        `ACK ${toUriFrom401} SIP/2.0`,
        `Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${originalBranch}`,
        `Max-Forwards: 69`,
        `To: <${toUriFrom401}>;tag=${toTagFrom401}`,
        `From: <${fromUri}>;tag=${this.registerTag}`,
        `Call-ID: ${this.registerCallId}`,
        `CSeq: ${originalCSeq} ACK`, // CSeq của REGISTER request gốc
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');
      
      console.log('📤 ACK for 401 REGISTER (first 300 chars):');
      console.log(ack401.substring(0, 300));
      this.ws.send(ack401);
      console.log('✅ ACK for 401 REGISTER sent!');

      const register = [
        `REGISTER sip:${this.getSipHost()} SIP/2.0`,
        `Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${newBranch}`,
        `Max-Forwards: 69`,
        `To: <${toUri}>`,
        `From: <${fromUri}>;tag=${this.registerTag}`,
        `Call-ID: ${this.registerCallId}`,
        `CSeq: ${this.registerCSeq} REGISTER`,
        `Contact: <${contactUri}>;expires=3600`,
        `Expires: 3600`,
        authorization,
        `Allow: INVITE,ACK,CANCEL,BYE,UPDATE,MESSAGE,OPTIONS,REFER,INFO,NOTIFY`,
        `Supported: path,gruu,outbound`,
        `User-Agent: t3-mobile-app-rn/1.0.0`,
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');

      console.log('📤 Resending REGISTER with Authorization (first 500 chars):');
      console.log(register.substring(0, 500));
      
      // ✅ Đảm bảo ACK được xử lý trước khi gửi REGISTER mới
      setTimeout(() => {
        this.ws?.send(register);
        console.log('✅ REGISTER with Authorization sent! (after ACK)');
      }, 50);
      
    } catch (error) {
      console.error('❌ Error handling 401 Register Authentication:', error);
    }
  }

  /**
   * GET CURRENT CALL (THÊM MỚI)
   */
  getCurrentCall(): CallInfo | null {
    return this.currentCallInfo;
  }

  /**
   * ANSWER CALL (CallScreen cần)
   */
  async answerCall(callId?: string): Promise<void> {
    console.log('📞 answerCall - TODO: implement');
    // TODO: Implement answer logic
  }

  /**
   * HANGUP CALL (CallScreen cần)
   */
  async hangupCall(callId?: string): Promise<void> {
    await this.endCall(callId);
  }

  /**
   * Xử lý SIP messages
   */
  private handleSipMessage(message: string) {
    const lines = message.split('\r\n');
    const statusLine = lines[0];
    
    console.log('📥 SIP Status:', statusLine);

    // Check if this is a SIP Request (BYE, INVITE, ACK...) or Response (SIP/2.0 ...)
    const isRequest = !statusLine.startsWith('SIP/2.0');
    
    if (isRequest) {
      // Handle SIP Requests
      if (statusLine.startsWith('BYE')) {
        console.log('📴 BYE - Call ended by remote');
        this.sendByeResponse(message);
        this.cleanup();
        this.notifyCallStateChange('ended');
        return;
      }
      
      if (statusLine.startsWith('INVITE')) {
        console.log('📞 INVITE - Incoming call');
        // TODO: Handle incoming call
        return;
      }
      
      // Other requests - ignore for now
      console.log('⚠️ Ignoring SIP request:', statusLine.split(' ')[0]);
      return;
    }

    // Handle SIP Responses (SIP/2.0 ...)
    
    // 100 Trying - ignore
    if (statusLine.includes('100')) {
      console.log('⏳ 100 Trying');
      return;
    }

    // 180 Ringing
    if (statusLine.includes('180') || statusLine.includes('Ringing')) {
      console.log('📞 180 Ringing');
      this.notifyCallStateChange('ringing');
      return;
    }

    // 401 Unauthorized (cho REGISTER)
    if (statusLine.includes('401')) {
      const cseqMatch = message.match(/CSeq: \d+ (\w+)/);
      const method = cseqMatch ? cseqMatch[1] : '';
      
      if (method === 'REGISTER') {
        console.log('═══════════════════════════════════════════════════════');
        console.log('🔐 401 Unauthorized for REGISTER');
        console.log('🔐 Full 401 Response (first 500 chars):');
        console.log(message.substring(0, 500));
        console.log('🔐 Handling Digest Auth...');
        console.log('═══════════════════════════════════════════════════════');
        this.handle401RegisterAuth(message);
        return;
      }

      if (method === 'INVITE') {
        console.log('🔐 401 Unauthorized for INVITE (Asterisk-style auth)');
        this.handle401InviteAuth(message);
        return;
      }
    }

   // 200 OK - phân biệt INVITE vs BYE bằng CSeq
    if (statusLine.includes('200 OK')) {
      const cseqMatch = message.match(/CSeq:\s*(\d+)\s+(\w+)/);
      const cseqNumber = cseqMatch ? parseInt(cseqMatch[1], 10) : NaN;
      const method = cseqMatch ? cseqMatch[2] : '';

      console.log('📥 200 OK for method:', method, 'CSeq:', cseqNumber);

      if (method === 'REGISTER') {
        console.log('✅ 200 OK for REGISTER - SIP registration successful!');
        this.isSipRegistered = true;
        return;
      }

      if (method === 'INVITE') {
        console.log('✅ 200 OK for INVITE - Call answered!');

        // Đã xử lý 200 OK (SDP + setRemote) rồi → chỉ ACK (bản retransmit hoặc trùng)
        if (this.answered200OK) {
          console.log(
            '⚠️ Duplicate 200 OK (đã established) → chỉ gửi ACK, bỏ qua handle200OK',
          );
          this.captureDialogFromInviteOk(message);
          this.sendAck(message);
          return;
        }

        this.handle200OK(message);
        return;
      } else if (method === 'BYE') {
        console.log('✅ 200 OK for BYE - Call ended confirmed');
        // Ignore, just confirmation
        return;
      }
    }
    // 407 Proxy Authentication Required (cho INVITE)
    if (statusLine.includes('407')) {
      console.log('🔐 407 Proxy Authentication Required');
      this.handle407ProxyAuth(message);
      return;
    }

    // 480 Temporarily Unavailable
    if (statusLine.includes('480')) {
      console.error('❌ 480 Temporarily Unavailable');
      console.error('💡 Nguyên nhân có thể:');
      console.error('   1. User không online hoặc chưa đăng ký');
      console.error('   2. Routing issue - server không tìm thấy user');
      console.error('   3. Contact header trong REGISTER không đúng');
      console.error('   4. User bận hoặc không khả dụng');
      console.error('📋 Kiểm tra:');
      console.error('   - User có đang online không?');
      console.error('   - REGISTER đã thành công chưa? (phải có 200 OK)');
      console.error('   - Contact header trong REGISTER có đúng không?');
      this.notifyCallStateChange('failed', {errorMessage: '480 Temporarily Unavailable - User may be offline or unavailable'});
      this.cleanup();
      return;
    }

    // 487 Early Session Terminated
    if (statusLine.includes('487')) {
      console.log('📴 487 Early Session Terminated');
      this.notifyCallStateChange('ended');
      this.cleanup();
      return;
    }

    // 488 Not Acceptable Here
    if (statusLine.includes('488')) {
      console.error('❌ 488 Not Acceptable Here - SDP problem');
      this.notifyCallStateChange('failed', {errorMessage: '488 Not Acceptable Here'});
      this.cleanup();
      return;
    }
    
    // Unknown response
    console.log('⚠️ Unknown SIP response:', statusLine);
  }

  /**
   * Xử lý 200 OK response (QUAN TRỌNG!)
   */
  private async handle200OK(message: string) {
    this.captureDialogFromInviteOk(message);
    try {
      console.log('🎯 Handling 200 OK...');
      
      // Parse SDP from response (flexible parsing)
      let sdpStartIndex = message.indexOf('\r\n\r\n');
      let headerSeparator = '\r\n\r\n';
      
      if (sdpStartIndex === -1) {
        // Try \n\n as fallback
        sdpStartIndex = message.indexOf('\n\n');
        headerSeparator = '\n\n';
      }
      
      if (sdpStartIndex === -1) {
        console.error('❌ No SDP in 200 OK response');
        console.log('📋 Message preview:', message.substring(0, 200));
        return;
      }
      
      console.log('📋 Header separator:', headerSeparator === '\r\n\r\n' ? 'CRLF' : 'LF');
      console.log('📋 SDP start index:', sdpStartIndex);
      
      let remoteSdp = message.substring(sdpStartIndex + headerSeparator.length);
      
      if (!remoteSdp || remoteSdp.length < 10) {
        console.error('❌ Empty or invalid remote SDP');
        console.log('📋 Remote SDP:', remoteSdp);
        return;
      }
      
      // NORMALIZE SDP: 
      // 1. Replace all \r\n with \n first (normalize to LF)
      // 2. Then replace \n with \r\n (normalize to CRLF)
      // 3. Ensure it starts with v=
      // 4. Trim whitespace
      remoteSdp = remoteSdp.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n').trim();
      
      // Ensure it ends with \r\n
      if (!remoteSdp.endsWith('\r\n')) {
        remoteSdp += '\r\n';
      }
      
      // Ensure it starts with v=
      if (!remoteSdp.startsWith('v=')) {
        console.error('❌ SDP does not start with v=');
        console.log('📋 SDP first 100 chars:', remoteSdp.substring(0, 100));
        return;
      }
      
      console.log('📋 Remote SDP received:');
      console.log('📋 SDP length:', remoteSdp.length);
      console.log('📋 SDP first line:', remoteSdp.split('\n')[0]);
      console.log('📋 SDP last 50 chars:', remoteSdp.substring(remoteSdp.length - 50));
      
      // Set remote description
      console.log('🔍 Checking pc:', this.pc ? 'EXISTS' : 'NULL');
      
      if (!this.pc) {
        console.error('❌ RTCPeerConnection is null!');
        return;
      }
      
      console.log('🔗 Setting remote description...');
      console.log('🔗 Current signalingState:', this.pc.signalingState);
      
      // Only set if in correct state
      if (this.pc.signalingState !== 'have-local-offer') {
        console.log('⚠️ Skipping setRemoteDescription (state already stable)');
        // Still send ACK
        this.sendAck(message);
        return;
      }
      
      // Log SDP object before creating
      console.log('🔗 Creating answer with type: answer, sdp length:', remoteSdp.length);
      
      const remoteDesc = new RTCSessionDescription({
        type: 'answer',
        sdp: remoteSdp,
      });
      
      console.log('🔗 Created RTCSessionDescription');
      
      await this.pc.setRemoteDescription(remoteDesc);
      console.log('✅ Remote description set!');
      console.log('✅ New signalingState:', this.pc.signalingState);
      
      // Mark as handled
      this.answered200OK = true;
      
      // Update state to connected
      this.notifyCallStateChange('connected', {startTime: new Date()});
      
      // Send ACK
      this.sendAck(message);
      
    } catch (error: any) {
      console.error('❌ Error handling 200 OK:', error);
      console.error('❌ Error message:', error?.message);
      console.error('❌ Error stack:', error?.stack);
    }
  }

  /**
   * Send ACK (hoàn thành SIP handshake)
   */
  private sendAck(responseMessage: string) {
    try {
      if (!this.ws || !this.config) return;
      
      // Parse headers from 200 OK
      const toHeaderMatch = responseMessage.match(/To:\s*<([^>]+)>/);
      const toUri = toHeaderMatch ? toHeaderMatch[1] : null;
      const toTagMatch = responseMessage.match(/To:.*?tag=([^\s;>]+)/);
      const toTag = toTagMatch ? toTagMatch[1] : '';
      
      const fromHeaderMatch = responseMessage.match(/From:\s*<([^>]+)>/);
      // Fallback From URI: dùng serverIp đúng như người dùng nhập (domain hoặc domain:port)
      const fromUri = fromHeaderMatch ? fromHeaderMatch[1] : `sip:${this.config.extension}@${this.getSipHost()}`;
      
      // Parse Contact URI (ACK phải gửi đến Contact URI!)
      const contactMatch = responseMessage.match(/Contact:\s*<([^>]+)>/);
      const contactUri = contactMatch ? contactMatch[1] : null;

      const cseqInviteMatch = responseMessage.match(/CSeq:\s*(\d+)\s+INVITE/i);
      const inviteCSeq = cseqInviteMatch
        ? parseInt(cseqInviteMatch[1], 10)
        : 1;
      
      console.log('📤 Sending ACK...');
      console.log('📤 From URI:', fromUri);
      console.log('📤 To URI:', toUri);
      console.log('📤 To tag:', toTag);
      console.log('📤 Contact URI:', contactUri);
      
      if (!contactUri || !toUri) {
        console.error('❌ Missing Contact or To URI in 200 OK!');
        return;
      }
      
      const ack = [
        `ACK ${contactUri} SIP/2.0`,
        `Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${this.generateTag()}.invalid;branch=${this.generateBranch()}`,
        `Max-Forwards: 69`,
        `To: <${toUri}>;tag=${toTag}`,  // To header vẫn giữ nguyên
        `From: <${fromUri}>;tag=${this.tag}`,
        `Call-ID: ${this.callId}`,
        `CSeq: ${inviteCSeq} ACK`,
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');
      
      console.log('📤 ACK (first 300 chars):');
      console.log(ack.substring(0, 300));
      this.ws.send(ack);
      console.log('✅ ACK sent!');
      
    } catch (error) {
      console.error('❌ Error sending ACK:', error);
    }
  }

  /**
   * Send 200 OK response to BYE
   */
  private sendByeResponse(byeMessage: string) {
    try {
      if (!this.ws || !this.config) return;
      
      // Parse headers from BYE request
      const viaMatch = byeMessage.match(/Via: (.+)/);
      const fromMatch = byeMessage.match(/From: (.+)/);
      const toMatch = byeMessage.match(/To: (.+)/);
      const callIdMatch = byeMessage.match(/Call-ID: (.+)/);
      const cseqMatch = byeMessage.match(/CSeq: (\d+) BYE/);
      
      if (!viaMatch || !fromMatch || !toMatch || !callIdMatch || !cseqMatch) {
        console.error('❌ Cannot parse BYE headers');
        return;
      }
      
      console.log('📤 Sending 200 OK for BYE...');
      
      const response = [
        `SIP/2.0 200 OK`,
        `Via: ${viaMatch[1]}`,  // Use Via from request
        `From: ${fromMatch[1]}`,
        `To: ${toMatch[1]}`,
        `Call-ID: ${callIdMatch[1].trim()}`,
        `CSeq: ${cseqMatch[1]} BYE`,
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');
      
      console.log('📤 200 OK response (first 300 chars):');
      console.log(response.substring(0, 300));
      
      this.ws.send(response);
      console.log('✅ 200 OK sent for BYE');
      
    } catch (error) {
      console.error('❌ Error sending BYE response:', error);
    }
  }

  /**
   * Request microphone permission
   */
  private async requestMicrophonePermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      try {
        console.log('🎤 Checking microphone permission...');
        
        // Check if permission already granted
        const hasPermission = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
        );
        
        console.log('🎤 Current permission status:', hasPermission);
        
        if (hasPermission) {
          console.log('✅ Microphone permission already granted');
          return true;
        }
        
        // Request permission
        console.log('🎤 Requesting microphone permission...');
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Quyền sử dụng Microphone',
            message: 'Ứng dụng cần quyền sử dụng microphone để thực hiện cuộc gọi',
            buttonPositive: 'Cho phép',
            buttonNegative: 'Từ chối',
          }
        );
        
        console.log('🎤 Permission result:', granted);
        
        if (granted === PermissionsAndroid.RESULTS.GRANTED) {
          console.log('✅ Microphone permission granted');
          return true;
        } else if (granted === PermissionsAndroid.RESULTS.DENIED) {
          console.error('❌ Microphone permission denied');
          return false;
        } else if (granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
          console.error('❌ Microphone permission denied permanently');
          console.error('📱 User needs to enable in Settings');
          return false;
        } else {
          console.error('❌ Unknown permission result:', granted);
          return false;
        }
      } catch (err) {
        console.error('❌ Error requesting permission:', err);
        return false;
      }
    }
    // iOS tự động xin quyền khi gọi getUserMedia
    return true;
  }

  /**
   * GỌI ĐIỆN (THÊM MỚI - Theo Angular spec)
   */
  async makeCall(toNumber: string): Promise<void> {
    try {
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📞 MAKECALL STARTED');
      console.log('📞 To Number:', toNumber);
      console.log('📞 WebSocket ReadyState:', this.ws?.readyState);
      console.log('📞 Config:', this.config ? 'YES' : 'NO');
      
      if (!this.config) {
        throw new Error('No configuration');
      }
      
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        throw new Error('WebSocket not connected');
      }

      console.log('✅ Checks passed');

      // Lưu lại số gọi để dùng khi phải gửi lại INVITE với Proxy-Authorization (407)
      this.lastDialedNumber = toNumber;
      this.inviteProxyAuthTried = false;
      this.lastInviteNonce = '';
      this.resetInviteDialog();

      // Reset 200 OK flag for new call
      this.answered200OK = false;

      // Step 0: Request microphone permission
      const hasPermission = await this.requestMicrophonePermission();
      if (!hasPermission) {
        throw new Error('Microphone permission denied');
      }

      // Step 1: Create RTCPeerConnection (theo Angular spec)
      console.log('🎤 Step 1: Creating RTCPeerConnection...');
      const defaultStun = ['stun:stun.l.google.com:19302'];
      const iceServers = (this.config.stunServers || defaultStun).map(url => ({ urls: url }));
      this.pc = new RTCPeerConnection({
        iceServers,
        rtcpMuxPolicy: 'require',
      });
      console.log('✅ RTCPeerConnection created');

      // 🔎 DEBUG: ICE / connection state (rất quan trọng cho audio)
      this.pc.oniceconnectionstatechange = () => {
        console.log('🧊 ICE connection state:', this.pc?.iceConnectionState);
      };
      this.pc.onconnectionstatechange = () => {
        console.log('🔗 PeerConnection state:', this.pc?.connectionState);
      };

      // Setup ontrack listener để debug đường audio remote
      this.pc.ontrack = (event) => {
        try {
          console.log('🎧 ontrack event fired!');
          console.log('🎧 Track kind:', event.track.kind);
          console.log('🎧 Streams count:', event.streams.length);

          if (event.streams && event.streams[0]) {
            const remoteStream = event.streams[0];
            const audioTracks = remoteStream.getAudioTracks
              ? remoteStream.getAudioTracks()
              : [];
            console.log('🎧 Remote stream received!');
            console.log('🎧 Remote audio tracks count:', audioTracks.length);
            if (audioTracks[0]) {
              console.log('🎧 Remote audio track enabled:', audioTracks[0].enabled);
            }
          }
        } catch (e) {
          console.log('⚠️ Error in ontrack debug:', e);
        }
      };

      // Step 2: Get user media
      console.log('🎤 Step 2: Getting user media...');
      this.localStream = await mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      console.log('✅ Got local stream with', this.localStream.getTracks().length, 'tracks');
      const audioTracks = this.localStream.getAudioTracks();
      console.log('🎤 Local audio tracks count:', audioTracks.length);
      if (audioTracks[0]) {
        console.log('🎤 Local audio track enabled:', audioTracks[0].enabled);
        console.log('🎤 Local audio track muted flag:', (audioTracks[0] as any).muted);
      }

      // Step 3: Add tracks
      console.log('🎤 Step 3: Adding tracks...');
      this.localStream.getTracks().forEach(track => {
        console.log('  → Adding track:', track.kind);
        this.pc?.addTrack(track, this.localStream!);
      });
      console.log('✅ Tracks added');

      // Step 4: Create offer (theo Angular spec)
      console.log('🎤 Step 4: Creating offer...');
      const offer = await this.pc.createOffer({
        offerToReceiveAudio: 1, // Theo Angular spec
        offerToReceiveVideo: 0,
      });
      console.log('✅ Offer created');
      console.log('📋 SDP type:', offer.type);
      console.log('📋 SDP length:', offer.sdp?.length || 0);
      console.log('📋 SDP FULL:');
      console.log(offer.sdp || '[NULL]');

      if (!offer.sdp) {
        throw new Error('Failed to generate SDP - offer.sdp is null');
      }

      // Step 5: Set local description
      console.log('🎤 Step 5: Setting local description...');
      await this.pc.setLocalDescription(offer);
      console.log('✅ Local description set');

      // Step 5.5: ĐỢI ICE GATHERING HOÀN TẤT! (QUAN TRỌNG!)
      console.log('🧊 Step 5.5: Waiting for ICE gathering...');
      console.log('🧊 Current ICE gathering state:', this.pc.iceGatheringState);
      
      await new Promise<void>((resolve) => {
        if (this.pc!.iceGatheringState === 'complete') {
          console.log('✅ ICE gathering already complete!');
          resolve();
          return;
        }

        let candidateCount = 0;
        
        // Listen for ICE candidates
        this.pc!.onicecandidate = (event) => {
          if (event.candidate) {
            candidateCount++;
            console.log(`🧊 ICE candidate #${candidateCount}:`, event.candidate.candidate.substring(0, 50));
          } else {
            console.log('✅ ICE gathering complete! Total candidates:', candidateCount);
            resolve();
          }
        };

        // Timeout sau 5s (backup)
        setTimeout(() => {
          console.log('⏰ ICE gathering timeout after 5s, proceeding anyway...');
          resolve();
        }, 5000);
      });

      // Lấy SDP đầy đủ SAU KHI ICE gathering xong!
      const finalOffer = this.pc.localDescription;
      if (!finalOffer || !finalOffer.sdp) {
        throw new Error('No local description after ICE gathering');
      }
      
      console.log('📋 FINAL SDP (after ICE gathering):');
      console.log('📋 SDP length:', finalOffer.sdp.length);
      console.log('📋 SDP preview (first 800 chars):');
      console.log(finalOffer.sdp.substring(0, 800));
      console.log('📋 SDP preview (last 400 chars):');
      console.log(finalOffer.sdp.substring(Math.max(0, finalOffer.sdp.length - 400)));

      // Step 6: Generate SIP IDs
      this.callId = this.generateCallId();
      this.branch = this.generateBranch();
      this.tag = this.generateTag();
      console.log('✅ SIP IDs generated');

      // Step 7: Build INVITE (format giống JsSIP/Angular)
      // Dùng nguyên giá trị serverIp (có thể là domain hoặc domain:port)
      const fromUri = `sip:${this.config.extension}@${this.getSipHost()}`;
      const toUri = `sip:${toNumber}@${this.getSipHost()}`;
      const fakeDomain = `${this.generateTag()}.invalid`;

      const inviteDomain = this.getSipHost();
      const toSipUri = `sip:${toNumber}@${inviteDomain}`;
      const fromSipUri = `sip:${this.config.extension}@${inviteDomain}`;

      const invite = [
        `INVITE ${toSipUri} SIP/2.0`,
        `Via: SIP/2.0/${this.config.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${this.branch}`,
        `Max-Forwards: 69`,
        `To: <${toSipUri}>`,
        `From: <${fromSipUri}>;tag=${this.tag}`,
        `Call-ID: ${this.callId}`,
        `CSeq: 1 INVITE`,
        `Contact: <sip:${this.config.extension}@${fakeDomain};transport=ws>`,
        `Allow: INVITE,ACK,CANCEL,BYE,UPDATE,MESSAGE,OPTIONS,REFER,INFO,NOTIFY`,
        `Supported: path,gruu,outbound`,
        `User-Agent: t3-mobile-app-rn/1.0.0`,
        `Content-Type: application/sdp`,
        `Content-Length: ${finalOffer.sdp?.length || 0}`,
        '',
        finalOffer.sdp || '',
      ].join('\r\n');

      console.log('📤 Step 6: Sending INVITE...');
      console.log('📤 INVITE (first 500 chars):');
      console.log(invite.substring(0, 500));
      
      this.ws.send(invite);
      console.log('✅ INVITE sent via WebSocket!');

      // Step 7: Update state
      this.notifyCallStateChange('calling', {
        remoteNumber: toNumber,
        direction: 'outgoing',
      });
      
      console.log('🎉 MAKECALL COMPLETED SUCCESSFULLY!');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    } catch (error: any) {
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.error('❌ ERROR IN MAKECALL!');
      console.error('❌ Error:', error);
      console.error('❌ Message:', error?.message);
      console.error('❌ Stack:', error?.stack);
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      throw upgradeWebRtcDebugError(error);
    }
  }

  async answerCall(): Promise<void> {
    console.log('📞 answerCall - TODO: implement');
  }

  async endCall(callId?: string): Promise<void> {
    try {
      console.log('📴 Ending call');

      const canSendBye =
        this.ws &&
        this.ws.readyState === WebSocket.OPEN &&
        this.config &&
        this.callId &&
        this.remoteContactUri &&
        this.remoteToHeader;

      if (canSendBye) {
        const byeCSeq = this.lastInviteCSeq + 1;
        const lines: string[] = [
          `BYE ${this.remoteContactUri} SIP/2.0`,
          `Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${this.generateTag()}.invalid;branch=${this.generateBranch()}`,
        ];
        for (const rr of [...this.recordRoutes].reverse()) {
          lines.push(`Route: ${rr}`);
        }
        lines.push(
          `Max-Forwards: 69`,
          `From: <sip:${this.config.extension}@${this.getSipHost()}>;tag=${this.tag}`,
          `To: ${this.remoteToHeader}`,
          `Call-ID: ${this.callId}`,
          `CSeq: ${byeCSeq} BYE`,
          `Content-Length: 0`,
          '',
          '',
        );
        const bye = lines.join('\r\n');
        this.ws.send(bye);
        console.log('📤 BYE sent', {byeCSeq, requestUri: this.remoteContactUri});
      } else if (this.callId && !this.remoteContactUri) {
        console.log(
          '📴 Chưa có 200 OK (không có dialog) — không gửi BYE, chỉ cleanup',
        );
      }

      this.cleanup();
      this.notifyCallStateChange('ended');
    } catch (error) {
      console.error('Error ending call:', error);
      this.cleanup();
      this.notifyCallStateChange('ended');
    }
  }

  private cleanup() {
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.callId = '';
    this.currentCallInfo = null;
    this.answered200OK = false; // Reset flag
    this.resetInviteDialog();
  }

  async stop(): Promise<void> {
    this.cleanup();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * Xử lý 407 Proxy Authentication Required cho INVITE
   * - Parse Proxy-Authenticate
   * - Tính Digest với username/password
   * - Gửi lại INVITE kèm Proxy-Authorization
   */
  private handle407ProxyAuth(message: string) {
    try {
      if (!this.config || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        console.error('❌ 407 but WebSocket or config is not ready');
        return;
      }

      if (!this.lastDialedNumber) {
        console.error('❌ 407 received but lastDialedNumber is null');
        return;
      }

      const lines = message.split('\r\n');
      const proxyAuthLine = lines.find(l => l.toLowerCase().startsWith('proxy-authenticate:'));
      if (!proxyAuthLine) {
        console.error('❌ No Proxy-Authenticate header in 407');
        return;
      }

      // Parse To tag từ 407 response (cần cho ACK)
      const toHeaderMatch = message.match(/To:\s*<([^>]+)>;tag=([^\s\r\n]+)/i);
      const toTagFrom407 = toHeaderMatch ? toHeaderMatch[2] : '';
      const inviteDomain = this.getSipHost();
      const toUriFrom407 = toHeaderMatch ? toHeaderMatch[1] : `sip:${this.lastDialedNumber}@${inviteDomain}`;

      const realmMatch = proxyAuthLine.match(/realm="([^"]+)"/i);
      const nonceMatch = proxyAuthLine.match(/nonce="([^"]+)"/i);
      const qopMatch = proxyAuthLine.match(/qop="([^"]+)"/i);

      const realm = realmMatch ? realmMatch[1] : this.getSipHost();

      const nonce = nonceMatch ? nonceMatch[1] : '';
      const qop = qopMatch ? qopMatch[1] : 'auth';

      // ✅ FIX: Phân biệt retry hợp lệ (nonce mới) với loop (nonce cũ lặp lại)
      if (this.inviteProxyAuthTried && nonce === this.lastInviteNonce) {
        console.error('❌ 407 already handled with this nonce, skipping to avoid loop');
        return;
      }
      this.inviteProxyAuthTried = true;
      this.lastInviteNonce = nonce;

      if (!nonce) {
        console.error('❌ No nonce in Proxy-Authenticate');
        return;
      }

      // ✅ CRITICAL FIX: Gửi ACK cho 407 TRƯỚC khi gửi INVITE mới
      // Theo RFC 3261, client PHẢI gửi ACK cho bất kỳ final response nào (4xx/5xx/6xx)
      console.log('📤 Sending ACK for 407 response...');
      const fromUri = `sip:${this.config.extension}@${inviteDomain}`;
      const ack407 = [
        `ACK ${toUriFrom407} SIP/2.0`,
        `Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${this.generateTag()}.invalid;branch=${this.branch}`,
        `Max-Forwards: 69`,
        `To: <${toUriFrom407}>;tag=${toTagFrom407}`,
        `From: <${fromUri}>;tag=${this.tag}`,
        `Call-ID: ${this.callId}`,
        `CSeq: 1 ACK`, // CSeq của INVITE lần 1
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');
      
      console.log('📤 ACK for 407 (first 300 chars):');
      console.log(ack407.substring(0, 300));
      this.ws.send(ack407);
      console.log('✅ ACK for 407 sent!');

      const username = this.config.extension;
      const password = this.config.password;
      const method = 'INVITE';
      
      // 🔍 DEBUG: Log credentials để kiểm tra
      console.log('🔐 DEBUG Proxy-Auth Credentials:');
      console.log('🔐 Username:', username);
      console.log('🔐 Password:', password);
      console.log('🔐 Realm:', realm);
      console.log('🔐 Nonce:', nonce);
      
      // ✅ FIX: uri trong Digest PHẢI khớp với Request-URI của INVITE
      // Request-URI (sau fix): INVITE sip:1006@172.16.91.100
      // → uri trong Digest: sip:1006@172.16.91.100
      const toUri = `sip:${this.lastDialedNumber}@${inviteDomain}`;
      const digestUri = toUri; // ✅ uri trong Digest = Request-URI
      
      const nc = '00000001';
      const cnonce = this.generateTag();

      // Tính HA1, HA2, response theo RFC 2617
      const ha1 = this.md5(`${username}:${realm}:${password}`);
      const ha2 = this.md5(`${method}:${digestUri}`);
      const response = this.md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);
      
      // 🔍 DEBUG: Log hash values
      console.log('🔐 HA1 (MD5 username:realm:password):', ha1);
      console.log('🔐 HA2 (MD5 method:uri):', ha2);
      console.log('🔐 Response (MD5 HA1:nonce:nc:cnonce:qop:HA2):', response);
      console.log('🔐 URI used in Digest (MUST match Request-URI):', digestUri);

      // ✅ FIX: Tạo branch MỚI cho INVITE lần 2 (tránh retransmission)
      const newBranch = this.generateBranch();
      const fakeDomain = `${this.generateTag()}.invalid`;

      // ✅ FIX: Đảm bảo cnonce được gửi đầy đủ trong header
      // ✅ FIX: Theo packet MicroSIP thành công - KHÔNG có dấu ngoặc kép cho algorithm và qop
      const proxyAuthorization =
        `Proxy-Authorization: Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${digestUri}", ` +
        `response="${response}", algorithm=MD5, cnonce="${cnonce}", qop=${qop}, nc=${nc}`;
      
      // 🔍 DEBUG: Log full header để xác nhận
      console.log('🔐 Full Proxy-Authorization header:');
      console.log(proxyAuthorization);

      const invite = [
        `INVITE ${toUri} SIP/2.0`,
        `Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${newBranch}`,
        `Max-Forwards: 69`,
        `To: <${toUri}>`,
        `From: <${fromUri}>;tag=${this.tag}`,
        `Call-ID: ${this.callId}`,
        `CSeq: 2 INVITE`,
        `Contact: <sip:${this.config!.extension}@${fakeDomain};transport=ws>`,
        proxyAuthorization,
        `Allow: INVITE,ACK,CANCEL,BYE,UPDATE,MESSAGE,OPTIONS,REFER,INFO,NOTIFY`,
        `Supported: path,gruu,outbound`,
        `User-Agent: t3-mobile-app-rn/1.0.0`,
        `Content-Type: application/sdp`,
        `Content-Length: ${this.pc?.localDescription?.sdp?.length || 0}`,
        '',
        this.pc?.localDescription?.sdp || '',
      ].join('\r\n');

      console.log('📤 Resending INVITE with Proxy-Authorization (first 500 chars):');
      console.log(invite.substring(0, 500));

      // ✅ Đảm bảo ACK được xử lý trước khi gửi INVITE mới
      // WebSocket gửi tuần tự, nhưng thêm delay nhỏ để chắc chắn
      setTimeout(() => {
        this.ws?.send(invite);
        console.log('✅ INVITE with Proxy-Authorization sent (after ACK)');
      }, 50);

      // Không đổi state, vẫn đang trong trạng thái calling
    } catch (error) {
      console.error('❌ Error handling 407 Proxy Authentication:', error);
    }
  }

  /**
   * Xử lý 401 Unauthorized cho INVITE (Asterisk PJSIP dùng 401 thay vì 407)
   */
  private handle401InviteAuth(message: string) {
    try {
      if (!this.config || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        console.error('❌ 401 INVITE but WebSocket or config is not ready');
        return;
      }

      if (!this.lastDialedNumber) {
        console.error('❌ 401 INVITE received but lastDialedNumber is null');
        return;
      }

      const lines = message.split('\r\n');
      const wwwAuthLine = lines.find(l => l.toLowerCase().startsWith('www-authenticate:'));
      if (!wwwAuthLine) {
        console.error('❌ No WWW-Authenticate header in 401 INVITE');
        return;
      }

      const toHeaderMatch = message.match(/To:\s*<([^>]+)>;tag=([^\s\r\n]+)/i);
      const toTagFrom401 = toHeaderMatch ? toHeaderMatch[2] : '';
      const inviteDomain = this.getSipHost();
      const toUriFrom401 = toHeaderMatch ? toHeaderMatch[1] : `sip:${this.lastDialedNumber}@${inviteDomain}`;

      const realmMatch = wwwAuthLine.match(/realm="([^"]+)"/i);
      const nonceMatch = wwwAuthLine.match(/nonce="([^"]+)"/i);
      const qopMatch = wwwAuthLine.match(/qop="([^"]+)"/i);

      const realm = realmMatch ? realmMatch[1] : this.getSipHost();
      const nonce = nonceMatch ? nonceMatch[1] : '';
      const qop = qopMatch ? qopMatch[1] : 'auth';

      if (this.inviteProxyAuthTried && nonce === this.lastInviteNonce) {
        console.error('❌ 401 INVITE already handled with this nonce, skipping to avoid loop');
        return;
      }
      this.inviteProxyAuthTried = true;
      this.lastInviteNonce = nonce;

      if (!nonce) {
        console.error('❌ No nonce in WWW-Authenticate for INVITE');
        return;
      }

      const fromUri = `sip:${this.config.extension}@${inviteDomain}`;
      const fakeDomain = `${this.generateTag()}.invalid`;
      const wsTransport = this.config.useTls !== false ? 'WSS' : 'WS';

      const ack401 = [
        `ACK ${toUriFrom401} SIP/2.0`,
        `Via: SIP/2.0/${wsTransport} ${fakeDomain};branch=${this.branch}`,
        `Max-Forwards: 69`,
        `To: <${toUriFrom401}>;tag=${toTagFrom401}`,
        `From: <${fromUri}>;tag=${this.tag}`,
        `Call-ID: ${this.callId}`,
        `CSeq: 1 ACK`,
        `Content-Length: 0`,
        '',
        ''
      ].join('\r\n');

      console.log('📤 Sending ACK for 401 INVITE...');
      this.ws.send(ack401);

      const username = this.config.extension;
      const password = this.config.password;
      const method = 'INVITE';
      const toUri = `sip:${this.lastDialedNumber}@${inviteDomain}`;
      const digestUri = toUri;

      const nc = '00000001';
      const cnonce = this.generateTag();

      const ha1 = this.md5(`${username}:${realm}:${password}`);
      const ha2 = this.md5(`${method}:${digestUri}`);
      const response = this.md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);

      const newBranch = this.generateBranch();
      const newFakeDomain = `${this.generateTag()}.invalid`;

      const authorization =
        `Authorization: Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${digestUri}", ` +
        `response="${response}", algorithm=MD5, cnonce="${cnonce}", qop=${qop}, nc=${nc}`;

      const invite = [
        `INVITE ${toUri} SIP/2.0`,
        `Via: SIP/2.0/${wsTransport} ${newFakeDomain};branch=${newBranch}`,
        `Max-Forwards: 69`,
        `To: <${toUri}>`,
        `From: <${fromUri}>;tag=${this.tag}`,
        `Call-ID: ${this.callId}`,
        `CSeq: 2 INVITE`,
        `Contact: <sip:${this.config.extension}@${newFakeDomain};transport=ws>`,
        authorization,
        `Allow: INVITE,ACK,CANCEL,BYE,UPDATE,MESSAGE,OPTIONS,REFER,INFO,NOTIFY`,
        `Supported: path,gruu,outbound`,
        `User-Agent: t3-mobile-app-rn/1.0.0`,
        `Content-Type: application/sdp`,
        `Content-Length: ${this.pc?.localDescription?.sdp?.length || 0}`,
        '',
        this.pc?.localDescription?.sdp || '',
      ].join('\r\n');

      setTimeout(() => {
        this.ws?.send(invite);
        console.log('✅ INVITE with Authorization sent (after ACK for 401)');
      }, 50);

    } catch (error) {
      console.error('❌ Error handling 401 INVITE Authentication:', error);
    }
  }

  /**
   * MD5 implementation (pure JS) dùng cho Digest authentication
   * Nguồn: public-domain implementation, rút gọn cho chuỗi UTF-8 đơn giản.
   */
  private md5(str: string): string {
    function cmn(q: number, a: number, b: number, x: number, s: number, t: number) {
      a = (((a + q) | 0) + ((x + t) | 0)) | 0;
      return (((a << s) | (a >>> (32 - s))) + b) | 0;
    }
    function ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
      return cmn((b & c) | (~b & d), a, b, x, s, t);
    }
    function gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
      return cmn((b & d) | (c & ~d), a, b, x, s, t);
    }
    function hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
      return cmn(b ^ c ^ d, a, b, x, s, t);
    }
    function ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
      return cmn(c ^ (b | ~d), a, b, x, s, t);
    }
    function md5cycle(x: number[], k: number[]) {
      let [a, b, c, d] = x;

      a = ff(a, b, c, d, k[0], 7, -680876936);
      d = ff(d, a, b, c, k[1], 12, -389564586);
      c = ff(c, d, a, b, k[2], 17, 606105819);
      b = ff(b, c, d, a, k[3], 22, -1044525330);
      a = ff(a, b, c, d, k[4], 7, -176418897);
      d = ff(d, a, b, c, k[5], 12, 1200080426);
      c = ff(c, d, a, b, k[6], 17, -1473231341);
      b = ff(b, c, d, a, k[7], 22, -45705983);
      a = ff(a, b, c, d, k[8], 7, 1770035416);
      d = ff(d, a, b, c, k[9], 12, -1958414417);
      c = ff(c, d, a, b, k[10], 17, -42063);
      b = ff(b, c, d, a, k[11], 22, -1990404162);
      a = ff(a, b, c, d, k[12], 7, 1804603682);
      d = ff(d, a, b, c, k[13], 12, -40341101);
      c = ff(c, d, a, b, k[14], 17, -1502002290);
      b = ff(b, c, d, a, k[15], 22, 1236535329);

      a = gg(a, b, c, d, k[1], 5, -165796510);
      d = gg(d, a, b, c, k[6], 9, -1069501632);
      c = gg(c, d, a, b, k[11], 14, 643717713);
      b = gg(b, c, d, a, k[0], 20, -373897302);
      a = gg(a, b, c, d, k[5], 5, -701558691);
      d = gg(d, a, b, c, k[10], 9, 38016083);
      c = gg(c, d, a, b, k[15], 14, -660478335);
      b = gg(b, c, d, a, k[4], 20, -405537848);
      a = gg(a, b, c, d, k[9], 5, 568446438);
      d = gg(d, a, b, c, k[14], 9, -1019803690);
      c = gg(c, d, a, b, k[3], 14, -187363961);
      b = gg(b, c, d, a, k[8], 20, 1163531501);
      a = gg(a, b, c, d, k[13], 5, -1444681467);
      d = gg(d, a, b, c, k[2], 9, -51403784);
      c = gg(c, d, a, b, k[7], 14, 1735328473);
      b = gg(b, c, d, a, k[12], 20, -1926607734);

      a = hh(a, b, c, d, k[5], 4, -378558);
      d = hh(d, a, b, c, k[8], 11, -2022574463);
      c = hh(c, d, a, b, k[11], 16, 1839030562);
      b = hh(b, c, d, a, k[14], 23, -35309556);
      a = hh(a, b, c, d, k[1], 4, -1530992060);
      d = hh(d, a, b, c, k[4], 11, 1272893353);
      c = hh(c, d, a, b, k[7], 16, -155497632);
      b = hh(b, c, d, a, k[10], 23, -1094730640);
      a = hh(a, b, c, d, k[13], 4, 681279174);
      d = hh(d, a, b, c, k[0], 11, -358537222);
      c = hh(c, d, a, b, k[3], 16, -722521979);
      b = hh(b, c, d, a, k[6], 23, 76029189);
      a = hh(a, b, c, d, k[9], 4, -640364487);
      d = hh(d, a, b, c, k[12], 11, -421815835);
      c = hh(c, d, a, b, k[15], 16, 530742520);
      b = hh(b, c, d, a, k[2], 23, -995338651);

      a = ii(a, b, c, d, k[0], 6, -198630844);
      d = ii(d, a, b, c, k[7], 10, 1126891415);
      c = ii(c, d, a, b, k[14], 15, -1416354905);
      b = ii(b, c, d, a, k[5], 21, -57434055);
      a = ii(a, b, c, d, k[12], 6, 1700485571);
      d = ii(d, a, b, c, k[3], 10, -1894986606);
      c = ii(c, d, a, b, k[10], 15, -1051523);
      b = ii(b, c, d, a, k[1], 21, -2054922799);
      a = ii(a, b, c, d, k[8], 6, 1873313359);
      d = ii(d, a, b, c, k[15], 10, -30611744);
      c = ii(c, d, a, b, k[6], 15, -1560198380);
      b = ii(b, c, d, a, k[13], 21, 1309151649);
      a = ii(a, b, c, d, k[4], 6, -145523070);
      d = ii(d, a, b, c, k[11], 10, -1120210379);
      c = ii(c, d, a, b, k[2], 15, 718787259);
      b = ii(b, c, d, a, k[9], 21, -343485551);

      x[0] = (x[0] + a) | 0;
      x[1] = (x[1] + b) | 0;
      x[2] = (x[2] + c) | 0;
      x[3] = (x[3] + d) | 0;
    }

    function md51(s: string) {
      const n = s.length;
      const state = [1732584193, -271733879, -1732584194, 271733878];
      let i: number;

      for (i = 64; i <= n; i += 64) {
        md5cycle(
          state,
          md5blk(s.substring(i - 64, i)),
        );
      }
      s = s.substring(i - 64);
      const tail = new Array(16).fill(0);
      for (i = 0; i < s.length; i++) {
        tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3);
      }
      tail[i >> 2] |= 0x80 << ((i % 4) << 3);
      if (i > 55) {
        md5cycle(state, tail);
        for (i = 0; i < 16; i++) tail[i] = 0;
      }
      tail[14] = n * 8;
      md5cycle(state, tail);
      return state;
    }

    function md5blk(s: string) {
      const md5blks = [];
      for (let i = 0; i < 64; i += 4) {
        md5blks[i >> 2] =
          s.charCodeAt(i) +
          (s.charCodeAt(i + 1) << 8) +
          (s.charCodeAt(i + 2) << 16) +
          (s.charCodeAt(i + 3) << 24);
      }
      return md5blks;
    }

    function rhex(n: number) {
      const hex_chr = '0123456789abcdef';
      let s = '';
      for (let j = 0; j < 4; j++) {
        s +=
          hex_chr.charAt((n >> (j * 8 + 4)) & 0x0f) +
          hex_chr.charAt((n >> (j * 8)) & 0x0f);
      }
      return s;
    }

    function hex(x: number[]) {
      for (let i = 0; i < x.length; i++) {
        x[i] = rhex(x[i]);
      }
      return x.join('');
    }

    return hex(md51(str));
  }

  // Helper functions
  private generateBranch(): string {
    return 'z9hG4bK' + Math.random().toString(36).substr(2, 9);
  }

  private generateTag(): string {
    return Math.random().toString(36).substr(2, 10);
  }

  private generateCallId(): string {
    return Math.random().toString(36).substr(2, 15);
  }
}

