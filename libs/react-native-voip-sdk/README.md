# react-native-voip-sdk

> 📞 Professional React Native VoIP/SIP SDK with WebRTC - Complete solution for SIP calling in React Native

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

---

## 📋 Mục lục

- [Tính năng](#-tính-năng)
- [Yêu cầu](#-yêu-cầu)
- [Cài đặt](#-cài-đặt)
- [Quick Start](#-quick-start)
- [Cách sử dụng](#-cách-sử-dụng)
- [API Reference](#-api-reference)
- [Cấu hình](#-cấu-hình)
- [Ví dụ](#-ví-dụ)
- [Troubleshooting](#-troubleshooting)
- [Lưu ý quan trọng](#️-lưu-ý-quan-trọng)
- [License](#-license)

---

## Cài đặt (consumer)

1. Cài peer dependencies (xem [docs/version-matrix.md](../../docs/version-matrix.md))
2. Cài SDK:

```bash
npm install ./react-native-voip-sdk-1.0.0.tgz
# hoặc: npm install file:../path/to/libs/react-native-voip-sdk
```

3. iOS: `cd ios && pod install`
4. Android: thêm permissions (INTERNET, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, …) — tham khảo `android/app/src/main/AndroidManifest.xml` của app mẫu

**Lưu ý:** Sau khi cài SDK từ source, chạy `npm run build` trong thư mục package (hoặc dùng bản `.tgz` đã build sẵn).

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

---

## ✨ Tính năng

- ✅ **VoIP/SIP Calling** - Cuộc gọi SIP qua WebSocket
- ✅ **WebRTC Audio** - Chất lượng âm thanh cao
- ✅ **Native UI** - CallKit (iOS) / ConnectionService (Android)
- ✅ **Full Screens** - Login, Contacts, Keypad, Call screens
- ✅ **TypeScript** - Type-safe API
- ✅ **Customizable** - Dùng full UI hoặc chỉ services
- ✅ **Production Ready** - Đã tối ưu và ổn định

---

## 📱 Yêu cầu

### **🔧 Development Environment**

Trước khi cài đặt SDK, đảm bảo máy bạn đã cài đủ các tools sau:

#### **Common (Bắt buộc cho cả iOS & Android)**

| Tool | Version | Check Command | Download |
|------|---------|---------------|----------|
| **Node.js** | ≥ 18.0.0 | `node --version` | [nodejs.org](https://nodejs.org/) |
| **npm** | ≥ 9.0.0 | `npm --version` | Đi kèm Node.js |
| **Watchman** | Latest | `watchman --version` | [facebook.github.io/watchman](https://facebook.github.io/watchman/) |
| **React Native CLI** | Latest | `npx react-native --version` | Auto-installed |

#### **Android Development**

| Tool | Version | Check Command | Download |
|------|---------|---------------|----------|
| **JDK** | 17 (recommended) | `java -version` | [Oracle JDK](https://www.oracle.com/java/technologies/downloads/) |
| **Android Studio** | Latest | - | [developer.android.com](https://developer.android.com/studio) |
| **Android SDK** | API 33+ | Android Studio → SDK Manager | - |
| **Android Build Tools** | 33.0.0+ | Android Studio → SDK Manager | - |
| **Android NDK** | Latest | Android Studio → SDK Manager | - |

**Environment Variables (Android):**
```bash
# Windows (System Environment Variables)
ANDROID_HOME=C:\Users\YourName\AppData\Local\Android\Sdk
Path=%ANDROID_HOME%\platform-tools
Path=%ANDROID_HOME%\tools

# macOS/Linux (~/.bashrc or ~/.zshrc)
export ANDROID_HOME=$HOME/Library/Android/sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools
export PATH=$PATH:$ANDROID_HOME/tools
```

#### **iOS Development (macOS only)**

| Tool | Version | Check Command | Download |
|------|---------|---------------|----------|
| **Xcode** | ≥ 14.0 | `xcodebuild -version` | Mac App Store |
| **Xcode Command Line Tools** | Latest | `xcode-select --version` | `xcode-select --install` |
| **CocoaPods** | ≥ 1.12.0 | `pod --version` | `sudo gem install cocoapods` |
| **Ruby** | ≥ 2.7.0 | `ruby --version` | macOS default |

---

### **📦 Platform Requirements**

| Platform | Version | Status |
|----------|---------|--------|
| **React Native** | ≥ 0.70.0 | ✅ Required |
| **React** | ≥ 18.0.0 | ✅ Required |
| **iOS Deployment Target** | ≥ 12.0 | ✅ Supported |
| **Android Min SDK** | ≥ 24 (Android 7.0) | ✅ Supported |
| **Android Target SDK** | 33 (Android 13) | ✅ Recommended |

### **📦 Peer Dependencies**

SDK này sử dụng **peerDependencies** (cần cài riêng):

| Package | Version | Type | Purpose |
|---------|---------|------|---------|
| `react-native-webrtc` | ^118.0.0 | Native | WebRTC engine (C++) |
| `react-native-callkeep` | ^4.3.0 | Native | CallKit/ConnectionService |
| `react-native-incall-manager` | ^4.2.0 | Native | Audio management |
| `@react-native-async-storage/async-storage` | ^1.21.0 | Native | Local storage |
| `@react-navigation/native` | ^6.1.0 | JS | Navigation framework |
| `@react-navigation/native-stack` | ^6.9.0 | JS | Stack navigator |
| `@react-navigation/bottom-tabs` | ^6.5.0 | JS | Tab navigator |
| `react-native-screens` | ^3.31.0 | Native | Native screens |
| `react-native-safe-area-context` | ^4.8.0 | Native | Safe area handling |

**⚠️ Tại sao phải cài riêng?**
- ✅ Tránh conflict versions
- ✅ User kiểm soát được dependencies
- ✅ Giảm kích thước package
- ✅ Cho phép customize versions

---

## 🚀 Cài đặt

### **✅ Prerequisites Check**

Trước khi cài đặt, verify môi trường:

```bash
# Check Node.js
node --version  # Should be >= 18.0.0

# Check npm
npm --version   # Should be >= 9.0.0

# Check React Native CLI
npx react-native --version

# Android only: Check Java
java -version   # Should be JDK 17

# iOS only: Check CocoaPods
pod --version   # Should be >= 1.12.0
```

---

### **Bước 1: Cài đặt SDK**

```bash
# Từ NPM (recommended)
npm install react-native-sip-webrtc

# Hoặc từ Git
npm install git+https://github.com/your-username/react-native-sip-webrtc.git

# Hoặc từ local (development)
npm install file:/path/to/react-native-sip-webrtc
```

---

### **Bước 2: Cài đặt Peer Dependencies**

**Option A: Cài từng package (recommended - kiểm soát versions)**

```bash
npm install \
  react-native-webrtc@^118.0.0 \
  react-native-callkeep@^4.3.0 \
  react-native-incall-manager@^4.2.0 \
  @react-native-async-storage/async-storage@^1.21.0 \
  @react-navigation/native@^6.1.0 \
  @react-navigation/native-stack@^6.9.0 \
  @react-navigation/bottom-tabs@^6.5.0 \
  react-native-screens@^3.31.0 \
  react-native-safe-area-context@^4.8.0
```

**Option B: Cài tất cả trong 1 lệnh (quick setup)**

```bash
npm install react-native-sip-webrtc react-native-webrtc react-native-callkeep react-native-incall-manager @react-native-async-storage/async-storage @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs react-native-screens react-native-safe-area-context
```

**⚠️ Note:** Nếu project đã có một số dependencies (ví dụ `@react-navigation/native`), skip chúng để tránh conflict.

### **Bước 3: Link Native Modules**

#### **iOS**

```bash
cd ios
pod install
cd ..
```

#### **Android**

Native modules sẽ tự động link. Không cần thêm bước nào.

### **Bước 4: Cấu hình Permissions**

#### **iOS - `ios/YourApp/Info.plist`**

```xml
<key>NSMicrophoneUsageDescription</key>
<string>Cần quyền microphone để thực hiện cuộc gọi</string>
<key>NSCameraUsageDescription</key>
<string>Cần quyền camera cho video call</string>
```

#### **Android - `android/app/src/main/AndroidManifest.xml`**

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.READ_PHONE_STATE" />
<uses-permission android:name="android.permission.CALL_PHONE" />
```

---

## ⚡ Quick Start

### **Cách 1: Sử dụng Full UI (Nhanh nhất)**

```typescript
// App.tsx
import React from 'react';
import { AppNavigator } from 'react-native-sip-webrtc';

export default function App() {
  return <AppNavigator />;
}
```

**Chạy app:**

```bash
# Android
npx react-native run-android

# iOS
npx react-native run-ios
```

**Xong!** App có đầy đủ UI: Login → Contacts → Keypad → Call 🎉

---

## 📖 Cách sử dụng

### **Option A: Full UI Stack**

SDK cung cấp sẵn toàn bộ UI flow:

```typescript
import { AppNavigator } from 'react-native-sip-webrtc';

// AppNavigator bao gồm:
// - LoginScreen (đăng nhập SIP)
// - ContactsScreen (danh bạ)
// - KeypadScreen (quay số)
// - CallScreen (màn hình cuộc gọi)
```

### **Option B: Tích hợp vào Navigation có sẵn**

```typescript
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { 
  LoginScreen, 
  ContactsScreen, 
  KeypadScreen,
  CallScreen 
} from 'react-native-sip-webrtc';

// Import screens của bạn
import HomeScreen from './screens/HomeScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Home" component={HomeScreen} />
        
        {/* SDK Screens */}
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Contacts" component={ContactsScreen} />
        <Stack.Screen name="Keypad" component={KeypadScreen} />
        <Stack.Screen 
          name="Call" 
          component={CallScreen}
          options={{ presentation: 'modal' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
```

### **Option C: Chỉ dùng Services (Custom UI)**

```typescript
import React, { useEffect, useState } from 'react';
import { View, Button, Text } from 'react-native';
import { SipService, StorageService } from 'react-native-sip-webrtc';
import type { PBXConfig, CallInfo } from 'react-native-sip-webrtc';

export default function App() {
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const sipService = SipService.getInstance();

  useEffect(() => {
    // Khởi tạo SIP
    initSip();
    
    // Lắng nghe sự kiện
    sipService.onCallStateChange('main', (info) => {
      setCallInfo(info);
      console.log('Call state:', info.state);
    });
    
    return () => {
      sipService.removeCallStateListener('main');
      sipService.stop();
    };
  }, []);

  const initSip = async () => {
    const config: PBXConfig = {
      serverIp: 'sip.example.com',
      extension: '1001',
      password: 'your-password'
    };
    
    await StorageService.savePBXConfig(config);
    await sipService.start(config);
  };

  const handleCall = async () => {
    await sipService.makeCall('1002');
  };

  const handleHangup = async () => {
    await sipService.hangupCall();
  };

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
      <Text>Call State: {callInfo?.state || 'idle'}</Text>
      <Text>Remote: {callInfo?.remoteNumber || 'N/A'}</Text>
      
      <Button title="Call 1002" onPress={handleCall} />
      <Button title="Hang Up" onPress={handleHangup} />
    </View>
  );
}
```

---

## 🔧 API Reference

### **Components**

#### `AppNavigator`
Navigation stack hoàn chỉnh với login & call flow.

```typescript
import { AppNavigator } from 'react-native-sip-webrtc';
<AppNavigator />
```

#### `LoginScreen`
Màn hình đăng nhập SIP.

```typescript
import { LoginScreen } from 'react-native-sip-webrtc';

<LoginScreen 
  onLoginSuccess={() => console.log('Logged in!')}
/>
```

**Props:**
- `onLoginSuccess?: () => void` - Callback khi đăng nhập thành công

#### `ContactsScreen`
Danh bạ extensions.

```typescript
import { ContactsScreen } from 'react-native-sip-webrtc';
<ContactsScreen />
```

#### `KeypadScreen`
Bàn phím số để quay số.

```typescript
import { KeypadScreen } from 'react-native-sip-webrtc';
<KeypadScreen />
```

#### `CallScreen`
Màn hình cuộc gọi với controls (mute, speaker, hangup).

```typescript
import { CallScreen } from 'react-native-sip-webrtc';
<CallScreen />
```

---

### **Services**

#### `SipService`

Service quản lý SIP connection và cuộc gọi.

**Methods:**

```typescript
import { SipService } from 'react-native-sip-webrtc';

const sipService = SipService.getInstance();

// Kết nối
await sipService.start(config: PBXConfig): Promise<void>

// Ngắt kết nối
await sipService.stop(): Promise<void>

// Gọi điện
await sipService.makeCall(number: string): Promise<void>

// Kết thúc cuộc gọi
await sipService.hangupCall(callId?: string): Promise<void>

// Trả lời cuộc gọi
await sipService.answerCall(callId?: string): Promise<void>

// Kiểm tra đã đăng ký
sipService.isRegistered(): boolean

// Lấy thông tin cuộc gọi hiện tại
sipService.getCurrentCall(): CallInfo | null

// Lắng nghe sự kiện
sipService.onCallStateChange(
  listenerId: string,
  callback: (callInfo: CallInfo) => void
): void

// Xóa listener
sipService.removeCallStateListener(listenerId: string): void

// Set navigation ref (cho auto navigate)
sipService.setNavigationRef(ref: any): void
```

**Events:**

```typescript
sipService.onCallStateChange('myListener', (callInfo) => {
  switch (callInfo.state) {
    case 'idle':
      console.log('Ready');
      break;
    case 'calling':
      console.log('Dialing...');
      break;
    case 'ringing':
      console.log('Ringing...');
      break;
    case 'connected':
      console.log('Connected!');
      break;
    case 'ended':
      console.log('Call ended');
      break;
    case 'failed':
      console.log('Call failed:', callInfo.errorMessage);
      break;
  }
});
```

---

#### `StorageService`

Service quản lý lưu trữ local.

```typescript
import { StorageService } from 'react-native-sip-webrtc';

// Lưu config
await StorageService.savePBXConfig(config: PBXConfig): Promise<void>

// Lấy config
const config = await StorageService.getPBXConfig(): Promise<PBXConfig | null>

// Lưu extensions
await StorageService.saveExtensions(extensions: Extension[]): Promise<void>

// Lấy extensions
const extensions = await StorageService.getExtensions(): Promise<Extension[]>

// Xóa tất cả
await StorageService.clearAll(): Promise<void>
```

---

### **Types**

```typescript
interface PBXConfig {
  serverIp: string;      // SIP server (e.g., 'sip.example.com')
  extension: string;     // Extension number (e.g., '1001')
  password: string;      // SIP password
}

interface Extension {
  id: string;
  number: string;
  name?: string;
}

type CallState = 
  | 'idle'       // Không có cuộc gọi
  | 'calling'    // Đang gọi đi
  | 'ringing'    // Đang đổ chuông
  | 'connected'  // Đang trong cuộc gọi
  | 'ended'      // Cuộc gọi kết thúc
  | 'failed';    // Cuộc gọi thất bại

interface CallInfo {
  callId: string;
  remoteNumber: string;
  state: CallState;
  direction: 'incoming' | 'outgoing';
  startTime?: Date;
  errorMessage?: string;
}
```

---

## 🎯 Cấu hình

### **SIP Server Configuration**

```typescript
const config: PBXConfig = {
  serverIp: 'sip.example.com',  // WebSocket SIP server
  extension: '1001',             // Your extension
  password: 'your-password'      // SIP password
};
```

**⚠️ Lưu ý:** Server phải hỗ trợ WebSocket (wss://) trên port 8443 (hoặc custom port).

### **WebRTC STUN Server**

SDK sử dụng STUN server mặc định: `stun:ice.telehub.vn:3478`

Để thay đổi, chỉnh sửa trong `services/WebSocketSipService.ts`:

```typescript
this.pc = new RTCPeerConnection({
  iceServers: [
    { urls: 'stun:your-stun-server.com:3478' }
  ]
});
```

---

## 💡 Ví dụ

### **Ví dụ 1: App VoIP đơn giản**

```typescript
import React from 'react';
import { AppNavigator } from 'react-native-sip-webrtc';

export default function App() {
  return <AppNavigator />;
}
```

### **Ví dụ 2: Custom UI với state management**

```typescript
import React, { useEffect, useState } from 'react';
import { View, Button, Text, TextInput } from 'react-native';
import { SipService } from 'react-native-sip-webrtc';
import type { CallInfo, PBXConfig } from 'react-native-sip-webrtc';

export default function CustomVoIPApp() {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const [isRegistered, setIsRegistered] = useState(false);
  
  const sipService = SipService.getInstance();

  useEffect(() => {
    setupSip();
    
    sipService.onCallStateChange('app', (info) => {
      setCallInfo(info);
    });
    
    return () => {
      sipService.removeCallStateListener('app');
    };
  }, []);

  const setupSip = async () => {
    const config: PBXConfig = {
      serverIp: 'sip.example.com',
      extension: '1001',
      password: 'pass123'
    };
    
    try {
      await sipService.start(config);
      setIsRegistered(true);
    } catch (error) {
      console.error('Failed to connect:', error);
    }
  };

  const makeCall = async () => {
    if (!phoneNumber) return;
    await sipService.makeCall(phoneNumber);
  };

  return (
    <View style={{ padding: 20 }}>
      <Text>Status: {isRegistered ? '✅ Connected' : '❌ Disconnected'}</Text>
      
      {callInfo && (
        <Text>Call: {callInfo.remoteNumber} - {callInfo.state}</Text>
      )}
      
      <TextInput
        placeholder="Phone number"
        value={phoneNumber}
        onChangeText={setPhoneNumber}
        keyboardType="phone-pad"
      />
      
      <Button title="Call" onPress={makeCall} />
      
      {callInfo && callInfo.state !== 'idle' && (
        <Button 
          title="Hang Up" 
          onPress={() => sipService.hangupCall()}
        />
      )}
    </View>
  );
}
```

### **Ví dụ 3: Handle incoming calls**

```typescript
useEffect(() => {
  sipService.onCallStateChange('incoming', (info) => {
    if (info.state === 'ringing' && info.direction === 'incoming') {
      Alert.alert(
        'Cuộc gọi đến',
        `Từ: ${info.remoteNumber}`,
        [
          {
            text: 'Từ chối',
            onPress: () => sipService.hangupCall()
          },
          {
            text: 'Trả lời',
            onPress: () => sipService.answerCall()
          }
        ]
      );
    }
  });
}, []);
```

---

## 🐛 Troubleshooting

### **Lỗi: Module not found**

```bash
# Clear cache
npx react-native start --reset-cache

# Reinstall
rm -rf node_modules
npm install
```

### **Lỗi: Native module không work**

**iOS:**
```bash
cd ios
pod deintegrate
pod install
cd ..
npx react-native run-ios
```

**Android:**
```bash
cd android
./gradlew clean
cd ..
npx react-native run-android
```

### **Lỗi: TypeScript errors**

Thêm vào `tsconfig.json`:

```json
{
  "compilerOptions": {
    "skipLibCheck": true,
    "moduleResolution": "node"
  }
}
```

### **Lỗi: WebSocket connection failed**

- ✅ Kiểm tra SIP server có hỗ trợ WebSocket (wss://)
- ✅ Kiểm tra port (mặc định: 8443)
- ✅ Kiểm tra firewall/network
- ✅ Thử với IP thay vì domain

### **Lỗi: No audio trong cuộc gọi**

- ✅ Kiểm tra microphone permission đã granted
- ✅ Kiểm tra STUN server hoạt động
- ✅ Kiểm tra network cho phép UDP traffic
- ✅ Test với headphones/speaker

### **Lỗi: Build failed trên Android**

```bash
# Clean & rebuild
cd android
./gradlew clean
./gradlew assembleDebug --stacktrace
```

---

## ⚠️ Lưu ý quan trọng

### **🔒 Security**

- ❌ **KHÔNG commit** SIP passwords vào Git
- ✅ **SỬ DỤNG** environment variables cho sensitive data
- ✅ **BẬT** SSL/TLS (wss://) cho production

### **📱 Platform Specific**

#### **iOS**
- CallKit tự động hiển thị trong lock screen
- Yêu cầu PushKit cho incoming calls khi app killed
- Background restrictions: iOS có thể kill WebSocket sau 30s

#### **Android**
- ConnectionService hiển thị native call UI
- Foreground service cần để giữ connection
- Battery optimization có thể ảnh hưởng background calls

### **🌐 Network**

- WebSocket connection yêu cầu internet ổn định
- Poor network → audio quality giảm
- Firewall phải cho phép WebSocket & UDP (STUN/TURN)

### **🎤 Audio**

- App cần microphone permission
- Test audio với headphones trước
- Echo cancellation tự động xử lý bởi native modules

### **⚡ Performance**

- Chỉ nên có 1 SipService instance (Singleton)
- Cleanup listeners khi unmount components
- Disconnect khi app vào background (optional)

---

## 📄 License

MIT License

Copyright (c) 2024 [Your Name]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## 🤝 Contributing

Contributions, issues và feature requests được hoan nghênh!

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 👨‍💻 Author

**Your Name**
- Email: your.email@example.com
- GitHub: [@your-username](https://github.com/your-username)

---

## 📞 Support

Nếu bạn gặp vấn đề hoặc có câu hỏi:

- 📧 Email: your.email@example.com
- 🐛 Issues: [GitHub Issues](https://github.com/your-username/react-native-sip-webrtc/issues)
- 📖 Docs: [Documentation](https://your-docs-url.com)

---

## 🙏 Acknowledgments

- [react-native-webrtc](https://github.com/react-native-webrtc/react-native-webrtc)
- [react-native-callkeep](https://github.com/react-native-webrtc/react-native-callkeep)
- [React Navigation](https://reactnavigation.org/)

---

**⭐ Nếu SDK này hữu ích, hãy cho một star trên GitHub!**
