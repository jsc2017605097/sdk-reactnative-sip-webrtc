# Hướng dẫn cấu hình Asterisk 20 cho WebRTC

## Yêu cầu

- Asterisk 20.x đã cài đặt
- Quyền root/admin để sửa cấu hình

## 1. Bật HTTP Server (`http.conf`)

```ini
[general]
enabled=yes
bindaddr=0.0.0.0
bindport=8088
tlsenable=yes
tlsbindaddr=0.0.0.0:8089
tlscertfile=/etc/asterisk/keys/asterisk.pem
tlsprivatekey=/etc/asterisk/keys/asterisk.key
```

### Tạo chứng chỉ TLS (nếu chưa có)

```bash
# Self-signed certificate (cho dev/test)
mkdir -p /etc/asterisk/keys
openssl req -x509 -nodes -days 365 \
  -newkey rsa:2048 \
  -keyout /etc/asterisk/keys/asterisk.key \
  -out /etc/asterisk/keys/asterisk.pem \
  -subj "/CN=asterisk.local"

chown asterisk:asterisk /etc/asterisk/keys/*
```

## 2. Modules (`modules.conf`)

Đảm bảo các module sau được load:

```ini
load = res_http_websocket.so
load = res_pjsip.so
load = res_pjsip_transport_websocket.so
load = res_pjsip_authenticator_digest.so
load = res_pjsip_endpoint_identifier_user.so
```

Kiểm tra:
```bash
asterisk -rx "module show like websocket"
asterisk -rx "module show like pjsip"
```

## 3. PJSIP Transport (`pjsip.conf`)

```ini
; === TRANSPORTS ===

; WebSocket không mã hóa (dev/test)
[transport-ws]
type=transport
protocol=ws
bind=0.0.0.0

; WebSocket Secure (production)
[transport-wss]
type=transport
protocol=wss
bind=0.0.0.0

; === TEMPLATE CHO WEBRTC ENDPOINT ===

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

; === EXTENSION MẪU ===

; Extension 1001
[1001](webrtc-template)
auth=auth-1001
aors=aor-1001

[auth-1001]
type=auth
auth_type=userpass
username=1001
password=1001pass

[aor-1001]
type=aor
max_contacts=5
remove_existing=yes

; Extension 1002
[1002](webrtc-template)
auth=auth-1002
aors=aor-1002

[auth-1002]
type=auth
auth_type=userpass
username=1002
password=1002pass

[aor-1002]
type=aor
max_contacts=5
remove_existing=yes
```

## 4. Dialplan (`extensions.conf`)

```ini
[internal]
; Gọi giữa các extension (4 số)
exten => _XXXX,1,Dial(PJSIP/${EXTEN},30)
 same => n,Hangup()
```

## 5. Áp dụng cấu hình

```bash
# Reload Asterisk
asterisk -rx "core reload"

# Hoặc reload từng module
asterisk -rx "module reload res_pjsip.so"
asterisk -rx "dialplan reload"
```

## 6. Kiểm tra

```bash
# Xem PJSIP transports
asterisk -rx "pjsip show transports"

# Xem endpoints
asterisk -rx "pjsip show endpoints"

# Xem registrations (sau khi app connect)
asterisk -rx "pjsip show contacts"
```

## 7. Kết nối từ App

| Trường | Giá trị (dev WS) | Giá trị (production WSS) |
|--------|-------------------|--------------------------|
| Server IP | `<ip>:8088` | `<ip>:8089` |
| Extension | `1001` | `1001` |
| Password | `1001pass` | `1001pass` |
| useTls | `false` | `true` (mặc định) |

## Troubleshooting

### WebSocket không kết nối được

1. Kiểm tra firewall: port 8088 (WS) hoặc 8089 (WSS) phải mở
2. Kiểm tra HTTP server: `asterisk -rx "http show status"`
3. Xem log: `asterisk -rvvvv` rồi thử kết nối

### REGISTER bị 401 liên tục

1. Kiểm tra username/password đúng
2. Xem auth type: `asterisk -rx "pjsip show auth auth-1001"`
3. Bật debug SIP: `asterisk -rx "pjsip set logger on"`

### Không có audio

1. Kiểm tra codec: endpoint phải allow `opus` hoặc `ulaw`
2. Kiểm tra `webrtc=yes` trong endpoint
3. Kiểm tra DTLS: `dtls_auto_generate_cert=yes`
4. Nếu dùng NAT, cấu hình STUN/TURN
