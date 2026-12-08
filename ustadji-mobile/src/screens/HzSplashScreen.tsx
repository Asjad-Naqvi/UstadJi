import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  Animated,
  Easing,
  StyleSheet,
} from "react-native";
import { Drill, Hammer, Nut, Paintbrush, PaintRoller, Wrench, Zap } from "lucide-react-native";
import { BrandIcon } from "../components/BrandIcon";
import { BRAND } from "../theme/brand";

const FLOATING_TOOLS = [
  { icon: Wrench, top: "14%", left: "9%" },
  { icon: Hammer, top: "14%", right: "9%" },
  { icon: Paintbrush, top: "33%", left: "7%" },
  { icon: Zap, top: "33%", right: "7%" },
  { icon: Nut, top: "68%", left: "8%" },
  { icon: Drill, top: "68%", right: "8%" },
  { icon: PaintRoller, top: "84%", left: "22%" },
  { icon: Wrench, top: "84%", right: "22%" },
] as const;

interface HzSplashScreenProps {
  onFinish: () => void;
}

export const HzSplashScreen: React.FC<HzSplashScreenProps> = ({ onFinish }) => {
  const [progressWidth] = useState(() => new Animated.Value(0));
  const [floatingToolValues] = useState(() =>
    FLOATING_TOOLS.map(() => new Animated.Value(0))
  );

  useEffect(() => {
    const floatingAnimations = floatingToolValues.map((value, index) => {
      const duration = 2200 + (index % 3) * 250;
      return Animated.loop(
        Animated.sequence([
          Animated.delay(index * 180),
          Animated.timing(value, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
    });
    floatingAnimations.forEach((animation) => animation.start());

    // Progress bar fill over 3 seconds
    Animated.timing(progressWidth, {
      toValue: 1,
      duration: 3000,
      useNativeDriver: false,
    }).start();

    // Auto-transition after 3.2 seconds
    const timer = setTimeout(onFinish, 3200);
    return () => {
      clearTimeout(timer);
      floatingAnimations.forEach((animation) => animation.stop());
    };
  }, [onFinish, progressWidth, floatingToolValues]);

  const barInterpolate = progressWidth.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 160],
  });

  return (
    <View style={styles.container}>
      {FLOATING_TOOLS.map((tool, index) => {
        const Icon = tool.icon;
        const value = floatingToolValues[index];
        const translateY = value.interpolate({
          inputRange: [0, 1],
          outputRange: [-7, 7],
        });
        const opacity = value.interpolate({
          inputRange: [0, 1],
          outputRange: [0.42, 0.6],
        });
        return (
          <Animated.View
            key={index}
            style={[
              styles.toolIcon,
              {
                top: tool.top,
                left: "left" in tool ? tool.left : undefined,
                right: "right" in tool ? tool.right : undefined,
                opacity,
                transform: [{ translateY }],
              },
            ]}
          >
            <BrandIcon icon={Icon} variant="badge" size={18} containerSize={44} />
          </Animated.View>
        );
      })}

      {/* Centre branding */}
      <View style={styles.brandGroup}>
        <Image
          source={require("../../assets/brand-logo.png")}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Ustaad G logo"
        />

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
    backgroundColor: BRAND.white,
    alignItems: "center",
    justifyContent: "center",
  },
  toolIcon: {
    position: "absolute",
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  brandGroup: {
    alignItems: "center",
  },
  logo: {
    width: 136,
    height: 96,
  },
  wordmark: {
    marginTop: 16,
    fontSize: 32,
    fontWeight: "600",
    color: BRAND.navy,
    textAlign: "center",
  },
  taglineEn: {
    marginTop: 8,
    fontSize: 14,
    color: BRAND.navy75,
    textAlign: "center",
    lineHeight: 20,
  },
  taglineUr: {
    marginTop: 4,
    fontSize: 14,
    color: BRAND.navy75,
    textAlign: "center",
    lineHeight: 20,
    writingDirection: "rtl",
  },
  progressTrack: {
    marginTop: 32,
    width: 160,
    height: 3,
    borderRadius: 2,
    backgroundColor: BRAND.navy14,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: BRAND.navy,
  },
  footer: {
    position: "absolute",
    bottom: 32,
    fontSize: 11,
    color: BRAND.navy58,
    textAlign: "center",
  },
});
