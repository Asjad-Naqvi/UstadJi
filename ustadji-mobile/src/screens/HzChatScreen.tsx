import { BRAND } from "../theme/brand";
import React, { useState } from "react";
import {
  Image, View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import {
  Sparkles,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  Mic,
  Camera,
  Wrench,
  Search,
  Clock,
  Headphones,
} from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";

interface HzChatScreenProps {
  onFindProvider: () => void;
  onReportIssue: () => void;
  onTrackBooking: () => void;
  onNewAIBooking: () => void;
}

export const HzChatScreen: React.FC<HzChatScreenProps> = ({
  onFindProvider,
  onReportIssue,
  onTrackBooking,
  onNewAIBooking,
}) => {
  const [reasoningExpanded, setReasoningExpanded] = useState(false);
  const [selectedUse, setSelectedUse] = useState<"residential" | "commercial">("residential");
  const [messages, setMessages] = useState<Array<{ sender: "user" | "agent"; text: string }>>([
    {
      sender: "agent",
      text: "Assalam-o-Alaikum! Main UstaadG hoon. Mujhe batayein aapko kis service ki zaroorat hai, ya niche diye gaye options mein se select karein.",
    },
  ]);
  const [inputText, setInputText] = useState("");

  const handleSend = () => {
    if (!inputText.trim()) return;
    const userText = inputText;
    setInputText("");
    setMessages((prev) => [
      ...prev,
      { sender: "user", text: userText },
      {
        sender: "agent",
        text: `Theek hai! Main samajh gaya: "${userText}". Aapke area F-7 ke verified Ustads ko check kiya ja raha hai.`,
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Image source={require("../../assets/brand-logo.png")} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="UstaadG" />
        <View style={{ flex: 1 }}>
          <Text style={styles.brandTitle}>UstaadG</Text>
          <Text style={styles.brandSubtitle}>AI Home Services Assistant</Text>
        </View>
      </View>

      <ScrollView style={styles.chatFeed} contentContainerStyle={styles.feedContent}>
        {/* Thinking Block (UstaadG Reasoning) */}
        <View style={styles.reasoningBox}>
          <TouchableOpacity
            style={styles.reasoningHeader}
            onPress={() => setReasoningExpanded(!reasoningExpanded)}
            activeOpacity={0.8}
          >
            <Sparkles size={16} color={BRAND.navy} />
            <Text style={styles.reasoningTitle}>UstaadG&apos;s Reasoning — Intent Extraction</Text>
            {reasoningExpanded ? (
              <ChevronUp size={16} color={BRAND.navy58} />
            ) : (
              <ChevronDown size={16} color={BRAND.navy58} />
            )}
          </TouchableOpacity>
          <Text
            numberOfLines={reasoningExpanded ? undefined : 2}
            style={styles.reasoningText}
          >
            Parsing consumer request... Detected category: Plumbing / AC Service. Location: Islamabad Sector F-7. Checking provider availability and buffer windows.
          </Text>
        </View>

        {/* Suggestion Cards Stack */}
        <Text style={styles.sectionLabel}>Quick Actions</Text>
        <View style={styles.quickGrid}>
          <TouchableOpacity
            style={styles.quickCard}
            onPress={onFindProvider}
            activeOpacity={0.8}
          >
            <Search size={20} color={BRAND.navy} />
            <Text style={styles.quickTitle}>Find & Book Ustad</Text>
            <Text style={styles.quickSubtitle}>Browse verified technicians</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={onReportIssue}
            activeOpacity={0.8}
          >
            <Camera size={20} color={BRAND.navy} />
            <Text style={styles.quickTitle}>Report Issue (+ Photo/Audio)</Text>
            <Text style={styles.quickSubtitle}>Multimodal diagnosis</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={onTrackBooking}
            activeOpacity={0.8}
          >
            <Clock size={20} color={BRAND.navy} />
            <Text style={styles.quickTitle}>Track My Booking</Text>
            <Text style={styles.quickSubtitle}>View job & arrival status</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={onNewAIBooking}
            activeOpacity={0.8}
          >
            <Sparkles size={20} color={BRAND.navy} />
            <Text style={styles.quickTitle}>AI Booking Agent</Text>
            <Text style={styles.quickSubtitle}>Conversational booking</Text>
          </TouchableOpacity>
        </View>

        {/* Messages */}
        {messages.map((m, idx) => (
          <View
            key={idx}
            style={[
              styles.bubble,
              m.sender === "user" ? styles.userBubble : styles.agentBubble,
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                m.sender === "user" ? styles.userBubbleText : styles.agentBubbleText,
              ]}
            >
              {m.text}
            </Text>
          </View>
        ))}

        {/* Clarification Card */}
        <View style={styles.clarifyCard}>
          <Text style={styles.clarifyTitle}>Is this for residential or commercial use?</Text>
          <View style={styles.clarifyBtns}>
            <TouchableOpacity
              style={[
                styles.clarifyBtn,
                selectedUse === "residential" && styles.clarifyBtnActive,
              ]}
              onPress={() => setSelectedUse("residential")}
            >
              <Text
                style={[
                  styles.clarifyBtnText,
                  selectedUse === "residential" && styles.clarifyBtnTextActive,
                ]}
              >
                Ghar (Residential)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.clarifyBtn,
                selectedUse === "commercial" && styles.clarifyBtnActive,
              ]}
              onPress={() => setSelectedUse("commercial")}
            >
              <Text
                style={[
                  styles.clarifyBtnText,
                  selectedUse === "commercial" && styles.clarifyBtnTextActive,
                ]}
              >
                Office / Commercial
              </Text>
            </TouchableOpacity>
          </View>

          <HzButton
            label="View Matched Providers →"
            onPress={onFindProvider}
            style={{ marginTop: 12, height: 44 }}
          />
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Bottom Input Bar */}
      <View style={styles.inputBar}>
        <TouchableOpacity style={styles.actionIconBtn} onPress={onReportIssue}>
          <Camera size={20} color={BRAND.navy} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionIconBtn}>
          <Mic size={20} color={BRAND.navy} />
        </TouchableOpacity>

        <TextInput
          style={styles.inputField}
          placeholder="Type in Roman Urdu or English..."
          placeholderTextColor={BRAND.navy58}
          value={inputText}
          onChangeText={setInputText}
          onSubmitEditing={handleSend}
        />

        <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
          <ArrowUp size={18} color={BRAND.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
  },
  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
    gap: 12,
  },
  brandLogo: { width: 56, height: 42 },
  brandTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
  },
  brandSubtitle: {
    fontSize: 11,
    color: BRAND.navy58,
  },
  chatFeed: {
    flex: 1,
  },
  feedContent: {
    padding: 16,
    gap: 12,
  },
  reasoningBox: {
    backgroundColor: BRAND.ice,
    borderRadius: 12,
    borderLeftWidth: 3,
    borderLeftColor: BRAND.navy,
    padding: 12,
    marginBottom: 8,
  },
  reasoningHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reasoningTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy,
  },
  reasoningText: {
    fontSize: 12,
    color: BRAND.navy75,
    fontStyle: "italic",
    marginTop: 6,
    lineHeight: 18,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy58,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 10,
  },
  quickCard: {
    width: "48%",
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    gap: 4,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
    marginTop: 6,
  },
  quickSubtitle: {
    fontSize: 11,
    color: BRAND.navy58,
  },
  bubble: {
    maxWidth: "85%",
    borderRadius: 16,
    padding: 14,
  },
  agentBubble: {
    alignSelf: "flex-start",
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: BRAND.navy,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  agentBubbleText: {
    color: BRAND.navy,
  },
  userBubbleText: {
    color: BRAND.white,
  },
  clarifyCard: {
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    marginTop: 8,
  },
  clarifyTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: BRAND.navy,
    marginBottom: 10,
  },
  clarifyBtns: {
    gap: 8,
  },
  clarifyBtn: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND.white,
  },
  clarifyBtnActive: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  clarifyBtnText: {
    fontSize: 13,
    fontWeight: "500",
    color: BRAND.navy,
  },
  clarifyBtnTextActive: {
    color: BRAND.white,
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
    gap: 8,
  },
  actionIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: BRAND.white,
    alignItems: "center",
    justifyContent: "center",
  },
  inputField: {
    flex: 1,
    height: 42,
    backgroundColor: BRAND.white,
    borderRadius: 21,
    paddingHorizontal: 16,
    fontSize: 13,
    color: BRAND.navy,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: BRAND.navy,
    alignItems: "center",
    justifyContent: "center",
  },
});
