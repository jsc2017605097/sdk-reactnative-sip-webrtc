# Chuẩn bị họp đối tác — Bàn giao SDK `react-native-sip-webrtc`

**Bối cảnh:** Bên mình cung cấp trọn gói từ **PBX (Asterisk 20 + PJSIP)** đến **SDK VoIP cho React Native**. Đối tác đã có sẵn app React Native trên iOS & Android, cần tích hợp SDK vào.

**Tính chất buổi họp:** Thảo luận — thống nhất yêu cầu & môi trường kỹ thuật. **Chưa phải bàn giao cuối.** Mục tiêu là chốt được "bức tranh tương thích" để hai bên về chuẩn bị.

> **Định vị tâm thế:** Mình là bên cung cấp cả hạ tầng lẫn SDK → mình ở thế chủ động. Buổi này mình đi "hỏi để khớp môi trường", không phải đi "chứng minh SDK hoàn hảo". Phần lớn lo lắng về version/dependency sẽ được gỡ ngay khi biết môi trường của họ.

---

## PHẦN A — Tự đánh giá SDK (nội bộ, KHÔNG đưa nguyên cho đối tác)

### A.1 Thông số hiện tại của SDK

| Hạng mục | Giá trị hiện tại | Ghi chú |
|---|---|---|
| Tên / Version | `react-native-sip-webrtc` `0.1.0-asterisk` | Pre-1.0, tag tùy chỉnh |
| Kiến trúc | **Pure JS/TS** — SIP thô qua WebSocket + `react-native-webrtc` | Không có native module riêng → dễ tích hợp hơn |
| React Native | peer `>=0.70.0` (app mình đang chạy `0.70.0`) | |
| React | peer `>=18.0.0` (app mình `18.1.0`) | |
| PBX | Asterisk 20.x + PJSIP (vừa migrate từ Kamailio) | |
| Phân phối | `file:./libs/...` (local) | **Chưa có** kênh phân phối cho đối tác |

### A.2 Bề mặt API (đã export)

- Components: `AppNavigator`, `LoginScreen`, `ContactsScreen`, `KeypadScreen`, `CallScreen`
- Services: `SipService`, `StorageService`, `WebSocketSipService`, `WebRTCService`
- Types: `PBXConfig`, `Extension`, `CallState`, `CallInfo`

### A.3 ⚠️ Các GAP phải biết trước (rủi ro nếu đối tác phát hiện trước mình)

| # | Gap | Mức độ | Vị trí |
|---|---|---|---|
| 1 | **Nghe cuộc gọi đến chưa chạy** — `answerCall()` còn `TODO`; xử lý INVITE đến (`incoming call`) còn `TODO`. SDK hiện **chỉ gọi ĐI**. | 🔴 Nghiêm trọng | `WebSocketSipService.ts:614, 649` |
| 2 | **Chưa có TURN server** — chỉ dùng STUN (Google). Mạng di động/NAT đối xứng dễ **rớt audio**. | 🔴 Nghiêm trọng cho production | `WebRTCService.ts:43`, `makeCall` |
| 3 | **Hardcode IP máy dev** `http://172.16.1.119:3000` trong `WebRTCService` (gateway thay thế). | 🟠 Trung bình | `WebRTCService.ts:96` |
| 4 | **Mute chưa implement** trong `CallScreen`. | 🟠 Trung bình | `CallScreen.tsx:107` |
| 5 | **README còn placeholder** (`Your Name`, `your-repo-url`, `your.email`), STUN docs còn ghi `ice.telehub.vn`. | 🟡 Hình thức nhưng lộ "chưa chuẩn" | `README.md` |
| 6 | **Default port khó hiểu** — `4443` (Telehub) vs `8089/ws` (Asterisk). Cần chốt 1 chuẩn. | 🟡 Dễ gây nhầm khi cấu hình | `config/pbxConnectionDefaults.ts` |
| 7 | **Chưa có hold / transfer / DTMF in-call / video** (nếu cần). | 🟡 Tùy yêu cầu | — |
| 8 | **License/metadata** chưa chốt cho việc giao cho bên thứ 3. | 🟡 Pháp lý/thương mại | `package.json`, `README` |

### A.4 Kết luận mức độ sẵn sàng

- ✅ **Sẵn sàng demo gọi ĐI** (outbound) qua Asterisk WS/WSS.
- ⚠️ **CHƯA sẵn sàng** cho luồng đầy đủ 2 chiều (nhận cuộc gọi đến) và production (TURN, mute, dọn hardcode).
- → Trong họp, **chủ động khai báo scope hiện tại** (gọi đi đã chạy; gọi đến đang hoàn thiện) thay vì để đối tác tự phát hiện. Điều này tạo uy tín và giúp chốt timeline thực tế.

---

## PHẦN B — Câu hỏi cần LÀM RÕ với đối tác

### Nhóm 1 — Môi trường React Native của đối tác (ưu tiên cao nhất — hiện chưa biết)

1. App đang dùng **React Native version** nào? React version?
2. Đã bật **New Architecture (Fabric / TurboModules / Bridgeless)** chưa?
3. Dùng **Hermes** hay JSC?
4. **iOS Deployment Target** tối thiểu là bao nhiêu?
5. **Android `minSdkVersion` / `targetSdkVersion`** hiện tại là bao nhiêu?
6. Dùng **TypeScript** không? Có bật `strict` không?
7. Quản lý package bằng **npm / yarn / pnpm**? Có dùng monorepo (workspaces) không?

### Nhóm 2 — Dependency hiện có & nguy cơ xung đột

> SDK sử dụng **peerDependencies** — cần đối chiếu để tránh xung đột version.

