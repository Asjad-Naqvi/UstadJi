import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Animated,
  StyleSheet,
  Dimensions,
} from "react-native";

const NAVY = "#161533";
const BG = "#FAF8F5";
const MUTED = "#9B9B9B";
const TRACK = "#E8E3DB";

const { width: SCREEN_W } = Dimensions.get("window");

interface HzSplashScreenProps {
  onFinish: () => void;
}

export const HzSplashScreen: React.FC<HzSplashScreenProps> = ({ onFinish }) => {
  const [progressWidth] = useState(() => new Animated.Value(0));
  const [wrenchOpacity] = useState(() => new Animated.Value(0));
  const [screwdriverOpacity] = useState(() => new Animated.Value(0));
  const [hammerOpacity] = useState(() => new Animated.Value(0));
  const [nutOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Animate floating tool icons
    const fadeIn = (anim: Animated.Value, delay: number) =>
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, {
          toValue: 0.32,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ]);

    Animated.parallel([
      fadeIn(wrenchOpacity, 300),
      fadeIn(screwdriverOpacity, 550),
      fadeIn(hammerOpacity, 750),
      fadeIn(nutOpacity, 1000),
    ]).start();

    // Progress bar fill over 3 seconds
    Animated.timing(progressWidth, {
      toValue: 1,
      duration: 3000,
      useNativeDriver: false,
    }).start();

    // Auto-transition after 3.2 seconds
    const timer = setTimeout(onFinish, 3200);
    return () => clearTimeout(timer);
  }, [onFinish, progressWidth, wrenchOpacity, screwdriverOpacity, hammerOpacity, nutOpacity]);

  const barInterpolate = progressWidth.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 160],
  });

  return (
    <View style={styles.container}>
      {/* Floating tool icon placeholders (simple text-based) */}
      <Animated.Text
        style={[styles.toolIcon, { opacity: wrenchOpacity, top: "30%", left: SCREEN_W * 0.15 }]}
      >
        {/* Wrench symbol */}
        {"\u{1F527}"}
      </Animated.Text>
      <Animated.Text
        style={[styles.toolIcon, { opacity: screwdriverOpacity, top: "28%", right: SCREEN_W * 0.15 }]}
      >
        {"\u{1FA9B}"}
      </Animated.Text>
      <Animated.Text
        style={[styles.toolIcon, { opacity: hammerOpacity, top: "50%", left: SCREEN_W * 0.1 }]}
      >
        {"\u{1F528}"}
      </Animated.Text>
      <Animated.Text
        style={[styles.toolIcon, { opacity: nutOpacity, top: "50%", right: SCREEN_W * 0.1 }]}
      >
        {"\u{1F529}"}
      </Animated.Text>

      {/* Centre branding */}
      <View style={styles.brandGroup}>
        {/* Logo circle */}
        <View style={styles.logoCircle}>
          <Text style={styles.logoLetter}>U</Text>
        </View>

        {/* Wordmark */}
        <Text style={styles.wordmark}>Ustaad G</Text>

        {/* Taglines */}
        <Text style={styles.taglineEn}>Your service, ready when you are.</Text>
        <Text style={styles.taglineUr}>
          {"\u062D\u0627\u0636\u0631 \u06C1\u06D2 \u062C\u0628 \u0622\u067E \u06A9\u0648 \u0636\u0631\u0648\u0631\u062A \u06C1\u0648\u06D4"}
        </Text>

        {/* Progress bar */}
        <View style={styles.progressTrack}>
          <Animated.View
            style={[styles.progressFill, { width: barInterpolate }]}
          />
        </View>
      </View>

      {/* Footer */}
      <Text style={styles.footer}>Ustaad G 2026</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
  },
  toolIcon: {
    position: "absolute",
    fontSize: 28,
  },
  brandGroup: {
    alignItems: "center",
  },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 32,
    elevation: 8,
  },
  logoLetter: {
    fontSize: 44,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -1,
  },
  wordmark: {
    marginTop: 16,
    fontSize: 32,
    fontWeight: "600",
    color: "#1A1A1A",
    textAlign: "center",
  },
  taglineEn: {
    marginTop: 8,
    fontSize: 14,
    color: MUTED,
    textAlign: "center",
    lineHeight: 20,
  },
  taglineUr: {
    marginTop: 4,
    fontSize: 14,
    color: MUTED,
    textAlign: "center",
    lineHeight: 20,
    writingDirection: "rtl",
  },
  progressTrack: {
    marginTop: 32,
    width: 160,
    height: 3,
    borderRadius: 2,
    backgroundColor: TRACK,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: NAVY,
  },
  footer: {
    position: "absolute",
    bottom: 32,
    fontSize: 11,
    color: MUTED,
    textAlign: "center",
  },
});
