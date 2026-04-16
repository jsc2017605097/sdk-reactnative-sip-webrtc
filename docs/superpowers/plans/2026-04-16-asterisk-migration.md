# Asterisk PJSIP Migration - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển SDK react-native-sip-webrtc từ Kamailio/Telehub sang Asterisk 20 PJSIP, đồng thời di chuyển SDK ra khỏi node_modules vào thư mục local có thể commit.

**Architecture:** Copy SDK vào `libs/react-native-sip-webrtc/`, sửa dependency sang `file:./libs/...`. Sửa `WebSocketSipService.ts` để bỏ hardcode Kamailio, dùng realm từ server response, hỗ trợ WS/WSS, STUN linh hoạt. Mở rộng `PBXConfig` với fields tùy chọn mới.

**Tech Stack:** React Native 0.70.0, TypeScript, raw SIP over WebSocket, WebRTC

---

### Task 1: Copy SDK ra thư mục local

**Files:**
- Create: `libs/react-native-sip-webrtc/` (copy từ `node_modules/react-native-sip-webrtc/`)
- Modify: `package.json` (root)

- [ ] **Step 1: Tạo thư mục libs và copy source files**

```powershell
mkdir libs\react-native-sip-webrtc
xcopy /E /I node_modules\react-native-sip-webrtc\src libs\react-native-sip-webrtc\src
xcopy /E /I node_modules\react-native-sip-webrtc\services libs\react-native-sip-webrtc\services
xcopy /E /I node_modules\react-native-sip-webrtc\screens libs\react-native-sip-webrtc\screens
xcopy /E /I node_modules\react-native-sip-webrtc\navigation libs\react-native-sip-webrtc\navigation
xcopy /E /I node_modules\react-native-sip-webrtc\types libs\react-native-sip-webrtc\types
copy node_modules\react-native-sip-webrtc\package.json libs\react-native-sip-webrtc\package.json
copy node_modules\react-native-sip-webrtc\README.md libs\react-native-sip-webrtc\README.md
```

- [ ] **Step 2: Sửa SDK package.json — bỏ dependencies đã là peerDependencies**

Sửa `libs/react-native-sip-webrtc/package.json`:
- Xóa phần `"dependencies"` (tất cả đều đã là peerDependencies hoặc do app chính cung cấp)
- Xóa phần `"devDependencies"` (không cần khi dùng local)
- Giữ `"peerDependencies"` nguyên
- Đổi version thành `"0.1.0-asterisk"`

```json
{
  "name": "react-native-sip-webrtc",
  "version": "0.1.0-asterisk",
  "private": true,
  "description": "React Native VoIP/SIP SDK with WebRTC - Asterisk PJSIP",
  "main": "src/index.ts",
  "types": "src/index.ts",
  "files": [
    "src",
    "navigation",
    "screens",
    "services",
    "types",
    "README.md"
  ],
  "peerDependencies": {
    "react": ">=18.0.0",
    "react-native": ">=0.70.0",
    "@react-native-async-storage/async-storage": "^1.21.0",
    "@react-navigation/bottom-tabs": "^6.5.0",
    "@react-navigation/native": "^6.1.0",
    "@react-navigation/native-stack": "^6.9.0",
    "react-native-callkeep": "^4.3.0",
    "react-native-incall-manager": "^4.2.0",
    "react-native-safe-area-context": "^4.8.0",
    "react-native-screens": "^3.31.0",
    "react-native-webrtc": "^118.0.0"
  }
}
```

- [ ] **Step 3: Sửa root package.json — đổi dependency sang local path**

Trong `package.json` gốc, sửa:

```json
"react-native-sip-webrtc": "file:./libs/react-native-sip-webrtc"
```

- [ ] **Step 4: Xóa node_modules cũ và cài lại**

```powershell
rmdir /s /q node_modules\react-native-sip-webrtc
npm install
```

- [ ] **Step 5: Verify import hoạt động**

```powershell
npx react-native start --reset-cache
```

