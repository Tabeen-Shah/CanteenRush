import { useState, type Ref } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  type TextInputProps,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../constants/theme";

type Props = TextInputProps & {
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  isPassword?: boolean;
  inputRef?: Ref<TextInput>;
  index?: number; // position in the form, used for the staggered entrance
};

// One form field: icon + text input + error message (+ eye toggle for passwords)
// Animations: bouncy pop-in when the screen opens, smooth highlight when focused
export default function AnimatedField({
  icon,
  error,
  isPassword,
  inputRef,
  index = 0,
  onFocus,
  onBlur,
  ...inputProps
}: Props) {
  // Password fields start hidden; the eye icon toggles them
  const [hidden, setHidden] = useState(true);

  // 0 = not focused, 1 = focused
  const focus = useSharedValue(0);

  const animateFocus = (to: 0 | 1) => {
    focus.value = withTiming(to, { duration: 220, easing: Easing.out(Easing.cubic) });
  };

  // Runs on the UI thread, so it stays smooth even when JS is busy
  const boxStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(focus.value, [0, 1], [colors.border, colors.maroon]),
    transform: [{ scale: interpolate(focus.value, [0, 1], [1, 1.015]) }],
    shadowOpacity: interpolate(focus.value, [0, 1], [0, 0.18]),
    elevation: interpolate(focus.value, [0, 1], [0, 4]), // shadow on Android
  }));

  return (
    <Animated.View
      // Soft pop-in: each field glides up slightly after the previous one
      entering={FadeInDown.delay(index * 70).springify().damping(16).stiffness(110)}
      style={styles.field}
    >
      <Animated.View style={[styles.inputContainer, boxStyle]}>
        <Ionicons name={icon} size={20} color={colors.maroon} style={styles.icon} />

        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholderTextColor={colors.muted}
          secureTextEntry={isPassword && hidden}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off" // no autofill suggestions
          importantForAutofill="no" // removes the yellow autofill highlight on Android
          maxFontSizeMultiplier={1.15} // stop very large phone fonts from breaking the layout
          {...inputProps}
          onFocus={(event) => {
            animateFocus(1);
            onFocus?.(event); // keep the screen's own onFocus (e.g. scrollToBottom)
          }}
          onBlur={(event) => {
            animateFocus(0);
            onBlur?.(event);
          }}
        />

        {isPassword && (
          <Pressable onPress={() => setHidden((previous) => !previous)} hitSlop={10}>
            <Ionicons
              name={hidden ? "eye-outline" : "eye-off-outline"}
              size={21}
              color={colors.muted}
            />
          </Pressable>
        )}
      </Animated.View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  field: {
    width: "100%",
    marginBottom: 12,
  },

  inputContainer: {
    width: "100%",
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    shadowColor: colors.maroon,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
  },

  icon: {
    marginRight: 11,
  },

  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 17,
    color: colors.maroon,
  },

  error: {
    color: colors.error,
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
});