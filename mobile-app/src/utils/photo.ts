import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";

// Opens the gallery (phone or laptop). Returns the picture address, or null when cancelled.
export async function pickPhoto(aspect: [number, number] = [1, 1]): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect,
    quality: 0.7,
  });
  return result.canceled ? null : result.assets[0].uri;
}

// Adds the picture to the form as the field "image" (the laptop browser and the phone need different code)
export async function appendPhoto(form: FormData, uri: string) {
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    form.append("image", blob, "photo.jpg");
  } else {
    form.append("image", { uri, name: "photo.jpg", type: "image/jpeg" } as any);
  }
}