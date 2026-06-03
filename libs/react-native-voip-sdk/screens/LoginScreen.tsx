import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {StorageService} from '../services/StorageService';
import {SipService} from '../services/SipService';
import {PBXConfig} from '../types';

interface LoginScreenProps {
  navigation: any;
  onLoginSuccess: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  navigation,
  onLoginSuccess,
}) => {
  const [serverIp, setServerIp] = useState('');
  const [extension, setExtension] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    checkSavedConfig();
  }, []);

  const checkSavedConfig = async () => {
    try {
      const config = await StorageService.getPBXConfig();
      if (config) {
        setServerIp(config.serverIp);
        setExtension(config.extension);
        // Không tự động điền password vì lý do bảo mật
      }
    } catch (error) {
      console.error('Error checking saved config:', error);
    } finally {
      setChecking(false);
    }
  };

  const handleLogin = async () => {
    if (!serverIp.trim() || !extension.trim() || !password.trim()) {
      Alert.alert('Lỗi', 'Vui lòng điền đầy đủ thông tin');
      return;
    }

    setLoading(true);
    try {
      const config: PBXConfig = {
        serverIp: serverIp.trim(),
        extension: extension.trim(),
        password: password.trim(),
      };

      // Lưu config
      await StorageService.savePBXConfig(config);

      // Khởi động SIP service
      const sipService = SipService.getInstance();
      await sipService.start(config);

      Alert.alert('Thành công', 'Đăng nhập thành công!', [
        {
          text: 'OK',
          onPress: () => {
            onLoginSuccess();
            navigation.replace('Main');
          },
        },
      ]);
    } catch (error: any) {
      console.error('Login error:', error);
      Alert.alert(
        'Lỗi đăng nhập',
        error.message || 'Không thể kết nối đến PBX. Vui lòng kiểm tra lại thông tin.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Đăng nhập PBX</Text>
        <Text style={styles.subtitle}>
          Nhập domain PBX, extension và mật khẩu
        </Text>
      </View>

      <View style={styles.form}>
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Domain PBX</Text>
          <TextInput
            style={styles.input}
            placeholder="vts.telehub.com.vn"
            placeholderTextColor="#999"
            value={serverIp}
            onChangeText={setServerIp}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="default"
          />
          <Text style={styles.hint}>
            Chỉ cần domain. App kết nối WSS cổng 4443, path /. Asterisk nội bộ: nhập đủ
            ví dụ 172.16.2.245:8089/ws
          </Text>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Extension</Text>
          <TextInput
            style={styles.input}
            placeholder="1001"
            placeholderTextColor="#999"
            value={extension}
            onChangeText={setExtension}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="number-pad"
          />
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            placeholderTextColor="#999"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.buttonText}>Đăng nhập</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    padding: 20,
    justifyContent: 'center',
  },
  header: {
    marginBottom: 40,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFF',
    borderRadius: 8,
    padding: 15,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#DDD',
    color: '#333',
  },
  hint: {
    marginTop: 8,
    fontSize: 12,
    color: '#888',
    lineHeight: 18,
  },
  button: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
});


