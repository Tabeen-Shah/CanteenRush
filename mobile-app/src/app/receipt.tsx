import { useEffect, useMemo } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../constants/theme";

type ReceiptLine = { itemName: string; quantity: number; unitPrice: number };
type ReceiptData = {
  order: { orderId: string; totalAmount: number; items: ReceiptLine[] };
  payment: { accountRef: string; paidAt: string };
};

const PROVIDER_NAMES: Record<string, string> = {
  card: "Card",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
};

// "jazzcash ****1234" -> "JazzCash ****1234"
const prettyRef = (ref: string) => {
  const [provider, rest] = ref.split(" ");
  return `${PROVIDER_NAMES[provider] ?? provider} ${rest ?? ""}`.trim();
};

// ===== Timing of the whole animation (milliseconds). The badge takes about 2 seconds. =====
const RING_TIME = 700; // the circle outline draws itself
const TICK_START = 550; // the tick starts drawing before the ring is fully done
const TICK_TIME = 600;
const FLIP_START = 1250; // the circle flips and shows the logo
const FLIP_TIME = 750;
const CONFETTI_START = FLIP_START + 350; // confetti pops while the logo appears

// Text and cards come in softly after the badge
const T_TITLE = 1500;
const T_PILL = 1700;
const T_CARD = 1800;
const T_ROWS = 1950;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const BADGE_SIZE = 124;
const RING_LENGTH = 2 * Math.PI * 46; // length of the circle line (radius 46)
const TICK_LENGTH = 70; // a little longer than the real tick, so it draws fully

// The big badge: ring draws -> tick draws -> the circle flips and shows the logo
function SuccessBadge() {
  const ring = useSharedValue(0);
  const tick = useSharedValue(0);
  const flip = useSharedValue(0);

  useEffect(() => {
    ring.value = withTiming(1, { duration: RING_TIME, easing: Easing.inOut(Easing.quad) });
    tick.value = withDelay(
      TICK_START,
      withTiming(1, { duration: TICK_TIME, easing: Easing.inOut(Easing.quad) })
    );
    flip.value = withDelay(
      FLIP_START,
      withTiming(1, { duration: FLIP_TIME, easing: Easing.inOut(Easing.cubic) })
    );
  }, []);

  // Drawing a line = moving its "dash offset" from full length to 0
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_LENGTH * (1 - ring.value),
  }));
  const tickProps = useAnimatedProps(() => ({
    strokeDashoffset: TICK_LENGTH * (1 - tick.value),
  }));

  // Front (ring + tick) turns 0 -> 180 degrees and disappears;
  // back (logo) turns 180 -> 360 degrees and appears. No bounce.
  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateY: `${flip.value * 180}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateY: `${180 + flip.value * 180}deg` }],
  }));

  return (
    <View style={styles.badgeBox}>
      {/* Front side: orange ring and white tick on the maroon background */}
      <Animated.View style={[styles.face, frontStyle]}>
        <Svg width={BADGE_SIZE} height={BADGE_SIZE} viewBox="0 0 100 100">
          <AnimatedCircle
            cx="50"
            cy="50"
            r="46"
            stroke={colors.orange}
            strokeWidth={4}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={RING_LENGTH}
            rotation="-90"
            origin="50, 50"
            animatedProps={ringProps}
          />
          <AnimatedPath
            d="M32 52 L45 65 L69 36"
            stroke={colors.white}
            strokeWidth={7}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={TICK_LENGTH}
            animatedProps={tickProps}
          />
        </Svg>
      </Animated.View>

      {/* Back side: the CanteenRush logo (the maroon version, same maroon as the screen) */}
      <Animated.View style={[styles.face, styles.backFace, backStyle]}>
        <Image
          source={require("../../assets/images/cr-logo-splash.png")}
          style={styles.logo}
          resizeMode="contain"
        />
      </Animated.View>
    </View>
  );
}

// ===== Confetti: a burst from the badge. The pieces fly up, then gravity pulls them down. =====
const CONFETTI_COLORS = [colors.orange, colors.orangeLight, colors.cream, "#FFD166", colors.white];
const GRAVITY = 1100; // pixels per second squared
const FLIGHT_SECONDS = 2.6;

type PieceProps = {
  originX: number;
  originY: number;
  delay: number;
  color: string;
  w: number;
  h: number;
  vx: number; // sideways speed (px per second)
  vy: number; // upward speed is negative
  spin: number; // degrees per second
  round: boolean;
};

function ConfettiPiece({ originX, originY, delay, color, w, h, vx, vy, spin, round }: PieceProps) {
  const t = useSharedValue(0);

  useEffect(() => {
    t.value = withDelay(
      delay,
      withTiming(1, { duration: FLIGHT_SECONDS * 1000, easing: Easing.linear })
    );
  }, []);

  const style = useAnimatedStyle(() => {
    const time = t.value * FLIGHT_SECONDS; // seconds since the burst
    return {
      // hidden before its turn, fades out at the end
      opacity: t.value === 0 ? 0 : t.value < 0.7 ? 1 : (1 - t.value) / 0.3,
      transform: [
        { translateX: vx * time },
        { translateY: vy * time + 0.5 * GRAVITY * time * time },
        { rotate: `${spin * time}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: originX - w / 2,
          top: originY - h / 2,
          width: w,
          height: h,
          borderRadius: round ? w / 2 : 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

