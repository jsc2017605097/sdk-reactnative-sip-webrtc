/**
 * Mẫu consumer — copy vào App.js sau khi react-native init.
 * Thay PBX config bằng server/extension/password thật.
 */
import React from 'react';
import {AppNavigator} from 'react-native-voip-sdk';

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