Expected: Metro khởi động không lỗi, `App.js` import `AppNavigator` thành công.

- [ ] **Step 6: Commit**

```powershell
git add libs/ package.json package-lock.json
git commit -m "chore: move SDK to libs/ for local development"
```

---

### Task 2: Mở rộng PBXConfig types

**Files:**
- Modify: `libs/react-native-sip-webrtc/types/index.ts`

- [ ] **Step 1: Thêm fields mới vào PBXConfig**

Sửa `libs/react-native-sip-webrtc/types/index.ts`:

```typescript
export interface PBXConfig {
  serverIp: string;
  extension: string;
  password: string;
  useTls?: boolean;        // default true; false → ws:// cho dev
  stunServers?: string[];  // default ['stun:stun.l.google.com:19302']
  sipDomain?: string;      // domain cho SIP URI, default = serverIp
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
```

- [ ] **Step 2: Commit**

```powershell
git add libs/react-native-sip-webrtc/types/index.ts
git commit -m "feat: extend PBXConfig with useTls, stunServers, sipDomain"
```

---

### Task 3: Sửa WebSocketSipService — WebSocket URL và bỏ hardcode Kamailio

**Files:**
- Modify: `libs/react-native-sip-webrtc/services/WebSocketSipService.ts`

- [ ] **Step 1: Sửa method `start()` — hỗ trợ WS/WSS**

