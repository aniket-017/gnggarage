import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

/** Longest side after resizing: sharp enough for a bill or damage photo, small enough for a weak network. */
const MAX_SIDE = 1600;

/**
 * Take a photo or pick one from the gallery, then shrink it to a JPEG before upload.
 * png keeps transparency (for logos). Returns the local file URI, or null if the mechanic cancelled.
 */
export async function pickPhoto(source: 'camera' | 'gallery', opts: { png?: boolean } = {}): Promise<string | null> {
  const perm =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert(source === 'camera' ? 'Camera' : 'Gallery', 'Please allow access in Settings.');
    return null;
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    allowsEditing: false,
  };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const a = res.canceled ? null : res.assets?.[0];
  if (!a) return null;
  try {
    const ctx = ImageManipulator.manipulate(a.uri);
    if (Math.max(a.width, a.height) > MAX_SIDE) {
      ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ compress: 0.72, format: opts.png ? SaveFormat.PNG : SaveFormat.JPEG });
    return out.uri;
  } catch {
    // Resizing failed (rare): upload the original.
    return a.uri;
  }
}
