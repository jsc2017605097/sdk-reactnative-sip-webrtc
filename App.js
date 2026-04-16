/**
 * ViettelStore - VoIP/SIP Calling App
 * Sử dụng react-native-sip-webrtc SDK với Full UI
 *
 * Giữ App đơn giản nhất để debug ổn định:
 * - KHÔNG động vào DevSettings
 * - KHÔNG chặn LogBox trong dev (để thấy lỗi đỏ nếu có)
 */

import React from 'react';
import { AppNavigator } from 'react-native-sip-webrtc';

const App = () => {
  return <AppNavigator />;
};

export default App;
