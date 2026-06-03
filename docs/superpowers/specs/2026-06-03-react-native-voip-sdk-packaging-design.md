# Design: Đóng gói `react-native-voip-sdk`

**Ngày:** 2026-06-03  
**Phạm vi:** Chuẩn hoá luồng đóng gói SDK + test trên project mới tinh  
**Ngoài scope:** Inbound call, TURN server, mute, dọn hardcode IP, tách repo, publish lên npm public

---

## 1. Bối cảnh

Repo `viettelStore` hiện là app React Native (RN 0.70.0) dùng thư viện VoIP nội bộ tại `libs/react-native-sip-webrtc` qua `file:` path. Thư viện này là bản vá cục bộ của `react-native-sip-webrtc` và chứa toàn bộ: screens, navigation, services, types.

Mục tiêu: **đóng gói thư viện này thành SDK `react-native-voip-sdk`**, chuẩn hoá build pipeline, và chứng minh luồng cài đặt + sử dụng bằng một project RN mới tinh (`examples/voip-sdk-consumer-test`).

---

## 2. Kiến trúc tổng thể

```
viettelStore/                             ← repo hiện tại (giữ nguyên)
├── App.js                                ← consumer đầu tiên của SDK
├── package.json                          ← dep: file:./libs/react-native-voip-sdk
│
├── libs/
│   └── react-native-voip-sdk/            ← SDK source + publish root
│       ├── src/index.ts                  ← public entry (re-export)
│       ├── navigation/
│       ├── screens/
│       ├── services/
│       ├── types/
│       ├── config/
│       ├── utils/
│       ├── dist/                         ← build output (JS + .d.ts) — .gitignore, có trong .tgz
│       ├── package.json
│       ├── tsconfig.json                 ← dev / IDE
│       └── tsconfig.build.json           ← emit → dist/
│
└── examples/
    └── voip-sdk-consumer-test/           ← RN 0.70.0 app mới tinh, cài SDK từ .tgz
        ├── App.tsx
        └── package.json
```

**Không tạo repo riêng** ở giai đoạn này. Khi cần tách (publish public, team riêng maintain) thì `libs/react-native-voip-sdk` đã có build pipeline sạch để copy sang.

---

## 3. Build pipeline

### 3.1 Công cụ

| Hạng mục | Quyết định | Lý do |
|---|---|---|
| Transpiler | `tsc` (TypeScript compiler) | SDK là thư viện RN — Metro của host app bundle JS; SDK chỉ cần emit JS + `.d.ts`, không cần bundler |
| Output thư mục | `dist/` | Gitignore; chỉ có trong artifact |
| Cấu trúc output | Giữ nguyên cấu trúc source (không flatten) | Import path tường minh, dễ tree-shake sau này |

