import { Stack } from "expo-router";
import RoleGate from "../../components/RoleGate";

// Every screen inside the admin folder is only for the admin
export default function AdminLayout() {
  return (
    <RoleGate role="admin">
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}