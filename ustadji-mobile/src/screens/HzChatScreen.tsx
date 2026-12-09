import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { ArrowLeft, Send } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import { BrandIcon } from "../components/BrandIcon";
import { BookingMessage, api } from "../services/api";

interface HzChatScreenProps {
  bookingId: string;
  bookingCode?: string;
  currentUserId: string;
  onBack: () => void;
}

export const HzChatScreen: React.FC<HzChatScreenProps> = ({
  bookingId,
  bookingCode,
  currentUserId,
  onBack,
}) => {
  const [messages, setMessages] = useState<BookingMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadInFlight = useRef(false);
  const mounted = useRef(true);

  const loadMessages = useCallback(async () => {
    if (loadInFlight.current) return;
    loadInFlight.current = true;
    try {
      const loaded = await api.getBookingMessages(bookingId);
      if (mounted.current) {
        setMessages(loaded);
        setError(null);
      }
    } catch (cause) {
      if (mounted.current) {
        setError(cause instanceof Error ? cause.message : "Could not load booking messages.");
      }
    } finally {
      loadInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    mounted.current = true;
    const initialLoad = setTimeout(() => void loadMessages(), 0);
    const interval = setInterval(() => void loadMessages(), 5000);
    return () => {
      mounted.current = false;
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [loadMessages]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    try {
      setSending(true);
      setError(null);
      const created = await api.sendBookingMessage(bookingId, body);
      if (!mounted.current) return;
      setMessages((current) =>
        current.some((message) => message.id === created.id)
          ? current
          : [...current, created]
      );
      setDraft("");
    } catch (cause) {
      if (mounted.current) {
        setError(cause instanceof Error ? cause.message : "Could not send this message.");
      }
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton} accessibilityRole="button">
          <ArrowLeft size={20} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.title}>Booking Chat</Text>
          <Text style={styles.subtitle}>{bookingCode || "Coordinate this service"}</Text>
        </View>
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={BRAND.navy} />
          <Text style={styles.muted}>Loading messages…</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.feed}
          contentContainerStyle={styles.messageList}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 ? (
            <Text style={styles.empty}>No messages yet. Send a message to coordinate this booking.</Text>
          ) : null}
          {messages.map((message) => {
            const ownMessage = message.senderId === currentUserId;
            return (
              <View
                key={message.id}
                style={[styles.message, ownMessage ? styles.ownMessage : styles.otherMessage]}
              >
                {!ownMessage ? (
                  <Text style={styles.sender}>{message.sender.fullName}</Text>
                ) : null}
                <Text style={[styles.messageText, ownMessage && styles.ownMessageText]}>
                  {message.body}
                </Text>
                <Text style={[styles.timestamp, ownMessage && styles.ownTimestamp]}>
                  {new Date(message.createdAt).toLocaleString()}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Write a message…"
          placeholderTextColor={BRAND.navy58}
          multiline
          maxLength={2000}
          style={styles.input}
          accessibilityLabel="Booking message"
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Send message"
          disabled={!draft.trim() || sending}
          onPress={() => void send()}
          style={[styles.sendButton, (!draft.trim() || sending) && styles.sendDisabled]}
        >
          {sending ? (
            <ActivityIndicator color={BRAND.white} size="small" />
          ) : (
            <BrandIcon icon={Send} variant="inline" size={18} color={BRAND.white} />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND.white },
  header: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
  },
  backButton: { padding: 6 },
  headerText: { flex: 1, minWidth: 0 },
  title: { color: BRAND.navy, fontSize: 16, fontWeight: "700" },
  subtitle: { color: BRAND.navy58, fontSize: 12 },
  feed: { flex: 1 },
  messageList: { padding: 16, gap: 10, flexGrow: 1, justifyContent: "flex-end" },
  message: { maxWidth: "86%", borderRadius: 14, padding: 12, gap: 3 },
  ownMessage: { alignSelf: "flex-end", backgroundColor: BRAND.navy },
  otherMessage: {
    alignSelf: "flex-start",
    backgroundColor: BRAND.ice,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  sender: { color: BRAND.navy, fontSize: 11, fontWeight: "700" },
  messageText: { color: BRAND.navy, fontSize: 14, lineHeight: 20 },
  ownMessageText: { color: BRAND.white },
  timestamp: { color: BRAND.navy58, fontSize: 10, alignSelf: "flex-end" },
  ownTimestamp: { color: BRAND.ice },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  muted: { color: BRAND.navy58, fontSize: 13 },
  empty: { color: BRAND.navy58, fontSize: 13, textAlign: "center", marginVertical: 24 },
  error: { color: BRAND.navy, paddingHorizontal: 16, paddingBottom: 8, fontSize: 12 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
  input: {
    flex: 1,
    minWidth: 0,
    maxHeight: 120,
    minHeight: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: BRAND.navy,
    backgroundColor: BRAND.white,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND.navy,
  },
  sendDisabled: { opacity: 0.55 },
});
