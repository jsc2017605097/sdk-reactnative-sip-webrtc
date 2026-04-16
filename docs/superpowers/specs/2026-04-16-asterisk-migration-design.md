# Design: Chuyển SDK SIP từ Kamailio sang Asterisk PJSIP

**Ngày:** 2026-04-16  
**Nhánh:** `asterisk`  
**Phạm vi:** Chỉ chuyển đổi PBX backend, giữ nguyên chức năng hiện có

---

## 1. Bối cảnh

Dự án `viettelStore` là app React Native 0.70.0 dùng SDK `react-native-sip-webrtc` (v0.0.2) để gọi VoIP qua SIP/WebRTC. SDK hiện tối ưu cho Kamailio/Telehub với nhiều hardcode. Cần chuyển sang Asterisk 20.x + PJSIP.

### Vấn đề hiện tại
- SDK nằm trong `node_modules/` (gitignore) → code sửa tay không được lưu
- Hardcode realm Kamailio: `vts.telehub.vn` → `172.16.91.100`
- Hardcode STUN: `ice.telehub.vn:3478`
- Chỉ hỗ trợ WSS, không hỗ trợ WS cho dev
- Bug: `isSipRegistered` không bao giờ set `true`

---

## 2. Cấu trúc thư mục

### Trước
```
node_modules/react-native-sip-webrtc/   (gitignore, mất khi npm install)
```

### Sau
```
libs/react-native-sip-webrtc/           (commit vào git)
├── package.json
├── src/index.ts
├── services/
│   ├── WebSocketSipService.ts          ← file sửa chính
│   ├── SipService.ts
│   ├── WebRTCService.ts
│   └── StorageService.ts
├── screens/
│   ├── LoginScreen.tsx
│   ├── KeypadScreen.tsx
│   ├── ContactsScreen.tsx
│   └── CallScreen.tsx
├── navigation/
│   └── AppNavigator.tsx
└── types/
    └── index.ts                        ← mở rộng PBXConfig
```

### package.json gốc
```json
"react-native-sip-webrtc": "file:./libs/react-native-sip-webrtc"
```

---

## 3. Thay đổi chi tiết

### 3.1 `types/index.ts` — Mở rộng PBXConfig

```typescript
interface PBXConfig {
  serverIp: string;        // host hoặc host:port
  extension: string;       // SIP extension
  password: string;        // SIP password
  useTls?: boolean;        // default true; false → ws:// cho dev
  stunServers?: string[];  // default ['stun:stun.l.google.com:19302']
  sipDomain?: string;      // domain cho SIP URI, default = serverIp
}
```

### 3.2 `WebSocketSipService.ts` — Các điểm sửa

#### a) WebSocket URL
- Trước: `wss://${config.serverIp}`
- Sau: `${config.useTls !== false ? 'wss' : 'ws'}://${config.serverIp}`

#### b) Realm Digest Auth
- Trước: override realm `vts.telehub.vn` → `172.16.91.100`
- Sau: dùng realm từ response 401/407 trực tiếp, không override

#### c) SIP Headers cho Asterisk PJSIP
- Contact: thêm `transport=ws` parameter
- Via: `SIP/2.0/WSS` hoặc `SIP/2.0/WS` tùy `useTls`
- Supported: thêm `outbound`

#### d) STUN/TURN
- Trước: hardcode `stun:ice.telehub.vn:3478`
- Sau: dùng `config.stunServers` hoặc default Google STUN

#### e) REGISTER flow
- Giữ xử lý 401 + 407
- Fix bug: set `isSipRegistered = true` khi nhận 200 OK cho REGISTER

#### f) INVITE flow
- Thêm xử lý 401 cho INVITE (Asterisk dùng 401 thay vì 407)

### 3.3 Không thay đổi

- `App.js`, `index.js` — giữ nguyên
- `LoginScreen.tsx` — giữ nguyên (form đã đủ fields)
- `CallScreen.tsx`, `KeypadScreen.tsx`, `ContactsScreen.tsx` — giữ nguyên
- `AppNavigator.tsx` — giữ nguyên

---

## 4. Hướng dẫn cấu hình Asterisk Server

Tạo file `docs/asterisk-setup.md` hướng dẫn team hạ tầng:

### Yêu cầu modules
- `res_pjsip`
- `res_pjsip_transport_websocket`
- `res_http_websocket`

### PJSIP Transport (pjsip.conf)
```ini
[transport-wss]
type=transport
protocol=wss
bind=0.0.0.0:8089
cert_file=/path/to/cert.pem
priv_key_file=/path/to/key.pem

[transport-ws]
type=transport
protocol=ws
bind=0.0.0.0:8088
```

### Endpoint WebRTC mẫu
```ini
[webrtc-endpoint](!)
type=endpoint
transport=transport-wss
context=default
disallow=all
allow=opus
allow=ulaw
dtls_auto_generate_cert=yes
webrtc=yes
```

---

## 5. Rủi ro & giảm thiểu

| Rủi ro | Giảm thiểu |
|--------|-----------|
| Asterisk chưa bật WebSocket | Tạo doc hướng dẫn cấu hình rõ ràng |
| TLS cert chưa có | Hỗ trợ WS (không mã hóa) cho dev |
| SIP message format khác | Dùng realm/domain từ server response, không hardcode |
| Copy SDK quá nhiều file thừa | Chỉ copy source files, bỏ node_modules lồng nhau |
