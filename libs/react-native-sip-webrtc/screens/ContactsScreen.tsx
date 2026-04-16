import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
} from 'react-native';
import {StorageService} from '../services/StorageService';
import {SipService} from '../services/SipService';
import {Extension} from '../types';

interface ContactsScreenProps {
  navigation: any;
}

export const ContactsScreen: React.FC<ContactsScreenProps> = ({navigation}) => {
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [filteredExtensions, setFilteredExtensions] = useState<Extension[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadExtensions();
  }, []);

  useEffect(() => {
    filterExtensions();
  }, [searchQuery, extensions]);

  const loadExtensions = async () => {
    try {
      const savedExtensions = await StorageService.getExtensions();
      if (savedExtensions.length > 0) {
        setExtensions(savedExtensions);
      } else {
        // Nếu chưa có danh bạ, tạo danh sách mẫu
        // Trong thực tế, có thể lấy từ PBX API
        const sampleExtensions: Extension[] = [
          {id: '1', number: '1001', name: 'Extension 1001'},
          {id: '2', number: '1002', name: 'Extension 1002'},
          {id: '3', number: '1003', name: 'Extension 1003'},
          {id: '4', number: '1004', name: 'Extension 1004'},
        ];
        setExtensions(sampleExtensions);
        await StorageService.saveExtensions(sampleExtensions);
      }
    } catch (error) {
      console.error('Error loading extensions:', error);
    }
  };

  const filterExtensions = () => {
    if (!searchQuery.trim()) {
      setFilteredExtensions(extensions);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = extensions.filter(
      ext =>
        ext.number.toLowerCase().includes(query) ||
        (ext.name && ext.name.toLowerCase().includes(query)),
    );
    setFilteredExtensions(filtered);
  };

  const handleCallExtension = async (extension: Extension) => {
    try {
      const sipService = SipService.getInstance();
      if (!sipService.isRegistered()) {
        Alert.alert('Lỗi', 'Chưa kết nối đến PBX. Vui lòng đăng nhập lại.');
        return;
      }

      const callId = await sipService.makeCall(extension.number);
      navigation.navigate('Call', {
        callId,
        remoteNumber: extension.number,
        remoteName: extension.name || extension.number,
      });
    } catch (error: any) {
      Alert.alert('Lỗi', error.message || 'Không thể thực hiện cuộc gọi');
    }
  };

  const renderExtensionItem = ({item}: {item: Extension}) => (
    <TouchableOpacity
      style={styles.extensionItem}
      onPress={() => handleCallExtension(item)}>
      <View style={styles.extensionInfo}>
        <Text style={styles.extensionName}>
          {item.name || `Extension ${item.number}`}
        </Text>
        <Text style={styles.extensionNumber}>{item.number}</Text>
      </View>
      <View style={styles.callButton}>
        <Text style={styles.callButtonText}>📞</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm kiếm extension..."
          placeholderTextColor="#999"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <FlatList
        data={filteredExtensions}
        renderItem={renderExtensionItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Không tìm thấy extension nào</Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  searchContainer: {
    padding: 15,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#DDD',
  },
  searchInput: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  listContent: {
    padding: 10,
  },
  extensionItem: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  extensionInfo: {
    flex: 1,
  },
  extensionName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  extensionNumber: {
    fontSize: 14,
    color: '#666',
  },
  callButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  callButtonText: {
    fontSize: 20,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
  },
});


