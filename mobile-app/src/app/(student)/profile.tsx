import { useEffect } from "react";
import { View, Text, Pressable, ScrollView, Alert, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../../constants/theme";
import ScreenHeader from "../../components/ScreenHeader";
import { useAuth } from "../../data/authStore";
import { useCart } from "../../data/cartStore";

type IconName = keyof typeof Ionicons.glyphMap;

// One row of the details card: icon, small label and the value
function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={colors.maroon} />
      </View>
      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

// One tappable row (opens another screen). The row dims a little while pressed.
function LinkRow({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
      onPress={onPress}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={colors.maroon} />
      </View>
      <Text style={styles.linkText}>{title}</Text>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

export default function Profile() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { clearCart } = useCart();

  // The orange ring "breathes" slowly (a very small size change, again and again)
  const breath = useSharedValue(1);
  useEffect(() => {
    breath.value = withRepeat(
      withTiming(1.05, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      -1, // forever
      true // go back and forth
    );
  }, []);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));

  // Ask first, then clear the login and the cart and go to the login screen
  const confirmLogout = () => {
    Alert.alert("Logout?", "You will need to log in again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: () => {
          signOut();
          clearCart();
          router.replace("/login");
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My Profile" />

      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Avatar: a person icon inside the ring */}
          <Animated.View entering={FadeIn.duration(500)}>
            <Animated.View style={[styles.avatarRing, ringStyle]}>
              <View style={styles.avatar}>
                <Ionicons name="person" size={52} color={colors.white} />
              </View>
            </Animated.View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(150).duration(400)} style={styles.nameBox}>
            <Text style={styles.name}>{user?.name ?? "Student"}</Text>
            <Text style={styles.studentId}>{user?.studentId ?? ""}</Text>

            <Pressable style={styles.editButton} onPress={() => router.push("/edit-profile" as any)}>
              <Ionicons name="create-outline" size={16} color={colors.orangeDark} />
              <Text style={styles.editText}>Edit Profile</Text>
            </Pressable>
          </Animated.View>

          {/* Details card */}
          <Animated.View entering={FadeInDown.delay(250).duration(400)} style={styles.card}>
            <InfoRow icon="school-outline" label="Student ID" value={user?.studentId ?? "-"} />
            <View style={styles.divider} />
            <InfoRow icon="mail-outline" label="Email" value={user?.email ?? "-"} />
          </Animated.View>

          {/* Shortcuts: the rows come in one after another */}
          <Animated.View entering={FadeInDown.delay(350).duration(400)} style={styles.card}>
            <Animated.View entering={FadeInDown.delay(420).duration(350)}>
              <LinkRow icon="receipt-outline" title="My Orders" onPress={() => router.push("/orders")} />
            </Animated.View>
            <View style={styles.divider} />
            <Animated.View entering={FadeInDown.delay(500).duration(350)}>
              <LinkRow
                icon="notifications-outline"
                title="Notifications"
                onPress={() => router.push("/notifications" as any)}
              />
            </Animated.View>
            <View style={styles.divider} />
            <Animated.View entering={FadeInDown.delay(580).duration(350)}>
              <LinkRow
                icon="card-outline"
                title="Payment History"
                onPress={() => router.push("/payment-history" as any)}
              />
            </Animated.View>
            <View style={styles.divider} />
            <Animated.View entering={FadeInDown.delay(660).duration(350)}>
              <LinkRow
                icon="lock-closed-outline"
                title="Change Password"
                onPress={() => router.push("/change-password" as any)}
              />
            </Animated.View>
            <View style={styles.divider} />
            <Animated.View entering={FadeInDown.delay(740).duration(350)}>
              <LinkRow
                icon="help-circle-outline"
                title="Help & Support"
                onPress={() => router.push("/help" as any)}
              />
            </Animated.View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(820).duration(400)} style={styles.logoutWrap}>
            <Pressable style={styles.logoutButton} onPress={confirmLogout}>
              <Ionicons name="log-out-outline" size={20} color={colors.white} />
              <Text style={styles.logoutText}>Logout</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.maroon },
  body: {
    flex: 1,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  content: { alignItems: "center", padding: 16, paddingTop: 24, paddingBottom: 32 },

  // Orange ring around the maroon avatar circle
  avatarRing: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 3,
    borderColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: colors.maroon,
    alignItems: "center",
    justifyContent: "center",
  },

  nameBox: { alignItems: "center", marginBottom: 20 },
  name: { fontSize: 22, fontWeight: "800", color: colors.maroon, marginTop: 14 },
  studentId: { fontSize: 14, color: colors.muted, marginTop: 2 },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.orangeDark,
  },
  editText: { fontSize: 13, fontWeight: "700", color: colors.orangeDark, marginLeft: 6 },

  card: {
    width: "100%",
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 16,
  },
  divider: { height: 1, backgroundColor: colors.border },

  // Round icon background used by every row
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },

  infoRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  infoText: { marginLeft: 14, flex: 1 },
  infoLabel: { fontSize: 12, color: colors.muted },
  infoValue: { fontSize: 15, fontWeight: "600", color: colors.text, marginTop: 2 },

  linkRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  linkRowPressed: { opacity: 0.6 },
  linkText: { flex: 1, marginLeft: 14, fontSize: 15, fontWeight: "600", color: colors.text },

  logoutWrap: { width: "100%" },
  logoutButton: {
    width: "100%",
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.maroon,
    borderRadius: radius.md,
    marginTop: 4,
  },
  logoutText: { fontSize: 16, fontWeight: "700", color: colors.white, marginLeft: 8 },
});