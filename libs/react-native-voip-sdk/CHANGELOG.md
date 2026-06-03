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
