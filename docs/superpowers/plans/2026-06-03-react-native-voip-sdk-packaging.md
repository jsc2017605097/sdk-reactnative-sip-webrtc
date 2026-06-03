# react-native-voip-sdk Packaging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đóng gói `libs/react-native-sip-webrtc` thành npm package `react-native-voip-sdk` (build `dist/`, peer deps chuẩn), thêm `initialConfig` API, và chứng minh bằng app `examples/voip-sdk-consumer-test` cài từ `.tgz`.

**Architecture:** Giữ SDK trong monorepo (`libs/react-native-voip-sdk`), transpile bằng `tsc` ra `dist/`, publish artifact qua `npm pack`. App gốc và example app là consumers — cài peer deps ở host, SDK chỉ ship JS + types.

**Tech Stack:** React Native 0.70.0, TypeScript (`tsc`), npm pack, Metro bundler

**Spec tham chiếu:** `docs/superpowers/specs/2026-06-03-react-native-voip-sdk-packaging-design.md`

---

## File map (tạo / sửa)

| File | Trách nhiệm |
|------|-------------|
| `libs/react-native-voip-sdk/` | Toàn bộ SDK (rename từ `react-native-sip-webrtc`) |
| `libs/react-native-voip-sdk/package.json` | name, main, types, peers, scripts build/pack |
| `libs/react-native-voip-sdk/tsconfig.json` | IDE + base compiler options |
| `libs/react-native-voip-sdk/tsconfig.build.json` | emit → `dist/` |
| `libs/react-native-voip-sdk/.gitignore` | ignore `dist/`, `*.tgz` |
| `libs/react-native-voip-sdk/navigation/AppNavigator.tsx` | props `initialConfig`, `skipLoginScreen` |
| `libs/react-native-voip-sdk/CHANGELOG.md` | scope 1.0.0 |
| `libs/react-native-voip-sdk/README.md` | hướng dẫn cài + API mới |
| `package.json` (root) | `file:./libs/react-native-voip-sdk` |
| `App.js` (root) | import `react-native-voip-sdk` |
| `docs/version-matrix.md` | bảng version đã test |
| `examples/voip-sdk-consumer-test/` | RN app test cài từ tarball |

---

## Task 1: Đổi tên thư mục SDK và cập nhật root consumer

**Files:**
- Rename: `libs/react-native-sip-webrtc` → `libs/react-native-voip-sdk`
- Modify: `package.json` (root)
- Modify: `App.js` (root)
- Modify: `package-lock.json` (root) — regenerate sau rename

- [ ] **Step 1: Rename thư mục**

```powershell
cd c:\Users\cuongnd\source\viettelStore
git mv libs/react-native-sip-webrtc libs/react-native-voip-sdk
```

- [ ] **Step 2: Sửa root `package.json`**

Trong `dependencies`, thay:

```json
"react-native-sip-webrtc": "file:./libs/react-native-sip-webrtc"
```

bằng:

```json
"react-native-voip-sdk": "file:./libs/react-native-voip-sdk"
```

- [ ] **Step 3: Sửa `App.js`**

```javascript
import { AppNavigator } from 'react-native-voip-sdk';
```

- [ ] **Step 4: Cài lại deps root**

```powershell
npm install
```

Expected: `node_modules/react-native-voip-sdk` trỏ tới `libs/react-native-voip-sdk`.

- [ ] **Step 5: Commit**

```powershell
git add libs/react-native-voip-sdk package.json package-lock.json App.js
git commit -m "refactor: rename sip-webrtc lib to react-native-voip-sdk"
```

---

## Task 2: Cấu hình `package.json` SDK (metadata + peer deps)

**Files:**
- Modify: `libs/react-native-voip-sdk/package.json`

- [ ] **Step 1: Thay toàn bộ nội dung `package.json` SDK**