### 3.2 `tsconfig.build.json`

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "declaration": true,
    "declarationMap": true,
    "outDir": "dist",
    "noEmit": false
  },
  "exclude": ["node_modules", "dist", "examples"]
}
```

### 3.3 `package.json` — các field quan trọng

```json
{
  "name": "react-native-voip-sdk",
  "version": "1.0.0",
  "main": "dist/src/index.js",
  "types": "dist/src/index.d.ts",
  "files": ["dist", "README.md", "CHANGELOG.md"],
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "prepack": "npm run build",
    "pack": "npm pack"
  }
}
```

- `prepack` đảm bảo mỗi lần `npm pack` hoặc `npm publish` đều build mới nhất.
- Không ship source `.ts` trong bản publish (consumer không cần).

---

## 4. `peerDependencies`

Nguyên tắc React Native: **bất cứ thư viện nào có native code hoặc dễ bị trùng instance khi bundle** đều phải là `peerDependencies` để host app link đúng một lần.

### 4.1 Danh sách

```json
{
  "peerDependencies": {
    "react": ">=18.0.0 <19",
    "react-native": ">=0.70.0 <0.71",
    "react-native-webrtc": "^118.0.0",
    "react-native-callkeep": "^4.3.0",
    "react-native-incall-manager": "^4.2.0",
    "@react-native-async-storage/async-storage": "^1.21.0",
    "@react-navigation/native": "^6.1.0",
    "@react-navigation/native-stack": "^6.9.0",
    "@react-navigation/bottom-tabs": "^6.5.0",
    "react-native-screens": ">=3.27.0 <4",
    "react-native-safe-area-context": "^4.8.0"
  },
  "dependencies": {
    "socket.io-client": "^4.8.3"
  }
}
```

- Upper bound `react-native <0.71` phản ánh matrix đã kiểm thử trên `0.70.0`; mở rộng sau khi test.
- `socket.io-client` là pure JS, không có native module → để trong `dependencies` của SDK (Metro sẽ bundle cùng, không xung đột).

### 4.2 Phân loại lý do

| Package | Loại | Lý do |
|---|---|---|
| `react`, `react-native` | peer | Singleton bắt buộc |
| `react-native-webrtc` | peer | Native module (audio/video) — link 1 lần |
| `react-native-callkeep` | peer | Native module (CallKit/ConnectionService) |
| `react-native-incall-manager` | peer | Native module (audio routing) |
| `@react-native-async-storage/async-storage` | peer | Native module (AsyncStorage) |
| `@react-navigation/*` | peer | Context NavigationContainer — phải dùng cùng instance với host |
| `react-native-screens`, `react-native-safe-area-context` | peer | Native module, provider phải ở ngoài |
| `socket.io-client` | dependency | Pure JS, không native |

### 4.3 Version matrix (tài liệu bàn giao)

Kèm file `docs/version-matrix.md` liệt kê version đã test, để ViettelStore so sánh với môi trường của họ.

---

## 5. Public API & cấu hình

### 5.1 Exports (giữ nguyên, không breaking)

```ts
// src/index.ts
export { AppNavigator } from '../navigation/AppNavigator';
export { LoginScreen, ContactsScreen, KeypadScreen, CallScreen } from '../screens/*';
export { SipService, StorageService, WebSocketSipService, WebRTCService } from '../services/*';
export type { PBXConfig, Extension, CallState, CallInfo } from '../types';
```

### 5.2 Prop `initialConfig` trên `AppNavigator`

**Thêm mới, backward compatible:**

```tsx
interface AppNavigatorProps {
  initialConfig?: PBXConfig;
  skipLoginScreen?: boolean;
}

// Cách dùng phía consumer:
const config: PBXConfig = {
  serverIp: 'pbx.company.vn',
  extension: '101',
  password: 'secret',
  useTls: true,
};

<AppNavigator initialConfig={config} skipLoginScreen />
```

- Nếu `initialConfig` được truyền: SDK tự gọi `StorageService.savePBXConfig(initialConfig)` lúc mount, bỏ qua `LoginScreen`.
- Nếu không truyền: hành vi giữ nguyên (kiểm tra storage → LoginScreen nếu chưa có).

### 5.3 NavigationContainer

`AppNavigator` tự sở hữu `NavigationContainer`. Host **không** bọc thêm container bên ngoài. Ghi rõ trong README.

---

## 6. Phân phối

Cả 3 kênh dùng cùng một artifact sau `npm run build && npm pack`:

| Kênh | Lệnh consumer cài |
|---|---|
| **Tarball (giai đoạn đầu)** | `npm install ./react-native-voip-sdk-1.0.0.tgz` |
| **Git URL** | `npm install git+https://<repo>#v1.0.0` |
| **Private registry** | `npm install react-native-voip-sdk` (sau khi publish) |

### Checklist bàn giao tối thiểu

1. File `.tgz` hoặc link git
2. `README.md` — hướng dẫn cài peer deps, `pod install`, quyền Android
3. `docs/version-matrix.md` — bảng version đã test
4. `examples/voip-sdk-consumer-test` — project mẫu chạy được
5. `CHANGELOG.md` — ghi rõ scope `1.0.0` (gọi đi, UI đầy đủ; chưa có inbound, TURN, mute)

---

## 7. Test harness: `examples/voip-sdk-consumer-test`

**Mục tiêu:** chứng minh "cài SDK từ artifact → config → chạy được" độc lập với code app gốc.

### 7.1 Khởi tạo

```bash
npx react-native init voipSdkConsumerTest --version 0.70.0
# hoặc copy template tối giản
```

### 7.2 Cài đặt

```bash
cd examples/voip-sdk-consumer-test

# Cài SDK từ tarball
npm install ../../libs/react-native-voip-sdk/react-native-voip-sdk-1.0.0.tgz

# Cài đủ peer deps (theo version matrix)
npm install react-native-webrtc@118.0.0 react-native-callkeep@4.3.0 ...

cd ios && pod install
```

### 7.3 `App.tsx` tối giản

```tsx
import React from 'react';
import { AppNavigator } from 'react-native-voip-sdk';
import type { PBXConfig } from 'react-native-voip-sdk';

const config: PBXConfig = {
  serverIp: '172.16.1.119:8089/ws',
  extension: '101',
  password: 'test',
  useTls: false,
};

export default () => <AppNavigator initialConfig={config} skipLoginScreen />;
```

### 7.4 Tiêu chí pass

- [ ] `npm install` không có peer dep conflict
- [ ] Metro resolve `node_modules/react-native-voip-sdk/dist/` bình thường
- [ ] Build Android thành công (không lỗi duplicate native module)
- [ ] App khởi động, hiển thị màn hình Danh bạ / Quay số
- [ ] Thực hiện cuộc gọi đi thành công qua Asterisk

---

## 8. Những gì cố ý không làm trong spec này

- Inbound call (`answerCall`, xử lý INVITE đến)
- TURN server
- Mute, hold, transfer
- Dọn hardcode IP dev (`172.16.1.119`)
- `VoipCallButton` — component một nút mở stack gọi
- Tách SDK sang repo riêng
- Publish lên npm public registry
- Push notification (PushKit / FCM) cho app-killed inbound

---

## 9. Rủi ro & phương án xử lý

| Rủi ro | Mức | Phương án |
|---|---|---|
| Consumer dùng RN version khác → peer conflict | Trung bình | Lock upper bound; ship `docs/version-matrix.md`; nới range sau khi test thêm |
| Metro không resolve `dist/` đúng | Thấp | Kiểm tra `tsconfig.build.json` emit đủ file; test với project consumer ngay |
| `AppNavigator` lồng `NavigationContainer` kép | Thấp | Doc rõ; thêm `peerDependenciesMeta` hint; giai đoạn sau thêm prop `standalone={false}` |
| `socket.io-client` bị duplicate instance | Thấp | Pure JS, npm dedup xử lý; theo dõi khi consumer cũng dùng |
