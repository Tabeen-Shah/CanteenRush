import { useWindowDimensions } from "react-native";

// One rule for every staff and admin screen:
// 1 column on a phone, 2 on a tablet, 3 on a laptop
export function useColumns() {
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  return { width, columns };
}