```json
{
  "name": "react-native-voip-sdk",
  "version": "1.0.0",
  "description": "React Native VoIP/SIP SDK with WebRTC — UI + services for Asterisk PBX",
  "main": "dist/src/index.js",
  "types": "dist/src/index.d.ts",
  "files": [
    "dist",
    "README.md",
    "CHANGELOG.md"
  ],
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "prepack": "npm run build",
    "pack": "npm pack"
  },
  "keywords": ["react-native", "voip", "sip", "webrtc", "sdk", "asterisk"],
  "license": "MIT",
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
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "@types/react": "^18.1.0",
    "@types/react-native": "^0.70.0"
  },
  "engines": {
    "node": ">=18"
  }
}
```

- [ ] **Step 2: Xóa scripts không dùng** (`android`, `ios`, `sdk:link`, …) nếu còn sót sau khi merge.

- [ ] **Step 3: Commit**

```powershell
git add libs/react-native-voip-sdk/package.json
git commit -m "chore(sdk): configure package.json for react-native-voip-sdk 1.0.0"
```

---

## Task 3: TypeScript build pipeline

**Files:**
- Create: `libs/react-native-voip-sdk/tsconfig.json`
- Create: `libs/react-native-voip-sdk/tsconfig.build.json`
- Create: `libs/react-native-voip-sdk/.gitignore`

- [ ] **Step 1: Tạo `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "esnext",
    "module": "commonjs",
    "lib": ["esnext"],
    "jsx": "react-native",
    "strict": false,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "moduleResolution": "node",
    "resolveJsonModule": true,
    "noEmit": true,
    "baseUrl": "."
  },
  "include": [
    "src/**/*.ts",
    "src/**/*.tsx",
    "navigation/**/*.ts",
    "navigation/**/*.tsx",
    "screens/**/*.ts",
    "screens/**/*.tsx",
    "services/**/*.ts",
    "types/**/*.ts",
    "config/**/*.ts",
    "utils/**/*.ts"
  ],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 2: Tạo `tsconfig.build.json`**

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "noEmit": false,
    "declaration": true,
    "declarationMap": true,
    "outDir": "dist",
    "rootDir": "."
  },
  "exclude": ["node_modules", "dist", "examples"]
}
```

- [ ] **Step 3: Tạo `.gitignore` trong SDK**

```
dist/
*.tgz
node_modules/
```

- [ ] **Step 4: Cài devDependencies SDK**

```powershell
cd libs/react-native-voip-sdk
npm install
```

- [ ] **Step 5: Chạy build**

```powershell
npm run build
```

Expected: thư mục `dist/` có ít nhất:
- `dist/src/index.js` + `index.d.ts`
- `dist/navigation/AppNavigator.js`
- `dist/services/*.js`

Nếu `tsc` báo lỗi import (ví dụ thiếu type), sửa `skipLibCheck: true` hoặc thêm `@types/*` tương ứng — **không** đổi logic runtime.

- [ ] **Step 6: Commit**

```powershell
git add libs/react-native-voip-sdk/tsconfig.json libs/react-native-voip-sdk/tsconfig.build.json libs/react-native-voip-sdk/.gitignore libs/react-native-voip-sdk/package-lock.json
git commit -m "build(sdk): add TypeScript compile pipeline to dist/"
```

---

## Task 4: `AppNavigator` — props `initialConfig` / `skipLoginScreen`

**Files:**
- Modify: `libs/react-native-voip-sdk/navigation/AppNavigator.tsx`

- [ ] **Step 1: Thêm import type và interface props**

Đầu file, sau imports hiện có:

```typescript
import {PBXConfig} from '../types';

export interface AppNavigatorProps {
  initialConfig?: PBXConfig;
  /** Khi true và có initialConfig: vào thẳng Main, không hiện Login */
  skipLoginScreen?: boolean;
}
```

- [ ] **Step 2: Đổi signature component**

Thay:

```typescript
export const AppNavigator = () => {
```

bằng:

```typescript
export const AppNavigator = ({
  initialConfig,
  skipLoginScreen = false,
}: AppNavigatorProps) => {
```

- [ ] **Step 3: Sửa `checkLoginStatus`**

Thay toàn bộ hàm `checkLoginStatus` bằng:

```typescript
  const checkLoginStatus = async () => {
    console.log('🔍 Checking login status...');
    try {
      if (initialConfig) {
        await StorageService.savePBXConfig(initialConfig);
        console.log('📦 Applied initialConfig from host app');
        setIsLoggedIn(skipLoginScreen);
        return;
      }

      const config = await StorageService.getPBXConfig();
      console.log('📦 Saved config:', config ? 'Found' : 'Not found');
      setIsLoggedIn(false);
    } catch (error) {
      console.error('❌ Error checking login status:', error);
      setIsLoggedIn(false);
    } finally {
      console.log('✅ Login check complete, isLoading = false');
      setIsLoading(false);
    }
  };
```

- [ ] **Step 4: Export type từ public entry**

Trong `libs/react-native-voip-sdk/src/index.ts`, thêm:

```typescript
export type {AppNavigatorProps} from '../navigation/AppNavigator';
```

- [ ] **Step 5: Rebuild SDK**

```powershell
cd libs/react-native-voip-sdk
npm run build
```

- [ ] **Step 6: Commit**

```powershell
git add libs/react-native-voip-sdk/navigation/AppNavigator.tsx libs/react-native-voip-sdk/src/index.ts
git commit -m "feat(sdk): add initialConfig and skipLoginScreen to AppNavigator"
```

---

## Task 5: Tài liệu bàn giao (README, CHANGELOG, version matrix)

**Files:**
- Create: `docs/version-matrix.md`
- Modify: `libs/react-native-voip-sdk/CHANGELOG.md`
- Modify: `libs/react-native-voip-sdk/README.md` (phần đầu + Quick Start — không cần rewrite 800 dòng cũ)

- [ ] **Step 1: Tạo `docs/version-matrix.md`**

```markdown
# Version matrix — react-native-voip-sdk 1.0.0

Đã kiểm thử trên app host `viettelStore` (RN 0.70.0).

| Package | Version đã test |
|---------|-----------------|
| react | 18.1.0 |
| react-native | 0.70.0 |
| react-native-webrtc | ^118.0.0 |
| react-native-callkeep | ^4.3.0 |
| react-native-incall-manager | ^4.2.0 |
| @react-native-async-storage/async-storage | ^1.21.0 |
| @react-navigation/native | ^6.1.0 |
| @react-navigation/native-stack | ^6.9.0 |
| @react-navigation/bottom-tabs | ^6.5.0 |
| react-native-screens | 3.27.0 |
| react-native-safe-area-context | ^4.8.0 |

**Lưu ý:** `react-native` peer bị khóa `<0.71` cho đến khi test thêm trên bản RN mới hơn.
```

- [ ] **Step 2: Tạo `CHANGELOG.md` trong SDK**

```markdown
# Changelog

## 1.0.0 — 2026-06-03

### Added
- Package `react-native-voip-sdk` (đổi tên từ react-native-sip-webrtc nội bộ)
- Build pipeline: TypeScript → `dist/` (JS + .d.ts)
- `AppNavigator` props: `initialConfig`, `skipLoginScreen`

### Scope hiện tại
- Gọi đi (outbound) qua Asterisk WebSocket
- UI: Login, Contacts, Keypad, Call

### Chưa có
- Inbound call, TURN, mute, VoipCallButton
```

- [ ] **Step 3: Cập nhật đầu `README.md` SDK**

Thay title `# react-native-sip-webrtc` → `# react-native-voip-sdk`.

Thêm section **Cài đặt (consumer)** ngay sau mục lục:

```markdown
## Cài đặt (consumer)

1. Cài peer dependencies (xem [docs/version-matrix.md](../../docs/version-matrix.md))
2. Cài SDK:

```bash
npm install ./react-native-voip-sdk-1.0.0.tgz
# hoặc: npm install file:../path/to/libs/react-native-voip-sdk
```

3. iOS: `cd ios && pod install`
4. Android: thêm permissions (INTERNET, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, …) — copy từ `examples/voip-sdk-consumer-test/android/app/src/main/AndroidManifest.xml`

## Quick Start (config từ host)

`AppNavigator` **đã có** `NavigationContainer` — không bọc thêm bên ngoài.

```tsx
import { AppNavigator } from 'react-native-voip-sdk';
import type { PBXConfig } from 'react-native-voip-sdk';

const config: PBXConfig = {
  serverIp: 'pbx.example.com:8089/ws',
  extension: '101',
  password: 'secret',
  useTls: true,
};

export default () => (
  <AppNavigator initialConfig={config} skipLoginScreen />
);
```
```

- [ ] **Step 4: Commit**

```powershell
git add docs/version-matrix.md libs/react-native-voip-sdk/CHANGELOG.md libs/react-native-voip-sdk/README.md
git commit -m "docs: add version matrix and voip-sdk integration guide"
```

---

## Task 6: `npm pack` và xác minh artifact

**Files:**
- Output: `libs/react-native-voip-sdk/react-native-voip-sdk-1.0.0.tgz`

- [ ] **Step 1: Pack**

```powershell
cd libs/react-native-voip-sdk
npm run pack
```

Expected: file `react-native-voip-sdk-1.0.0.tgz` (~ vài trăm KB, chứa `package/dist/`).

- [ ] **Step 2: Kiểm tra nội dung tarball**

```powershell
tar -tf react-native-voip-sdk-1.0.0.tgz | Select-String "dist/src/index"
```

Expected: có dòng `package/dist/src/index.js`.

- [ ] **Step 3: Ghi chú** — không commit file `.tgz` (đã gitignore trong SDK).

---

## Task 7: App mẫu `examples/voip-sdk-consumer-test`

**Files:**
- Create: `examples/voip-sdk-consumer-test/` (RN 0.70 scaffold + cấu hình tối thiểu)

**Chiến lược:** Scaffold RN 0.70, cài SDK từ `file:` hoặc `.tgz`, copy permissions Android từ app gốc, `App.js` dùng `initialConfig`.

- [ ] **Step 1: Scaffold (chạy từ repo root)**

```powershell
cd c:\Users\cuongnd\source\viettelStore
npx @react-native-community/cli@9.3.2 init VoipSdkConsumerTest --version 0.70.0 --directory examples/voip-sdk-consumer-test --skip-install
```

Nếu lệnh trên fail trên Windows, fallback: copy `android/`, `ios/`, `babel.config.js`, `metro.config.js`, `index.js` từ root vào `examples/voip-sdk-consumer-test/` và chỉnh `name` trong `app.json` → `voipSdkConsumerTest`.

- [ ] **Step 2: `package.json` của example — dependencies**

```json
{
  "name": "voip-sdk-consumer-test",
  "version": "0.0.1",
  "private": true,
  "dependencies": {
    "react": "18.1.0",
    "react-native": "0.70.0",
    "react-native-voip-sdk": "file:../../libs/react-native-voip-sdk",
    "@react-native-async-storage/async-storage": "^1.21.0",
    "@react-navigation/native": "^6.1.0",
    "@react-navigation/native-stack": "^6.9.0",
    "@react-navigation/bottom-tabs": "^6.5.0",
    "react-native-callkeep": "^4.3.0",
    "react-native-incall-manager": "^4.2.0",
    "react-native-safe-area-context": "^4.8.0",
    "react-native-screens": "3.27.0",
    "react-native-webrtc": "^118.0.0"
  }
}
```

- [ ] **Step 3: `App.js` example**

