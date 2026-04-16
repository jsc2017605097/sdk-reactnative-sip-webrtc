import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  TextInput,
} from 'react-native';
import {SipService} from '../services/SipService';

interface KeypadScreenProps {
  navigation: any;
}

export const KeypadScreen: React.FC<KeypadScreenProps> = ({navigation}) => {
  const [number, setNumber] = useState('');

  const handleNumberPress = (digit: string) => {
    setNumber(prev => prev + digit);
  };

  const handleDelete = () => {
    setNumber(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    setNumber('');
  };

  const handleCall = async () => {
    if (!number.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập số điện thoại');
      return;
    }

    try {
      const sipService = SipService.getInstance();
      if (!sipService.isRegistered()) {
        Alert.alert('Lỗi', 'Chưa kết nối đến PBX. Vui lòng đăng nhập lại.');
        return;
      }

      const callId = await sipService.makeCall(number.trim());
      navigation.navigate('Call', {
        callId,
        remoteNumber: number.trim(),
        remoteName: number.trim(),
      });
      setNumber('');
    } catch (error: any) {
      Alert.alert('Lỗi', error.message || 'Không thể thực hiện cuộc gọi');
    }
  };

  const KeypadButton = ({
    label,
    onPress,
    style,
  }: {
    label: string;
    onPress: () => void;
    style?: any;
  }) => (
    <TouchableOpacity style={[styles.keypadButton, style]} onPress={onPress}>
      <Text style={styles.keypadButtonText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.displayContainer}>
        <TextInput
          style={styles.display}
          value={number}
          editable={false}
          placeholder="Nhập số điện thoại"
          placeholderTextColor="#999"
        />
      </View>

      <View style={styles.keypadContainer}>
        <View style={styles.keypadRow}>
          <KeypadButton label="1" onPress={() => handleNumberPress('1')} />
          <KeypadButton label="2" onPress={() => handleNumberPress('2')} />
          <KeypadButton label="3" onPress={() => handleNumberPress('3')} />
        </View>

        <View style={styles.keypadRow}>
          <KeypadButton label="4" onPress={() => handleNumberPress('4')} />
          <KeypadButton label="5" onPress={() => handleNumberPress('5')} />
          <KeypadButton label="6" onPress={() => handleNumberPress('6')} />
        </View>

        <View style={styles.keypadRow}>
          <KeypadButton label="7" onPress={() => handleNumberPress('7')} />
          <KeypadButton label="8" onPress={() => handleNumberPress('8')} />
          <KeypadButton label="9" onPress={() => handleNumberPress('9')} />
        </View>

        <View style={styles.keypadRow}>
          <KeypadButton label="*" onPress={() => handleNumberPress('*')} />
          <KeypadButton label="0" onPress={() => handleNumberPress('0')} />
          <KeypadButton label="#" onPress={() => handleNumberPress('#')} />
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={handleDelete}
            onLongPress={handleClear}>
            <Text style={styles.actionButtonText}>Xóa</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.callButton]}
            onPress={handleCall}
            disabled={!number.trim()}>
            <Text style={styles.callButtonText}>📞</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  displayContainer: {
    backgroundColor: '#FFF',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#DDD',
  },
  display: {
    fontSize: 32,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
    minHeight: 50,
  },
  keypadContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  keypadButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  keypadButtonText: {
    fontSize: 28,
    fontWeight: '600',
    color: '#333',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 20,
  },
  actionButton: {
    width: 120,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  deleteButton: {
    backgroundColor: '#FF3B30',
  },
  callButton: {
    backgroundColor: '#34C759',
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  actionButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  callButtonText: {
    fontSize: 32,
  },
});