function Confetti({ originX, originY }: { originX: number; originY: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => {
        // Direction: somewhere in the upper half circle (between -25 and -155 degrees)
        const angle = ((-25 - Math.random() * 130) * Math.PI) / 180;
        const speed = 400 + Math.random() * 500;
        const round = Math.random() < 0.3;
        const w = 6 + Math.random() * 6;
        return {
          id: i,
          // two waves of confetti
          delay: CONFETTI_START + (i % 2) * 300 + Math.random() * 120,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          w,
          h: round ? w : w * 1.7,
          vx: Math.cos(angle) * speed * 0.8,
          vy: Math.sin(angle) * speed,
          spin: (Math.random() - 0.5) * 900,
          round,
        };
      }),
    []
  );

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
      {pieces.map((piece) => (
        <ConfettiPiece key={piece.id} originX={originX} originY={originY} {...piece} />
      ))}
    </View>
  );
}

export default function Receipt() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { data } = useLocalSearchParams<{ data?: string }>();

  // The payment screen sends the receipt as text; turn it back into an object
  let receipt: ReceiptData | null = null;
  try {
    receipt = data ? (JSON.parse(data) as ReceiptData) : null;
  } catch {
    receipt = null;
  }

  const goHome = () => router.replace("/home");
  const goOrders = () => router.replace("/orders");

  if (!receipt) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.title}>Receipt not available</Text>
        <Pressable style={styles.primaryButton} onPress={goHome}>
          <Text style={styles.primaryText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  const { order, payment } = receipt;
  const paidDate = new Date(payment.paidAt);
  const paidText =
    paidDate.toLocaleDateString([], { day: "numeric", month: "short" }) +
    ", " +
    paidDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  // The buttons appear after the last receipt row
  const buttonsDelay = T_ROWS + order.items.length * 80 + 150;

  // The confetti bursts from the centre of the badge
  const badgeCenterX = width / 2;
  const badgeCenterY = insets.top + 32 + BADGE_SIZE / 2;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Ring draws, tick draws, then the circle flips into the logo */}
        <SuccessBadge />

        <Animated.View entering={FadeInDown.delay(T_TITLE).duration(500)} style={styles.center}>
          <Text style={styles.title}>Payment Successful</Text>
          <Text style={styles.subtitle}>Show this Order ID at the counter</Text>
        </Animated.View>

        <Animated.View entering={FadeIn.delay(T_PILL).duration(500)} style={styles.idPill}>
          <Text style={styles.idText}>{order.orderId}</Text>
        </Animated.View>

        {/* Receipt card */}
        <Animated.View entering={FadeInDown.delay(T_CARD).duration(500)} style={styles.card}>
          <Text style={styles.cardTitle}>Receipt</Text>

          {order.items.map((line, index) => (
            <Animated.View
              key={line.itemName}
              entering={FadeInDown.delay(T_ROWS + index * 80).duration(400)}
              style={styles.row}
            >
              <Text style={styles.rowName}>
                {line.quantity} x {line.itemName}
              </Text>
              <Text style={styles.rowPrice}>Rs. {line.quantity * line.unitPrice}</Text>
            </Animated.View>
          ))}

          <View style={styles.divider} />

          <View style={styles.row}>
            <Text style={styles.totalLabel}>Total Paid</Text>
            <Text style={styles.totalValue}>Rs. {order.totalAmount}</Text>
          </View>

          <Text style={styles.meta}>Paid via {prettyRef(payment.accountRef)}</Text>
          <Text style={styles.meta}>Paid at {paidText}</Text>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(buttonsDelay).duration(500)}
          style={styles.buttons}
        >
          <Pressable style={styles.primaryButton} onPress={goOrders}>
            <Text style={styles.primaryText}>View My Orders</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={goHome}>
            <Text style={styles.secondaryText}>Back to Home</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>

      {/* Confetti bursts once on top of everything */}
      <Confetti originX={badgeCenterX} originY={badgeCenterY} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  content: { alignItems: "center", paddingHorizontal: 20 },
  center: { alignItems: "center", justifyContent: "center", padding: 20 },

  // The badge: two faces on top of each other (front = ring + tick, back = logo)
  badgeBox: { width: BADGE_SIZE, height: BADGE_SIZE },
  face: {
    position: "absolute",
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    backfaceVisibility: "hidden",
  },
  // Same size as the drawn ring, same maroon as the screen, so the logo has no visible square
  backFace: {
    width: 119,
    height: 119,
    left: 2.5,
    top: 2.5,
    borderRadius: 59.5,
    borderWidth: 5,
    borderColor: colors.orange,
    backgroundColor: colors.maroon,
    overflow: "hidden",
  },
  logo: { width: 100, height: 100 },

  title: { fontSize: 24, fontWeight: "800", color: colors.white, textAlign: "center" },
  subtitle: {
    fontSize: 14,
    color: colors.cream,
    marginTop: 6,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  idPill: {
    marginTop: 4,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: colors.orange,
  },
  idText: { fontSize: 24, fontWeight: "900", letterSpacing: 2, color: colors.white },

  card: {
    width: "100%",
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 18,
    marginTop: 20,
  },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.maroon, marginBottom: 10 },
  row: { flexDirection: "row", justifyContent: "space-between", marginVertical: 4 },
  rowName: { flex: 1, fontSize: 14, color: colors.text, paddingRight: 8 },
  rowPrice: { fontSize: 14, fontWeight: "600", color: colors.text },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.maroon },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.maroon },
  meta: { fontSize: 13, color: colors.muted, marginTop: 6 },

  buttons: { width: "100%", marginTop: 20 },
  primaryButton: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.orange,
    borderRadius: radius.md,
    paddingHorizontal: 24,
  },
  primaryText: { fontSize: 16, fontWeight: "800", color: colors.white },
  secondaryButton: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.white,
    marginTop: 12,
  },
  secondaryText: { fontSize: 16, fontWeight: "700", color: colors.white },
});