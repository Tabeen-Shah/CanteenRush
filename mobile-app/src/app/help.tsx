import { useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";
import ScreenHeader from "../components/ScreenHeader";

// Change these to the real canteen details
const CANTEEN_PHONE = "0300 0000000";
const CANTEEN_EMAIL = "canteen@ptut.edu.pk";
const CANTEEN_PLACE = "PTUT Canteen, Main Counter";
const CANTEEN_HOURS = "Monday to Friday, 8:00 AM to 4:00 PM";

const FAQ = [
  {
    q: "How do I place an order?",
    a: "Open the Menu, tap + on the items you want, go to the Cart and press Proceed to Payment. You get an Order ID at once.",
  },
  {
    q: "How do I know when my order is ready?",
    a: "Open My Orders and tap Track Order. The screen updates by itself, and you also get a notification when the order is confirmed and when it is ready.",
  },
  {
    q: "Where do I collect my order?",
    a: "From the canteen counter. Show your Order ID to the staff member.",
  },
  {
    q: "Can I cancel an order?",
    a: "Only the canteen can cancel an order (for example when an item is finished). Then your payment is returned and you get a notification.",
  },
  {
    q: "I forgot my password.",
    a: "On the login screen tap Forgot password, enter your Student ID and the 6-digit code that is sent to your email.",
  },
  {
    q: "How do I delete an old order from my history?",
    a: "In My Orders, press and hold a finished order, select the orders you want and tap the bin icon.",
  },
];

export default function Help() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Help & Support" />

      <View style={styles.body}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.inner}>
            <Text style={styles.sectionTitle}>Frequently asked questions</Text>

            {FAQ.map((item, index) => {
              const isOpen = open === index;
              return (
                <Animated.View
                  key={item.q}
                  entering={FadeInDown.delay(index * 60).duration(350)}
                  style={[styles.faqCard, isOpen && styles.faqCardOpen]}
                >
                  <Pressable style={styles.faqTop} onPress={() => setOpen(isOpen ? null : index)}>
                    <Text style={[styles.question, isOpen && styles.questionOpen]}>{item.q}</Text>
                    <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={20} color={isOpen ? colors.orange : colors.muted} />
                  </Pressable>
                  {isOpen && (
                    <Animated.Text entering={FadeIn.duration(250)} style={styles.answer}>
                      {item.a}
                    </Animated.Text>
                  )}
                </Animated.View>
              );
            })}

            <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Contact the canteen</Text>
            <Animated.View entering={FadeInDown.delay(400).duration(350)} style={styles.contactCard}>
              <ContactRow icon="call-outline" text={CANTEEN_PHONE} />
              <ContactRow icon="mail-outline" text={CANTEEN_EMAIL} />
              <ContactRow icon="location-outline" text={CANTEEN_PLACE} />
              <ContactRow icon="time-outline" text={CANTEEN_HOURS} />
            </Animated.View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function ContactRow({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.contactRow}>
      <View style={styles.contactIcon}>
        <Ionicons name={icon} size={18} color={colors.maroon} />
      </View>
      <Text style={styles.contactText}>{text}</Text>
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
  content: { padding: 16, paddingTop: 22, paddingBottom: 32, alignItems: "center" },
  inner: { width: "100%", maxWidth: 520 },

  sectionTitle: { fontSize: 17, fontWeight: "800", color: colors.maroon, marginBottom: 10 },

  faqCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  faqTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14 },
  question: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text, paddingRight: 8 },
  answer: { fontSize: 14, lineHeight: 21, color: colors.muted, paddingBottom: 14 },

  // The question that is open
  faqCardOpen: {
    backgroundColor: "#FFF1E3",
    borderColor: colors.orange,
    borderLeftWidth: 4,
    shadowColor: "#4F060E",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  questionOpen: { color: colors.maroon },

  contactCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.orange,
    padding: 14,
  },
  contactRow: { flexDirection: "row", alignItems: "center", paddingVertical: 7 },
  contactIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  contactText: { flex: 1, fontSize: 14, color: colors.text },
});