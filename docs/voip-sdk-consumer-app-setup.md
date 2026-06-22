# Hướng dẫn tích hợp `react-native-voip-sdk` vào app RN mới

Tài liệu ghi lại các bước đã thực hiện khi tạo và cấu hình **VoipConsumerApp** (`C:\Users\cuongnd\source\VoipConsumerApp`) — app RN 0.70.0 test SDK từ file `.tgz`, ngoài repo `viettelStore`.

Tham chiếu thêm: [version-matrix.md](./version-matrix.md), [examples/voip-sdk-consumer-test](../examples/voip-sdk-consumer-test/).

---

## 1. Khởi tạo project

```powershell
npx react-native init VoipConsumerApp --version 0.70.0
```

Copy file SDK vào thư mục project (hoặc đường dẫn tương đối):

```
VoipConsumerApp/
  react-native-voip-sdk-1.0.0.tgz   # từ: npm run sdk:pack trong viettelStore
```

Build SDK trước khi pack (trong repo `viettelStore`):

```powershell
npm run sdk:pack
# → libs/react-native-voip-sdk/react-native-voip-sdk-1.0.0.tgz
```

---

## 2. Cài dependencies — thứ tự quan trọng

### 2.1. Bật `legacy-peer-deps` (khuyến nghị)

Tạo `.npmrc` ở root project consumer:

```
legacy-peer-deps=true
```

Hoặc thêm `--legacy-peer-deps` vào mỗi lệnh `npm install`.

**Lý do:** npm 7+ tự resolve peer deps; `@react-navigation/*` kéo `react-native-screens` mới nhất (4.x) → conflict với RN 0.70.

### 2.2. Thứ tự cài (đã verify thành công)

```powershell
cd VoipConsumerApp

# 1) SDK
npm install .\react-native-voip-sdk-1.0.0.tgz

# 2) Core RN (nếu init chưa đúng version)
npm install react@18.1.0 react-native@0.70.0

# 3) GHIM screens + safe-area TRƯỚC navigation
npm install react-native-screens@3.27.0 react-native-safe-area-context@4.8.0

# 4) Navigation
npm install @react-navigation/native@6.1.0 @react-navigation/native-stack@6.9.0 @react-navigation/bottom-tabs@6.5.0

# 5) Native peers còn lại
npm install react-native-webrtc@118.0.0 react-native-callkeep@4.3.16 react-native-incall-manager@4.2.0 @react-native-async-storage/async-storage@1.21.0
```

### 2.3. `package.json` mẫu (sau khi cài xong)

```json
{
  "dependencies": {
    "@react-native-async-storage/async-storage": "^1.21.0",
    "@react-navigation/bottom-tabs": "^6.5.0",
    "@react-navigation/native": "^6.1.0",
    "@react-navigation/native-stack": "^6.9.0",
    "react": "18.1.0",
    "react-native": "0.70.0",
    "react-native-callkeep": "4.3.16",
    "react-native-incall-manager": "^4.2.0",
    "react-native-safe-area-context": "^4.8.0",
    "react-native-screens": "3.27.0",
    "react-native-voip-sdk": "file:react-native-voip-sdk-1.0.0.tgz",
    "react-native-webrtc": "^118.0.0"
  }
}
```

**Ghim cứng (không dùng `^` nếu có thể):**

| Package | Version | Ghi chú |
|---------|---------|---------|
| `react-native-screens` | **3.27.0** | `^3.27` vẫn OK; **không** cài 4.x (cần RN ≥ 0.82) |
| `react-native-callkeep` | **4.3.16** | **Không** dùng 4.3.0 — lỗi compile Android |

---

## 3. Lỗi npm thường gặp

### ERESOLVE — `react-native-screens@4.x` vs RN 0.70

```
peer react-native@">=0.82.0" from react-native-screens@4.25.2
```

**Nguyên nhân:** Cài `@react-navigation/native-stack` khi chưa có `react-native-screens` → npm chọn screens 4.x.

**Cách sửa:** Cài `react-native-screens@3.27.0` **trước** navigation. `viettelStore` không lỗi vì đã ghim sẵn trong `package.json` + `package-lock.json`.

### So sánh viettelStore vs app mới

| | viettelStore | App RN mới (lần đầu) |
|--|--------------|------------------------|
| RN | 0.70.0 | 0.70.0 |
| `react-native-screens` | 3.27.0 có sẵn | Chưa có → npm kéo 4.x |
| Kết quả cài navigation | OK | ERESOLVE |

---

## 4. JavaScript — `App.js`

`AppNavigator` **đã có** `NavigationContainer` — không bọc thêm.

**Cách A — màn Login (user nhập PBX):**

```javascript
import React from 'react';
import { AppNavigator } from 'react-native-voip-sdk';

export default function App() {
  return <AppNavigator />;
}
```

**Cách B — config sẵn, bỏ Login:**

