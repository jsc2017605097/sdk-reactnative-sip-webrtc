/**
 * WebRTC (react-native-webrtc) dùng native sync hook — không hoạt động khi bật Remote JS Debugging (Chrome).
 */
export function upgradeWebRtcDebugError(err: unknown): Error {
  const raw = err instanceof Error ? err : new Error(String(err));
  const msg = raw.message || '';

  if (/synchronous methods on native modules is not supported in Chrome/i.test(msg)) {
    return new Error(
      'WebRTC không chạy khi bật Remote JS Debugging (Debug trong Chrome). ' +
        'Trên máy/emulator: Ctrl+M (hoặc lắc máy) → Stop Remote Debugging / tắt "Debug". ' +
        'Xem log: npx react-native log-android hoặc Flipper.',
    );
  }

  return raw;
}
