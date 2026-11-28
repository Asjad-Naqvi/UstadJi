import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { ChevronRight } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton } from "../components/HzPrimitives";

const NAVY = "#1C1B33";
const MUTED = "#9B9B9B";
const BG = "#FAF8F5";
const { width: SCREEN_W } = Dimensions.get("window");
const CARD_WIDTH = SCREEN_W - 48;
const CARD_GAP = 16;

interface CardData {
  id: string;
  title: string;
  body: string;
  emoji: string;
}

const CARDS: CardData[] = [
  {
    id: "tell-us",
    emoji: "\u{1F4AC}",
    title: "Tell Us What You Need",
    body: "Describe your problem with text, voice, or a photo.",
  },
  {
    id: "find-ustaad",
    emoji: "\u{2B50}",
    title: "Find the Right Ustaad",
    body: "Get matched with trusted professionals based on your needs.",
  },
  {
    id: "find-work",
    emoji: "\u{1F4BC}",
    title: "Find Work That Fits You",
    body: "Receive relevant service requests, manage your jobs, and build your reputation.",
  },
];

interface HzWelcomeScreenProps {
  onGetStarted: () => void;
  onLogin: () => void;
  onSkip: () => void;
}

export const HzWelcomeScreen: React.FC<HzWelcomeScreenProps> = ({
  onGetStarted,
  onLogin,
  onSkip,
}) => {
  const [activeCard, setActiveCard] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setActiveCard((prev) => {
        const next = (prev + 1) % CARDS.length;
        scrollRef.current?.scrollTo({ x: next * (CARD_WIDTH + CARD_GAP), animated: true });
        return next;
      });
    }, 3000);
  }, []);

  useEffect(() => {
    startTimer();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startTimer]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / (CARD_WIDTH + CARD_GAP));
    if (idx !== activeCard && idx >= 0 && idx < CARDS.length) {
      setActiveCard(idx);
      startTimer();
    }
  };

  const goTo = (idx: number) => {
    setActiveCard(idx);
    scrollRef.current?.scrollTo({ x: idx * (CARD_WIDTH + CARD_GAP), animated: true });
    startTimer();
  };

  return (
    <View style={styles.container}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <View style={styles.logoSmall}>
          <Text style={styles.logoSmallText}>U</Text>
        </View>
        <Text style={styles.brandName}>Ustaad G</Text>
        <TouchableOpacity onPress={onSkip} style={styles.skipBtn}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Hero */}
      <View style={styles.hero}>
        <View style={styles.logoLarge}>
          <Text style={styles.logoLargeText}>U</Text>
        </View>
        <Text style={styles.headline}>
          Your Expert,{"\n"}
          <Text style={{ color: NAVY }}>At Your Door.</Text>
        </Text>
        <Text style={styles.subtitle}>
          Connecting customers with trusted professionals through AI-powered booking.
        </Text>
      </View>

      {/* Carousel */}
      <View style={styles.carouselArea}>
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled={false}
          snapToInterval={CARD_WIDTH + CARD_GAP}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 24 }}
          onMomentumScrollEnd={onScroll}
        >
          {CARDS.map((card, idx) => (
            <View
              key={card.id}
              style={[styles.card, { width: CARD_WIDTH, marginRight: idx < CARDS.length - 1 ? CARD_GAP : 0 }]}
            >
              <Text style={styles.cardEmoji}>{card.emoji}</Text>
              <Text style={styles.cardTitle}>{card.title}</Text>
              <Text style={styles.cardBody}>{card.body}</Text>
              {idx < CARDS.length - 1 && (
                <View style={styles.swipeHint}>
                  <Text style={styles.swipeText}>Swipe for more</Text>
                  <ChevronRight size={12} color="#C8C8C8" />
                </View>
              )}
            </View>
          ))}
        </ScrollView>

        {/* Dots */}
        <View style={styles.dots}>
          {CARDS.map((card, idx) => (
            <TouchableOpacity
              key={card.id}
              onPress={() => goTo(idx)}
              style={[
                styles.dot,
                {
                  width: idx === activeCard ? 24 : 8,
                  backgroundColor: idx === activeCard ? NAVY : "#D8D8D8",
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Bottom CTA */}
      <View style={styles.bottom}>
        <HzButton label="Get Started" onPress={onGetStarted} />
        <View style={styles.loginRow}>
          <Text style={styles.loginText}>Already have an account? </Text>
          <TouchableOpacity onPress={onLogin}>
            <Text style={styles.loginLink}>Log In</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  logoSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },
  logoSmallText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  brandName: {
    marginLeft: 8,
    fontSize: 17,
    fontWeight: "600",
    color: "#1A1A1A",
  },
  skipBtn: {
    marginLeft: "auto",
    padding: 8,
  },
  skipText: {
    fontSize: 14,
    fontWeight: "500",
    color: MUTED,
  },
  hero: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  logoLarge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 6,
  },
  logoLargeText: {
    fontSize: 32,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  headline: {
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 34,
    color: "#1A1A1A",
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: MUTED,
  },
  carouselArea: {
    flex: 1,
    justifyContent: "center",
    paddingTop: 24,
    paddingBottom: 8,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EEEEF0",
    padding: 20,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardEmoji: {
    fontSize: 40,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
    color: "#1A1A1A",
    letterSpacing: -0.15,
  },
  cardBody: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: MUTED,
  },
  swipeHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  swipeText: {
    fontSize: 12,
    color: "#C8C8C8",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    marginTop: 20,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  bottom: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    paddingTop: 8,
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 16,
  },
  loginText: {
    fontSize: 14,
    color: MUTED,
  },
  loginLink: {
    fontSize: 14,
    fontWeight: "500",
    color: NAVY,
  },
});