```javascript
import React from 'react';
import { AppNavigator } from 'react-native-voip-sdk';

const config = {
  serverIp: '172.16.1.119:8089/ws',
  extension: '101',
  password: 'MAT_KHAU',
  useTls: false,
};

export default function App() {
  return <AppNavigator initialConfig={config} skipLoginScreen />;
}
```

**Không cần** `metro.config.js` đặc biệt khi cài từ `.tgz` (khác với dev `file:./libs/...` trong monorepo `viettelStore`).

---

## 5. Android

### 5.1. `android/build.gradle` — nâng compile/target SDK

Template RN 0.70 mặc định `compileSdkVersion = 31`. Peer deps (appcompat 1.5+) yêu cầu **≥ 32**.

```gradle
ext {
    buildToolsVersion = "33.0.0"
    minSdkVersion = 24
    compileSdkVersion = 33   // was 31
    targetSdkVersion = 33    // was 31
}
```

**Lỗi nếu không sửa:**

```
checkDebugAarMetadata FAILED
Dependency 'androidx.appcompat:appcompat-resources:1.5.0' requires compile against version 32 or later
```

### 5.2. `android/gradle.properties`

```properties
android.suppressUnsupportedCompileSdk=33
```

Tắt cảnh báo AGP 7.2.1 chưa test chính thức với compileSdk 33 (build vẫn chạy).

### 5.3. `android/app/src/main/AndroidManifest.xml`

Thêm permissions VoIP (ngoài `INTERNET`):

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.READ_PHONE_STATE" />
<uses-permission android:name="android.permission.CALL_PHONE" />
```

Trên thiết bị thật: cấp quyền **microphone** khi app hỏi lần đầu gọi.

### 5.4. `android/app/build.gradle` — `react-native-callkeep`

Trong block `dependencies`:

```gradle
implementation "androidx.localbroadcastmanager:localbroadcastmanager:1.1.0"
```

`4.3.16` đã khai báo dependency này trong `node_modules/react-native-callkeep/android/build.gradle`; dòng trên ở `app` là lớp phòng thủ thêm (giống `viettelStore`).

### 5.5. `react-native-callkeep` — lỗi compile nếu dùng 4.3.0

| Version | Vấn đề |
|---------|--------|
| **4.3.0** | `isSelfManaged()` khai báo trùng 2 lần; thiếu `LocalBroadcastManager` trong module |
| **4.3.16** | OK — dùng bản này |

```powershell
npm install react-native-callkeep@4.3.16 --legacy-peer-deps
```

---

## 6. Chạy app

```powershell
# Terminal 1
npm start -- --reset-cache

# Terminal 2 (sau khi emulator/thiết bị sẵn sàng)
npm run android
```

Lần đầu sau khi thêm native modules:

```powershell
cd android
.\gradlew.bat clean
cd ..
npm run android
```

Thiết bị thật — Metro không load được bundle:

```powershell
adb reverse tcp:8081 tcp:8081
```

---

## 7. Checklist nhanh (copy khi làm app mới)

- [ ] `react-native init` với RN **0.70.0**
- [ ] Copy `react-native-voip-sdk-1.0.0.tgz` vào project
- [ ] `.npmrc` → `legacy-peer-deps=true`
- [ ] Cài SDK → screens **3.27.0** + safe-area → navigation → webrtc/callkeep/incall/async-storage
- [ ] `react-native-callkeep` = **4.3.16** (không 4.3.0)
- [ ] `App.js` → `<AppNavigator />` hoặc `initialConfig` + `skipLoginScreen`
- [ ] Android: `compileSdk` / `targetSdk` = **33**
- [ ] Android: permissions trong `AndroidManifest.xml`
- [ ] Android: `localbroadcastmanager` trong `app/build.gradle`
- [ ] `gradle.properties`: `android.suppressUnsupportedCompileSdk=33`
- [ ] `npm start --reset-cache` + `npm run android`
- [ ] Test: đăng ký SIP, gọi ra, có âm thanh, máy test reach được PBX WebSocket

---

## 8. Khác biệt với dev trong monorepo `viettelStore`

| | Consumer (`.tgz`) | Dev monorepo (`file:./libs/...`) |
|--|-------------------|----------------------------------|
| Metro config | Không cần đặc biệt | Cần `watchFolders`, `blockList` libs node_modules |
| `postinstall` sdk:build | Không (dùng dist có sẵn trong tgz) | Root `postinstall` → `sdk:build` |
| `overrides` react/rn | Tùy chọn | `viettelStore` có trong `package.json` |

---

## 9. iOS (chưa test trên VoipConsumerApp)

```bash
cd ios && pod install && cd ..
npm run ios
```

`Info.plist`:

```xml
<key>NSMicrophoneUsageDescription</key>
<string>Cần quyền microphone để thực hiện cuộc gọi</string>
```

---

*Tài liệu cập nhật: 2026-06-05 — dựa trên setup VoipConsumerApp thành công trên Windows, RN 0.70.0, Android.*