Thay dòng:
```typescript
const wsUrl = `wss://${config.serverIp}`;
```
Thành:
```typescript
const wsProtocol = config.useTls !== false ? 'wss' : 'ws';
const wsUrl = `${wsProtocol}://${config.serverIp}`;
```

Và thay comment subprotocol:
```typescript
this.ws = new WebSocket(wsUrl, 'sip');
```
Giữ nguyên dòng này (Asterisk PJSIP cũng dùng subprotocol `sip`).

- [ ] **Step 2: Xóa biến `authDomain` và logic override realm Kamailio**

Xóa property class:
```typescript
private authDomain: string | null = null;
```

Thay thế bằng: dùng `config.sipDomain` nếu có, hoặc lấy realm trực tiếp từ server response.

- [ ] **Step 3: Sửa method `register()` — bỏ hardcode Kamailio domain**

Trong method `register()`, thay:
```typescript
const domainForFromTo = this.authDomain || this.config.serverIp;
```
Thành:
```typescript
const domainForFromTo = this.config.sipDomain || this.config.serverIp;
```

Và thay Via header để hỗ trợ WS/WSS:
```typescript
`Via: SIP/2.0/WSS ${fakeDomain};branch=${branch}`,
```
Thành:
```typescript
`Via: SIP/2.0/${this.config.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${branch}`,
```

- [ ] **Step 4: Sửa method `handle401RegisterAuth()` — bỏ realm override**

Xóa block:
```typescript
const originalRealm = realmMatch ? realmMatch[1] : this.config.serverIp;
let realm = originalRealm;
if (originalRealm === 'vts.telehub.vn') {
  realm = '172.16.91.100';
  console.log('🔁 OVERRIDE REALM for REGISTER Digest:', {
    originalRealm,
    usedRealm: realm,
  });
}
this.authDomain = realm;
```

Thay bằng:
```typescript
const realm = realmMatch ? realmMatch[1] : (this.config.sipDomain || this.config.serverIp);
```

Đồng thời thay tất cả `this.authDomain` trong method này thành `this.config.sipDomain || this.config.serverIp`.

- [ ] **Step 5: Sửa Via headers trong `handle401RegisterAuth()` cho WS/WSS**

Thay tất cả `SIP/2.0/WSS` trong method này thành:
```typescript
`SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'}`
```

- [ ] **Step 6: Fix bug — set `isSipRegistered = true` khi nhận 200 OK REGISTER**

Trong method `handleSipMessage()`, thêm xử lý 200 OK cho REGISTER. Tìm block `if (statusLine.includes('200 OK'))` (block đầu tiên, khoảng dòng 661), thêm case REGISTER:

```typescript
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
    // ... existing code ...
  }
}
```

- [ ] **Step 7: Commit**

```powershell
git add libs/react-native-sip-webrtc/services/WebSocketSipService.ts
git commit -m "feat: remove Kamailio hardcodes, support WS/WSS, fix REGISTER 200 OK"
```

---

### Task 4: Sửa WebSocketSipService — INVITE flow cho Asterisk

**Files:**
- Modify: `libs/react-native-sip-webrtc/services/WebSocketSipService.ts`

- [ ] **Step 1: Sửa method `makeCall()` — STUN linh hoạt**

Thay:
```typescript
this.pc = new RTCPeerConnection({
  iceServers: [{urls: 'stun:ice.telehub.vn:3478'}],
  rtcpMuxPolicy: 'require',
});
```
Thành:
```typescript
const defaultStun = ['stun:stun.l.google.com:19302'];
const iceServers = (this.config.stunServers || defaultStun).map(url => ({ urls: url }));
this.pc = new RTCPeerConnection({
  iceServers,
  rtcpMuxPolicy: 'require',
});
```

- [ ] **Step 2: Sửa method `makeCall()` — SIP URI dùng config**

Thay:
```typescript
const inviteDomain = this.authDomain || this.config.serverIp;
```
Thành:
```typescript
const inviteDomain = this.config.sipDomain || this.config.serverIp;
```

Và thay Via header:
```typescript
`Via: SIP/2.0/WSS ${fakeDomain};branch=${this.branch}`,
```
Thành:
```typescript
`Via: SIP/2.0/${this.config.useTls !== false ? 'WSS' : 'WS'} ${fakeDomain};branch=${this.branch}`,
```

- [ ] **Step 3: Sửa method `handle407ProxyAuth()` — bỏ realm override**

Thay:
```typescript
const inviteDomain = this.authDomain || this.config.serverIp;
```
Thành:
```typescript
const inviteDomain = this.config.sipDomain || this.config.serverIp;
```

Xóa block realm override Kamailio:
```typescript
if (this.authDomain && originalRealmForInvite === 'vts.telehub.vn') {
  realm = this.authDomain;
  ...
}
```

Thay bằng:
```typescript
const realm = realmMatch ? realmMatch[1] : (this.config.sipDomain || this.config.serverIp);
```

Sửa Via header giống Step 2.

- [ ] **Step 4: Thêm xử lý 401 cho INVITE (Asterisk dùng 401 thay vì 407)**

Trong `handleSipMessage()`, trong block xử lý 401 (khoảng dòng 644), thêm case cho INVITE:

```typescript
if (statusLine.includes('401')) {
  const cseqMatch = message.match(/CSeq: \d+ (\w+)/);
  const method = cseqMatch ? cseqMatch[1] : '';
  
  if (method === 'REGISTER') {
    this.handle401RegisterAuth(message);
    return;
  }
  
  if (method === 'INVITE') {
    console.log('🔐 401 Unauthorized for INVITE (Asterisk-style auth)');
    this.handle401InviteAuth(message);
    return;
  }
}
```

Tạo method mới `handle401InviteAuth()` — logic tương tự `handle407ProxyAuth()` nhưng parse `WWW-Authenticate` thay vì `Proxy-Authenticate`, và gửi `Authorization` thay vì `Proxy-Authorization`:

```typescript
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
    const inviteDomain = this.config.sipDomain || this.config.serverIp;
    const toUriFrom401 = toHeaderMatch ? toHeaderMatch[1] : `sip:${this.lastDialedNumber}@${inviteDomain}`;

    const realmMatch = wwwAuthLine.match(/realm="([^"]+)"/i);
    const nonceMatch = wwwAuthLine.match(/nonce="([^"]+)"/i);
    const qopMatch = wwwAuthLine.match(/qop="([^"]+)"/i);

    const realm = realmMatch ? realmMatch[1] : (this.config.sipDomain || this.config.serverIp);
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

    // ACK cho 401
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
```

- [ ] **Step 5: Sửa Via/Contact trong sendAck() và endCall()**

Trong `sendAck()`, thay:
```typescript
`Via: SIP/2.0/WSS ${this.generateTag()}.invalid;branch=${this.generateBranch()}`,
```
Thành:
```typescript
`Via: SIP/2.0/${this.config!.useTls !== false ? 'WSS' : 'WS'} ${this.generateTag()}.invalid;branch=${this.generateBranch()}`,
```

Tương tự trong `endCall()`.

- [ ] **Step 6: Commit**

```powershell
git add libs/react-native-sip-webrtc/services/WebSocketSipService.ts
git commit -m "feat: add Asterisk 401 INVITE auth, flexible STUN, WS/WSS transport"
```

---

### Task 5: Tạo hướng dẫn cấu hình Asterisk server

**Files:**
- Create: `docs/asterisk-setup.md`

- [ ] **Step 1: Viết file hướng dẫn cấu hình Asterisk 20 PJSIP WebSocket**

Nội dung bao gồm:
- Modules cần bật: `res_pjsip`, `res_pjsip_transport_websocket`, `res_http_websocket`
- File `http.conf` — bật HTTP/HTTPS server trên port 8088/8089
- File `pjsip.conf` — tạo transport WS/WSS, endpoint template WebRTC
- File `extensions.conf` — dialplan cơ bản cho test
- Ví dụ tạo extension WebRTC

```markdown
# Hướng dẫn cấu hình Asterisk 20 cho WebRTC