8. Vui lòng liệt kê version hiện tại của các package sau (nếu đã có trong app):
   - `react-native-webrtc`
   - `react-native-callkeep`
   - `react-native-incall-manager`
   - `@react-native-async-storage/async-storage`
   - `@react-navigation/native` + `native-stack` + `bottom-tabs`
   - `react-native-screens`
   - `react-native-safe-area-context`
9. App đã tích hợp **WebRTC / tính năng cuộc gọi** nào trước đó chưa?
10. App có sẵn **react-navigation** không? Version mấy?
11. Có config Podfile / `use_frameworks!` đặc biệt nào trên iOS không?

### Nhóm 3 — Mô hình tích hợp

12. Họ muốn dùng **UI sẵn của SDK** (AppNavigator/các màn hình) hay **chỉ dùng services** và tự làm UI? (Hai bên đã thống nhất: có thể cả hai → cần xác nhận từng màn hình nào dùng lại, màn hình nào tự build)
13. SDK sẽ nhúng vào **navigation stack có sẵn** của họ → ai sở hữu `NavigationContainer`? (tránh lồng 2 container)
14. Luồng đăng nhập SIP: dùng `LoginScreen` của SDK hay họ tự truyền `PBXConfig` từ hệ thống của họ?

### Nhóm 4 — Yêu cầu nghiệp vụ / tính năng (quyết định scope & các GAP ở Phần A)

15. **Cần nhận cuộc gọi đến (inbound) không?** → Nếu có, cần khi app **foreground**, **background**, hay cả khi **app bị kill**? (app killed cần **PushKit (iOS) + FCM (Android)** — hiện SDK **chưa có**)
16. Chỉ **audio** hay cần **video call**?
17. Cần các tính năng in-call nào: **mute, hold, transfer, DTMF, ghi âm, conference**?
18. Cần hiển thị **native call UI** (CallKit/ConnectionService) trên màn hình khóa không?
19. Khối lượng dự kiến: bao nhiêu extension / cuộc gọi đồng thời?

### Nhóm 5 — Hạ tầng PBX & mạng (phần mình cung cấp — cần khớp với app họ)

20. Asterisk sẽ đặt ở đâu — **mình host hay họ host**? Public hay nội bộ (VPN)?
21. Dùng **WS hay WSS**? Đối tác bắt buộc TLS không? → Production **nên WSS**; cần **chứng chỉ TLS hợp lệ** (không self-signed cho mobile).
22. Chốt **host : port : path** chuẩn (ví dụ `pbx.domain.vn:8089/ws`).
23. Có **STUN/TURN** của mình chưa? → **Cần dựng TURN** cho mạng di động (gap A.3 #2).
24. **Codec**: chốt `opus` / `ulaw`?
25. **Firewall/port**: WebSocket + dải UDP cho RTP đã mở chưa?
26. Cấp **tài khoản test** (extension/password) cho đối tác để họ tự thử.

### Nhóm 6 — Phân phối, phiên bản & vận hành

27. Giao SDK qua kênh nào: **npm private registry / Git repo riêng / file tarball (`npm pack`)**? (hiện đang `file:` local)
28. Cơ chế **versioning & cập nhật**: semver? changelog? ai báo khi có bản mới?
29. **Ai maintain & sửa lỗi** sau bàn giao? Kênh hỗ trợ + SLA?
30. **License / điều khoản thương mại** cho việc đối tác dùng SDK? (hiện ghi MIT — cần xác nhận có đúng ý không)
31. Có cần **tài liệu tích hợp + sample app** bàn giao kèm không?

### Nhóm 7 — Bảo mật & môi trường

32. Có mấy môi trường: **dev / staging / production**? Mỗi môi trường server SIP riêng?
33. Quản lý **credentials SIP** thế nào? (không hardcode, không commit)
34. Yêu cầu bảo mật/audit nào từ phía đối tác (đặc biệt nếu là hệ thống Viettel)?

---

## PHẦN C — Bảng đối chiếu version (mang ra bàn họp, điền tại chỗ)

| Package | Bên mình yêu cầu | Đối tác đang dùng | Khớp? | Hành động |
|---|---|---|---|---|
| react-native | `>= 0.70.0` (mình `0.70.0`) | ? | | |
| react | `>= 18.0.0` (mình `18.1.0`) | ? | | |
| react-native-webrtc | `^118.0.0` | ? | | |
| react-native-callkeep | `^4.3.0` | ? | | |
| react-native-incall-manager | `^4.2.0` | ? | | |
| @react-native-async-storage/async-storage | `^1.21.0` | ? | | |
| @react-navigation/native | `^6.1.0` | ? | | |
| @react-navigation/native-stack | `^6.9.0` | ? | | |
| @react-navigation/bottom-tabs | `^6.5.0` | ? | | |
| react-native-screens | `^3.31.0` | ? | | |
| react-native-safe-area-context | `^4.8.0` | ? | | |
| New Architecture (Fabric) | Chưa kiểm thử | ? bật/tắt | | |
| Hermes | — | ? | | |
| iOS min target | `>= 12.0` | ? | | |
| Android minSdk | `>= 24` | ? | | |

---

## PHẦN D — 5 việc nên làm SAU buổi họp (tùy kết quả)

1. Nếu đối tác cần **inbound call** → ưu tiên implement `answerCall` + xử lý INVITE đến (+ Push nếu cần app-killed).
2. **Dựng TURN server** và cho cấu hình qua `PBXConfig.stunServers` (đã có field, mở rộng thêm TURN).
3. **Dọn hardcode** dev IP, hoàn thiện **mute**, chốt default port/path.
4. Làm sạch **README + metadata + license**, chốt **kênh phân phối** (private registry/git/tarball).
5. Khóa **một version matrix** thống nhất giữa hai bên và viết tài liệu tích hợp + sample.
