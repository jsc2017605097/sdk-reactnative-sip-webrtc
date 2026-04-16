import AsyncStorage from '@react-native-async-storage/async-storage';
import {PBXConfig, Extension} from '../types';

const STORAGE_KEYS = {
  PBX_CONFIG: '@pbx_config',
  EXTENSIONS: '@extensions',
};

export class StorageService {
  static async savePBXConfig(config: PBXConfig): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.PBX_CONFIG, JSON.stringify(config));
    } catch (error) {
      console.error('Error saving PBX config:', error);
      throw error;
    }
  }

  static async getPBXConfig(): Promise<PBXConfig | null> {
    try {
      const config = await AsyncStorage.getItem(STORAGE_KEYS.PBX_CONFIG);
      return config ? JSON.parse(config) : null;
    } catch (error) {
      console.error('Error getting PBX config:', error);
      return null;
    }
  }

  static async saveExtensions(extensions: Extension[]): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.EXTENSIONS, JSON.stringify(extensions));
    } catch (error) {
      console.error('Error saving extensions:', error);
      throw error;
    }
  }

  static async getExtensions(): Promise<Extension[]> {
    try {
      const extensions = await AsyncStorage.getItem(STORAGE_KEYS.EXTENSIONS);
      return extensions ? JSON.parse(extensions) : [];
    } catch (error) {
      console.error('Error getting extensions:', error);
      return [];
    }
  }

  static async clearAll(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.PBX_CONFIG,
        STORAGE_KEYS.EXTENSIONS,
      ]);
    } catch (error) {
      console.error('Error clearing storage:', error);
      throw error;
    }
  }
}


