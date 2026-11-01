import { View, Text, StyleSheet } from "react-native";
import { colors } from "../../constants/theme";

// Temporary staff screen: the real order queue comes later
export default function StaffOrders() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Staff: Incoming Orders</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: colors.maroon },
});