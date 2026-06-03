import React, {useState, useEffect} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import InCallManager from 'react-native-incall-manager';
import {SipService} from '../services/SipService';
import {CallInfo, CallState} from '../types';

interface CallScreenProps {
  route: any;
  navigation: any;
}

export const CallScreen: React.FC<CallScreenProps> = ({route, navigation}) => {
  const {callId, remoteNumber, remoteName} = route.params || {};
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const [duration, setDuration] = useState(0);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const sipService = SipService.getInstance();
    const listenerId = `call-${callId}`;

    // Lấy thông tin cuộc gọi hiện tại
    const currentCall = sipService.getCurrentCall();
    if (currentCall) {
      setCallInfo(currentCall);
    }

    // Lắng nghe thay đổi trạng thái cuộc gọi
    sipService.onCallStateChange(listenerId, (call: CallInfo) => {
      setCallInfo(call);
      if (call.state === 'ended' || call.state === 'failed') {
        setTimeout(() => {
          navigation.goBack();
        }, 2000);
      }
    });

    // Đếm thời gian cuộc gọi
    let interval: NodeJS.Timeout | null = null;
    if (callInfo?.state === 'connected' && callInfo.startTime) {
      interval = setInterval(() => {
        const start = callInfo.startTime?.getTime() || 0;
        const now = Date.now();
        setDuration(Math.floor((now - start) / 1000));
      }, 1000);
    }

    return () => {
      sipService.removeCallStateListener(listenerId);
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [callId, callInfo?.state]);

  // Setup InCallManager khi cuộc gọi connected
  useEffect(() => {
    if (callInfo?.state === 'connected') {
      InCallManager.start({media: 'audio'});
      InCallManager.setForceSpeakerphoneOn(isSpeakerOn);
    }

    return () => {
      InCallManager.stop();
    };
  }, [callInfo?.state]);

  // Update speaker state
  useEffect(() => {
    if (callInfo?.state === 'connected') {
      InCallManager.setForceSpeakerphoneOn(isSpeakerOn);
    }
  }, [isSpeakerOn, callInfo?.state]);

  const handleAnswer = async () => {
    try {
      const sipService = SipService.getInstance();
      await sipService.answerCall(callId);
    } catch (error: any) {
      Alert.alert('Lỗi', error.message || 'Không thể trả lời cuộc gọi');
    }
  };

  const handleHangup = async () => {
    try {
      const sipService = SipService.getInstance();
      await sipService.hangupCall(callId);
    } catch (error: any) {
      Alert.alert('Lỗi', error.message || 'Không thể kết thúc cuộc gọi');
    }
  };

  const handleToggleSpeaker = () => {
    setIsSpeakerOn(!isSpeakerOn);
  };

  const handleToggleMute = () => {
    const sipService = SipService.getInstance();
    // TODO: Implement mute in SipService
    setIsMuted(!isMuted);
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getCallStateText = (state: CallState): string => {
    const stateMap: {[key in CallState]: string} = {
      idle: 'Sẵn sàng',
      calling: 'Đang gọi...',
      ringing: 'Đang đổ chuông...',
      connected: 'Đang nói chuyện',
      ended: 'Đã kết thúc',
      failed: 'Thất bại',
    };
    return stateMap[state] || state;
  };

  const getCallStateColor = (state: CallState): string => {
    const colorMap: {[key in CallState]: string} = {
      idle: '#999',
      calling: '#FF9500',
      ringing: '#FF9500',
      connected: '#34C759',
      ended: '#999',
      failed: '#FF3B30',
    };
    return colorMap[state] || '#999';
  };

  const isIncoming = callInfo?.direction === 'incoming';
  const isConnected = callInfo?.state === 'connected';
  const isRinging = callInfo?.state === 'ringing';
  const showAnswerButton = isIncoming && isRinging;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>← Quay lại</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {remoteName?.charAt(0).toUpperCase() || remoteNumber?.charAt(0) || '?'}
            </Text>
          </View>
        </View>

        <Text style={styles.name}>{remoteName || remoteNumber}</Text>
        <Text style={styles.number}>{remoteNumber}</Text>

        <View style={styles.statusContainer}>
          {callInfo?.state === 'connected' && duration > 0 ? (
            <Text style={styles.duration}>{formatDuration(duration)}</Text>
          ) : (
            <View style={styles.statusRow}>
              {callInfo?.state === 'calling' || callInfo?.state === 'ringing' ? (
                <ActivityIndicator
                  size="small"
                  color={getCallStateColor(callInfo.state)}
                  style={styles.loader}
                />
              ) : null}
              <Text
                style={[
                  styles.status,
                  {color: getCallStateColor(callInfo?.state || 'idle')},
                ]}>
                {getCallStateText(callInfo?.state || 'idle')}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Call control buttons (speaker, mute) - only show when connected */}
      {isConnected && (
        <View style={styles.controlButtons}>
          <TouchableOpacity
            style={[
              styles.controlButton,
              isSpeakerOn && styles.controlButtonActive,
            ]}
            onPress={handleToggleSpeaker}>
            <Text style={styles.controlButtonText}>🔊</Text>
            <Text style={styles.controlButtonLabel}>
              {isSpeakerOn ? 'Loa ngoài' : 'Tai nghe'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.controlButton,
              isMuted && styles.controlButtonActive,
            ]}
            onPress={handleToggleMute}>
            <Text style={styles.controlButtonText}>
              {isMuted ? '🔇' : '🎤'}
            </Text>
            <Text style={styles.controlButtonLabel}>
              {isMuted ? 'Tắt tiếng' : 'Mic'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.actions}>
        {showAnswerButton && (
          <TouchableOpacity
            style={[styles.actionButton, styles.answerButton]}
            onPress={handleAnswer}>
            <Text style={styles.actionButtonText}>✓</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.actionButton, styles.hangupButton]}
          onPress={handleHangup}>
          <Text style={styles.actionButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  backButton: {
    padding: 10,
  },
  backButtonText: {
    color: '#FFF',
    fontSize: 16,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  avatarContainer: {
    marginBottom: 30,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FFF',
  },
  name: {
    fontSize: 28,
    fontWeight: '600',
    color: '#FFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  number: {
    fontSize: 18,
    color: '#999',
    marginBottom: 30,
    textAlign: 'center',
  },
  statusContainer: {
    alignItems: 'center',
    minHeight: 30,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loader: {
    marginRight: 8,
  },
  status: {
    fontSize: 16,
    fontWeight: '500',
  },
  duration: {
    fontSize: 24,
    fontWeight: '600',
    color: '#FFF',
  },
  controlButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingBottom: 30,
    gap: 30,
  },
  controlButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 80,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#1C1C1E',
  },
  controlButtonActive: {
    backgroundColor: '#0A84FF',
  },
  controlButtonText: {
    fontSize: 28,
    marginBottom: 4,
  },
  controlButtonLabel: {
    fontSize: 12,
    color: '#FFF',
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 50,
    paddingHorizontal: 40,
    gap: 40,
  },
  actionButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },
  answerButton: {
    backgroundColor: '#34C759',
  },
  hangupButton: {
    backgroundColor: '#FF3B30',
  },
  actionButtonText: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: 'bold',
  },
});


