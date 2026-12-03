import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { BriefcaseBusiness, MessageCircle, Search } from "lucide-react-native";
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
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
}

const CARDS: CardData[] = [
  {
    id: "tell-us",
    icon: MessageCircle,
    title: "Tell Us What You Need",
    body: "Describe your issue in Urdu or English to get started.",
  },
  {
    id: "find-ustaad",
    icon: Search,
    title: "Find the Right Ustaad",
    body: "Compare local professionals matched and ranked for your job.",
  },
  {
    id: "find-work",
    icon: BriefcaseBusiness,
    title: "Work on Your Terms",
    body: "Providers manage requests, schedules, and invoices in one place.",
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
        <Image
          source={require("../../assets/brand-logo.png")}
          style={styles.logoSmall}
          resizeMode="contain"
          accessibilityLabel="Ustaad G logo"
        />
        <Text style={styles.brandName}>Ustaad G</Text>
        <TouchableOpacity onPress={onSkip} style={styles.skipBtn}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Hero */}
      <View style={styles.hero}>
        <Text style={styles.headline}>
          Your Expert,{"\n"}
          <Text style={{ color: NAVY }}>At Your Door.</Text>
        </Text>
        <Text style={styles.subtitle}>
          Connecting customers with local service professionals through AI-powered booking.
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
              <View style={styles.cardIconBadge}>
                <card.icon size={24} color="#0284C7" strokeWidth={1.8} />
              </View>
              <Text style={styles.cardTitle}>{card.title}</Text>
              <Text style={styles.cardBody}>{card.body}</Text>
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
        <HzButton label="Get Started" onPress={onGetStarted} style={styles.getStartedButton} />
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
    width: 46,
    height: 32,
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
    minHeight: 190,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardIconBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
    color: "#1A1A1A",
    letterSpacing: -0.15,
    textAlign: "center",
  },
  cardBody: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: MUTED,
    textAlign: "center",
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
  getStartedButton: {
    height: 50,
    borderRadius: 12,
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
