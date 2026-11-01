import { View, Text, StyleSheet } from "react-native";
import { colors } from "../../constants/theme";

// Temporary admin screen: the real dashboard comes later
export default function AdminDashboard() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Admin: Dashboard</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: colors.maroon },
});