```javascript
import React from 'react';
import {AppNavigator} from 'react-native-voip-sdk';

// TODO: thay bằng PBX test thật của team
const config = {
  serverIp: '172.16.1.119:8089/ws',
  extension: '101',
  password: 'YOUR_PASSWORD',
  useTls: false,
};

const App = () => (
  <AppNavigator initialConfig={config} skipLoginScreen />
);

export default App;
```

- [ ] **Step 4: Android permissions**

Trong `examples/voip-sdk-consumer-test/android/app/src/main/AndroidManifest.xml`, đảm bảo có (copy từ `android/app/src/main/AndroidManifest.xml` app gốc):

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
```

- [ ] **Step 5: Cài deps + chạy Android**

```powershell
cd examples/voip-sdk-consumer-test
npm install
cd android
.\gradlew.bat assembleDebug
cd ..
npm run android
```

**Tiêu chí pass (manual):**
- Metro bundle không lỗi resolve `react-native-voip-sdk/dist/`
- App mở được màn Danh bạ / Quay số
- (Tùy PBX) gọi đi thành công

- [ ] **Step 6: Thử cài từ tarball (luồng bàn giao)**

```powershell
cd examples/voip-sdk-consumer-test
npm install ../../libs/react-native-voip-sdk/react-native-voip-sdk-1.0.0.tgz
npm install
npm run android
```

- [ ] **Step 7: Commit**

```powershell
git add examples/voip-sdk-consumer-test
git commit -m "test: add voip-sdk consumer example app"
```

---

## Task 8: Xác minh app gốc `viettelStore` vẫn chạy

**Files:**
- Verify: root app dùng `dist/` qua `file:` link

- [ ] **Step 1: Rebuild SDK**

```powershell
cd libs/react-native-voip-sdk
npm run build
```

- [ ] **Step 2: Reinstall root**

```powershell
cd c:\Users\cuongnd\source\viettelStore
npm install
```

- [ ] **Step 3: Chạy Android app gốc**

```powershell
npm run android
```

Expected: hành vi như trước rename (Login screen hoặc flow cũ nếu chưa truyền `initialConfig`).

- [ ] **Step 4: Commit nếu có fix phát sinh**

---

## Task 9: Script tiện ích pack từ root (optional)

**Files:**
- Modify: `package.json` (root) — thêm script

- [ ] **Step 1: Thêm scripts root**

```json
"sdk:build": "npm run build --prefix libs/react-native-voip-sdk",
"sdk:pack": "npm run pack --prefix libs/react-native-voip-sdk"
```

- [ ] **Step 2: Commit**

```powershell
git commit -m "chore: add sdk:build and sdk:pack scripts at repo root"
```

---

## Spec coverage checklist

| Spec § | Task |
|--------|------|
| §2 Kiến trúc libs/ + examples/ | Task 1, 7 |
| §3 Build tsc → dist/ | Task 3, 6 |
| §4 peerDependencies | Task 2 |
| §5 initialConfig API | Task 4 |
| §6 Phân phối .tgz/git/registry | Task 6 |
| §7 Test harness | Task 7 |
| §4.3 version-matrix | Task 5 |
| Checklist bàn giao README/CHANGELOG | Task 5 |

**Ngoài scope (không có task):** inbound, TURN, mute, VoipCallButton, tách repo, npm public.

---

## Rủi ro khi implement (đọc trước khi code)

1. **Metro resolve `dist/`:** Nếu host báo không tìm thấy module, kiểm tra `main` trong `package.json` SDK trỏ đúng `dist/src/index.js` và đã `npm run build` trước `npm install` file:.
2. **`file:` link không tự rebuild:** Sau sửa SDK source, luôn chạy `npm run build` trong `libs/react-native-voip-sdk` trước khi test.
3. **RN init trên Windows:** Có thể fail — dùng fallback copy template từ app gốc (Task 7 Step 1).
4. **`checkLoginStatus` hiện luôn `setIsLoggedIn(false)`** — Task 4 sửa rõ; khi không có `initialConfig`, giữ hành vi cũ (luôn Login).
