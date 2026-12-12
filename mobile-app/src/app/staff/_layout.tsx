import { Stack } from "expo-router";
import RoleGate from "../../components/RoleGate";

// Every screen inside the staff folder is only for staff
export default function StaffLayout() {
  return (
    <RoleGate role="staff">
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}