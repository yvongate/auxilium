import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = 'https://auxilium-backend.onrender.com';

export interface ChatMessage {
  id: number;
  type: string;
  text?: string;
  media_url?: string;
  sender_id: number;
  sender_type: string;
  sender_name: string;
  is_read: boolean;
  created_at: string;
}

export interface SendMessageResponse {
  success: boolean;
  message_id: number;
  created_at: string;
}

export interface UploadMediaResponse {
  success: boolean;
  message_id: number;
  media_url: string;
  created_at: string;
}

export interface GetMessagesResponse {
  success: boolean;
  session_id: number;
  messages: ChatMessage[];
  count: number;
}

/**
 * Envoyer un message texte dans le chat d'une session
 */
export async function sendChatMessage(
  sessionId: number,
  senderId: number,
  senderType: string,
  text: string
): Promise<SendMessageResponse> {
  try {
    const formData = new FormData();
    formData.append('sender_id', senderId.toString());
    formData.append('sender_type', senderType);
    formData.append('text', text);

    const response = await fetch(
      `${API_BASE_URL}/emergency-sessions/${sessionId}/chat/message`,
      {
        method: 'POST',
        body: formData,
      }
    );

    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Erreur envoi message chat:', error);
    throw error;
  }
}

/**
 * Uploader une photo, vidéo ou audio dans le chat
 */
export async function uploadChatMedia(
  sessionId: number,
  senderId: number,
  senderType: string,
  mediaType: 'photo' | 'video' | 'audio',
  fileUri: string
): Promise<UploadMediaResponse> {
  try {
    const formData = new FormData();
    formData.append('sender_id', senderId.toString());
    formData.append('sender_type', senderType);
    formData.append('media_type', mediaType);

    // Créer l'objet file pour React Native
    const filename = fileUri.split('/').pop() || 'media';
    const fileType =
      mediaType === 'photo' ? 'image/jpeg' :
      mediaType === 'video' ? 'video/mp4' :
      'audio/m4a'; // audio

    formData.append('file', {
      uri: fileUri,
      type: fileType,
      name: filename,
    } as any);

    const response = await fetch(
      `${API_BASE_URL}/emergency-sessions/${sessionId}/chat/media`,
      {
        method: 'POST',
        body: formData,
      }
    );

    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Erreur upload média chat:', error);
    throw error;
  }
}

/**
 * Récupérer l'historique des messages d'une session
 */
export async function getChatMessages(
  sessionId: number,
  limit: number = 100,
  offset: number = 0
): Promise<GetMessagesResponse> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/emergency-sessions/${sessionId}/chat/messages?limit=${limit}&offset=${offset}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Erreur récupération messages:', error);
    throw error;
  }
}
