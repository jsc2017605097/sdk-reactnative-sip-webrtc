import React, {useState, useEffect, useRef} from 'react';
import {Text} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {StorageService} from '../services/StorageService';
import {SipService} from '../services/SipService';
import {LoginScreen} from '../screens/LoginScreen';
import {ContactsScreen} from '../screens/ContactsScreen';
import {KeypadScreen} from '../screens/KeypadScreen';
import {CallScreen} from '../screens/CallScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const MainTabs = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#999',
        tabBarStyle: {
          backgroundColor: '#FFF',
          borderTopWidth: 1,
          borderTopColor: '#DDD',
        },
      }}>
      <Tab.Screen
        name="Contacts"
        component={ContactsScreen}
        options={{
          title: 'Danh bạ',
          tabBarLabel: 'Danh bạ',
          tabBarIcon: () => <Text>👥</Text>,
        }}
      />
      <Tab.Screen
        name="Keypad"
        component={KeypadScreen}
        options={{
          title: 'Quay số',
          tabBarLabel: 'Quay số',
          tabBarIcon: () => <Text>🔢</Text>,
        }}
      />
    </Tab.Navigator>
  );
};

export const AppNavigator = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const navigationRef = useRef<any>(null);

  useEffect(() => {
    checkLoginStatus();
  }, []);

  useEffect(() => {
    // Thiết lập navigation ref cho SipService sau khi navigation sẵn sàng
    if (navigationRef.current) {
      try {
        const sipService = SipService.getInstance();
        sipService.setNavigationRef(navigationRef.current);
      } catch (error) {
        console.error('❌ Error initializing SipService:', error);
      }
    }
  }, [isLoggedIn]);

  const checkLoginStatus = async () => {
    console.log('🔍 Checking login status...');
    try {
      const config = await StorageService.getPBXConfig();
      console.log('📦 Saved config:', config ? 'Found' : 'Not found');
      
      if (config) {
        // SKIP auto-reconnect để tránh timeout
        // User sẽ login lại manually
        console.log('⏭️ Skipping auto-reconnect, showing login screen');
        setIsLoggedIn(false);
      } else {
        console.log('🔑 No config, showing login screen');
        setIsLoggedIn(false);
      }
    } catch (error) {
      console.error('❌ Error checking login status:', error);
      setIsLoggedIn(false);
    } finally {
      console.log('✅ Login check complete, isLoading = false');
      setIsLoading(false);
    }
  };

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
  };

  const handleLogout = async () => {
    try {
      const sipService = SipService.getInstance();
      await sipService.stop();
      await StorageService.clearAll();
      setIsLoggedIn(false);
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  if (isLoading) {
    return null; // Có thể thêm loading screen
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{headerShown: false}}>
        {!isLoggedIn ? (
          <Stack.Screen name="Login">
            {props => (
              <LoginScreen
                {...props}
                onLoginSuccess={handleLoginSuccess}
              />
            )}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen
              name="Call"
              component={CallScreen}
              options={{
                presentation: 'modal',
                headerShown: false,
              }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