## 1. Bật HTTP Server (http.conf)

[general]
enabled=yes
bindaddr=0.0.0.0
bindport=8088
tlsenable=yes
tlsbindaddr=0.0.0.0:8089
tlscertfile=/etc/asterisk/keys/asterisk.pem
tlsprivatekey=/etc/asterisk/keys/asterisk.key

## 2. Modules (modules.conf)

Đảm bảo các module sau được load:
- res_http_websocket.so
- res_pjsip.so
- res_pjsip_transport_websocket.so

## 3. PJSIP Transport (pjsip.conf)

; WebSocket transport (không mã hóa - cho dev)
[transport-ws]
type=transport
protocol=ws
bind=0.0.0.0

; WebSocket Secure transport (production)
[transport-wss]
type=transport
protocol=wss
bind=0.0.0.0

; Template cho WebRTC endpoint
[webrtc-template](!)
type=endpoint
transport=transport-wss
context=internal
disallow=all
allow=opus
allow=ulaw
webrtc=yes
dtls_auto_generate_cert=yes
media_encryption=dtls

; Extension 1001
[1001](webrtc-template)
auth=auth-1001
aors=1001

[auth-1001]
type=auth
auth_type=userpass
username=1001
password=1001pass

[1001]
type=aor
max_contacts=5
remove_existing=yes

## 4. Dialplan (extensions.conf)

[internal]
exten => _XXXX,1,Dial(PJSIP/${EXTEN},30)
same => n,Hangup()

## 5. Kết nối từ app

Server IP: <asterisk-ip>:8089 (WSS) hoặc <asterisk-ip>:8088 (WS)
Extension: 1001
Password: 1001pass
```

- [ ] **Step 2: Commit**

```powershell
git add docs/asterisk-setup.md
git commit -m "docs: add Asterisk 20 PJSIP WebSocket setup guide"
```

---

### Task 6: Dọn dẹp logs debug quá mức (tùy chọn)

**Files:**
- Modify: `libs/react-native-sip-webrtc/services/WebSocketSipService.ts`

- [ ] **Step 1: Giảm bớt console.log debug verbose**

Xóa hoặc comment các dòng log quá chi tiết (emoji logs, MD5 debug logs, password logs). Giữ lại log quan trọng cho debugging.

- [ ] **Step 2: Commit**

```powershell
git add libs/react-native-sip-webrtc/services/WebSocketSipService.ts
git commit -m "chore: reduce verbose debug logging in WebSocketSipService"
```
