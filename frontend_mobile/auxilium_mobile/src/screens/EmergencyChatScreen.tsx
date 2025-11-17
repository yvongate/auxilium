import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { Colors, Spacing, BorderRadius, Typography } from '../theme/colors';
import { sendChatMessage, uploadChatMedia, getChatMessages, ChatMessage } from '../services/chatService';
import { createUserWebSocket } from '../services/websocketService';

type RouteParams = {
  EmergencyChat: {
    sessionId: number;
    userId: number;
  };
};

const EmergencyChatScreen: React.FC = () => {
  const route = useRoute<RouteProp<RouteParams, 'EmergencyChat'>>();
  const navigation = useNavigation();
  const { sessionId, userId } = route.params;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Charger l'historique des messages au montage
  useEffect(() => {
    loadMessages();
    setupWebSocket();

    return () => {
      // Cleanup WebSocket
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Charger les messages depuis l'API
  const loadMessages = async () => {
    try {
      setLoading(true);
      const response = await getChatMessages(sessionId);
      if (response.success && response.messages) {
        setMessages(response.messages);
        setTimeout(() => scrollToBottom(), 100);
      }
    } catch (error) {
      console.error('Erreur chargement messages:', error);
      Alert.alert('Erreur', 'Impossible de charger les messages');
    } finally {
      setLoading(false);
    }
  };

  // Configurer le WebSocket pour recevoir les messages en temps réel
  const setupWebSocket = () => {
    try {
      const ws = createUserWebSocket(sessionId, userId);

      ws.onopen = () => {
        console.log('✅ WebSocket chat connecté');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'chat_message' && data.data.session_id === sessionId) {
            // Nouveau message reçu
            const newMsg: ChatMessage = {
              id: data.data.message_id,
              type: data.data.text ? 'chat_text' : (data.data.media_type === 'photo' ? 'chat_photo' : 'chat_video'),
              text: data.data.text,
              media_url: data.data.media_url,
              sender_id: data.data.sender_id,
              sender_type: data.data.sender_type,
              sender_name: data.data.sender_name,
              is_read: false,
              created_at: data.data.timestamp,
            };

            setMessages((prev) => {
              // Éviter les doublons
              if (prev.find((m) => m.id === newMsg.id)) {
                return prev;
              }
              return [...prev, newMsg];
            });

            setTimeout(() => scrollToBottom(), 100);
          }
        } catch (error) {
          console.error('Erreur parsing message WebSocket:', error);
        }
      };

      ws.onerror = (error) => {
        console.error('❌ Erreur WebSocket:', error);
      };

      ws.onclose = () => {
        console.log('🔌 WebSocket fermé');
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('Erreur setup WebSocket:', error);
    }
  };

  const scrollToBottom = () => {
    flatListRef.current?.scrollToEnd({ animated: true });
  };

  // Envoyer un message texte
  const handleSendMessage = async () => {
    if (!newMessage.trim() || sending) return;

    try {
      setSending(true);
      await sendChatMessage(sessionId, userId, 'user', newMessage);
      setNewMessage('');
    } catch (error) {
      console.error('Erreur envoi message:', error);
      Alert.alert('Erreur', 'Impossible d\'envoyer le message');
    } finally {
      setSending(false);
    }
  };

  // Prendre une photo
  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission refusée', 'Autoriser l\'accès à la caméra');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        allowsEditing: false,
      });

      if (!result.canceled && result.assets[0]) {
        await uploadPhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Erreur prise photo:', error);
      Alert.alert('Erreur', 'Impossible de prendre la photo');
    }
  };

  // Choisir photo/vidéo depuis la galerie
  const handlePickMedia = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission refusée', 'Autoriser l\'accès à la galerie');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.8,
        allowsEditing: false,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const mediaType = asset.type === 'video' ? 'video' : 'photo';

        if (mediaType === 'video') {
          await uploadVideo(asset.uri);
        } else {
          await uploadPhoto(asset.uri);
        }
      }
    } catch (error) {
      console.error('Erreur sélection média:', error);
      Alert.alert('Erreur', 'Impossible de sélectionner le média');
    }
  };

  const uploadPhoto = async (uri: string) => {
    try {
      setUploading(true);
      await uploadChatMedia(sessionId, userId, 'user', 'photo', uri);
    } catch (error) {
      console.error('Erreur upload photo:', error);
      Alert.alert('Erreur', 'Impossible d\'envoyer la photo');
    } finally {
      setUploading(false);
    }
  };

  const uploadVideo = async (uri: string) => {
    try {
      setUploading(true);
      await uploadChatMedia(sessionId, userId, 'user', 'video', uri);
    } catch (error) {
      console.error('Erreur upload vidéo:', error);
      Alert.alert('Erreur', 'Impossible d\'envoyer la vidéo');
    } finally {
      setUploading(false);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isFromUser = item.sender_type === 'user';

    return (
      <View style={[styles.messageContainer, isFromUser ? styles.messageRight : styles.messageLeft]}>
        <View style={[styles.messageBubble, isFromUser ? styles.userBubble : styles.firefighterBubble]}>
          {/* Nom de l'expéditeur avec icône */}
          <View style={styles.senderNameContainer}>
            {!isFromUser && <Text style={styles.firefighterIcon}>🚒</Text>}
            <Text style={[styles.senderName, isFromUser ? styles.userSenderName : styles.firefighterSenderName]}>
              {item.sender_name}
            </Text>
          </View>

          {/* Contenu */}
          {item.type === 'chat_text' && item.text && (
            <Text style={[styles.messageText, isFromUser ? styles.userMessageText : styles.firefighterMessageText]}>
              {item.text}
            </Text>
          )}

          {item.type === 'chat_photo' && item.media_url && (
            <Image source={{ uri: item.media_url }} style={styles.messageImage} resizeMode="cover" />
          )}

          {item.type === 'chat_video' && item.media_url && (
            <View style={styles.videoPlaceholder}>
              <Ionicons name="play-circle" size={48} color={Colors.white} />
              <Text style={styles.videoText}>Vidéo</Text>
            </View>
          )}

          {/* Heure */}
          <Text style={[styles.messageTime, isFromUser ? styles.userMessageTime : styles.firefighterMessageTime]}>
            {formatTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>💬 Chat Urgence</Text>
          <Text style={styles.headerSubtitle}>Session #{sessionId}</Text>
        </View>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => scrollToBottom()}
            ListHeaderComponent={
              <View style={styles.infoBox}>
                <Text style={styles.infoIcon}>ℹ️</Text>
                <Text style={styles.infoText}>
                  <Text style={styles.infoBold}>Chat collaboratif :</Text> Plusieurs pompiers peuvent vous assister.
                  Chaque message affiche le nom du pompier qui répond.
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>Aucun message. Commencez la conversation !</Text>
              </View>
            }
          />
        )}

        {/* Indicateur d'upload */}
        {uploading && (
          <View style={styles.uploadingIndicator}>
            <ActivityIndicator size="small" color={Colors.white} />
            <Text style={styles.uploadingText}>Envoi en cours...</Text>
          </View>
        )}

        {/* Input zone */}
        <View style={styles.inputContainer}>
          <TouchableOpacity onPress={handleTakePhoto} style={styles.iconButton} disabled={uploading}>
            <Ionicons name="camera" size={24} color={Colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity onPress={handlePickMedia} style={styles.iconButton} disabled={uploading}>
            <Ionicons name="image" size={24} color={Colors.primary} />
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            placeholder="Écrire un message..."
            placeholderTextColor={Colors.text.disabled}
            value={newMessage}
            onChangeText={setNewMessage}
            multiline
            maxLength={500}
            editable={!sending && !uploading}
          />

          <TouchableOpacity
            onPress={handleSendMessage}
            style={[styles.sendButton, (!newMessage.trim() || sending) && styles.sendButtonDisabled]}
            disabled={!newMessage.trim() || sending || uploading}
          >
            {sending ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Ionicons name="send" size={20} color={Colors.white} />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    marginRight: Spacing.md,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text.primary,
  },
  headerSubtitle: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    marginTop: 2,
  },
  chatContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  messagesList: {
    padding: Spacing.md,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
  },
  emptyText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.disabled,
  },
  messageContainer: {
    marginBottom: Spacing.md,
    maxWidth: '80%',
  },
  messageLeft: {
    alignSelf: 'flex-start',
  },
  messageRight: {
    alignSelf: 'flex-end',
  },
  messageBubble: {
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  userBubble: {
    backgroundColor: Colors.primary,
  },
  firefighterBubble: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  senderNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  firefighterIcon: {
    fontSize: 14,
  },
  senderName: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold,
  },
  userSenderName: {
    color: Colors.primaryLight,
  },
  firefighterSenderName: {
    color: Colors.text.secondary,
  },
  messageText: {
    fontSize: Typography.fontSize.md,
    lineHeight: Typography.fontSize.md * Typography.lineHeight.normal,
  },
  userMessageText: {
    color: Colors.white,
  },
  firefighterMessageText: {
    color: Colors.text.primary,
  },
  messageTime: {
    fontSize: Typography.fontSize.xs,
    marginTop: 4,
  },
  userMessageTime: {
    color: Colors.primaryLight,
  },
  firefighterMessageTime: {
    color: Colors.text.disabled,
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: BorderRadius.sm,
    marginTop: 4,
  },
  videoPlaceholder: {
    width: 200,
    height: 200,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  videoText: {
    color: Colors.white,
    fontSize: Typography.fontSize.sm,
    marginTop: Spacing.sm,
  },
  uploadingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    padding: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  uploadingText: {
    color: Colors.white,
    marginLeft: Spacing.sm,
    fontSize: Typography.fontSize.sm,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  iconButton: {
    padding: Spacing.sm,
    marginRight: Spacing.sm,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: Colors.primary,
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: Spacing.sm,
  },
  sendButtonDisabled: {
    backgroundColor: Colors.text.disabled,
  },
  infoBox: {
    backgroundColor: '#E3F2FD',
    borderWidth: 1,
    borderColor: '#90CAF9',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  infoIcon: {
    fontSize: 14,
    marginRight: 8,
    color: '#1976D2',
  },
  infoText: {
    flex: 1,
    fontSize: Typography.fontSize.xs,
    color: '#1565C0',
    lineHeight: Typography.fontSize.xs * 1.4,
  },
  infoBold: {
    fontWeight: Typography.fontWeight.bold,
  },
});

export default EmergencyChatScreen;
