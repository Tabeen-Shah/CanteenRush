import { ScrollView, Pressable, Text, StyleSheet } from "react-native";
import { colors } from "../constants/theme";

type Chip = { id: string; name: string };

type Props = {
  chips: Chip[];
  selectedId: string;
  onSelect: (id: string) => void;
};

// A horizontal row of rounded category buttons
export default function CategoryChips({ chips, selectedId, onSelect }: Props) {
  return (
    <ScrollView
      horizontal
      style={styles.scroll}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {chips.map((chip) => {
        const active = chip.id === selectedId;
        return (
          <Pressable
            key={chip.id}
            onPress={() => onSelect(chip.id)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.text, active && styles.textActive]}>{chip.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // flexGrow: 0 stops the row from stretching to fill the screen height
  scroll: { flexGrow: 0, flexShrink: 0 },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.maroon,
    borderColor: colors.maroon,
  },
  text: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.maroon,
  },
  textActive: {
    color: colors.white,
  },
});