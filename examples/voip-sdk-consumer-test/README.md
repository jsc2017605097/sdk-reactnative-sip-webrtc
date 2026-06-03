# voip-sdk-consumer-test

App mẫu để kiểm tra cài `react-native-voip-sdk` từ tarball hoặc `file:` path.

## Tạo project (một lần)

Từ thư mục gốc repo:

```powershell
npx @react-native-community/cli@9.3.2 init VoipSdkConsumerTest --version 0.70.0 --directory examples/voip-sdk-consumer-test --skip-install
```

Nếu thư mục đã có `App.js` / `package.json` mẫu bên dưới, ghi đè `App.js` sau khi init.

## Cài SDK + peer deps

```powershell
cd examples/voip-sdk-consumer-test

# Từ tarball (sau npm run sdk:pack ở repo root)
npm install ../../libs/react-native-voip-sdk/react-native-voip-sdk-1.0.0.tgz

# Hoặc link dev
# npm install file:../../libs/react-native-voip-sdk

npm install react@18.1.0 react-native@0.70.0 ^
  react-native-webrtc@118.0.0 react-native-callkeep@4.3.0 ^
  react-native-incall-manager@4.2.0 ^
  @react-native-async-storage/async-storage@1.21.0 ^
  @react-navigation/native@6.1.0 @react-navigation/native-stack@6.9.0 ^
  @react-navigation/bottom-tabs@6.5.0 react-native-screens@3.27.0 ^
  react-native-safe-area-context@4.8.0

cd ios; pod install; cd ..
```

## Android permissions

Thêm vào `android/app/src/main/AndroidManifest.xml` (giống app `viettelStore`):

- `INTERNET`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK`

## Chạy

```powershell
npm run android
```

## Tiêu chí pass

- Metro resolve `node_modules/react-native-voip-sdk/dist/`
- App hiển thị Danh bạ / Quay số
- Gọi đi qua PBX test (cấu hình trong `App.js`)
