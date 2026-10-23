// Picks a square photo for your avatar from the gallery. expo-image-picker is
// loaded lazily: until the dev build is rebuilt with its native module, picking
// resolves 'unavailable' instead of crashing the screen. On Android 13+ this
// uses the system photo picker, so no storage permission is requested.
export type PhotoPick = { status: 'picked'; uri: string } | { status: 'cancelled' } | { status: 'unavailable' };

type PickerModule = {
  launchImageLibraryAsync: (options: {
    mediaTypes: string[];
    allowsEditing: boolean;
    aspect: [number, number];
    quality: number;
    exif: boolean;
  }) => Promise<{ canceled: boolean; assets: { uri: string }[] | null }>;
};

function loadPicker(): PickerModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-image-picker') as PickerModule;
  } catch {
    return null;
  }
}

export async function pickAvatarPhoto(): Promise<PhotoPick> {
  const picker = loadPicker();
  if (!picker) return { status: 'unavailable' };
  try {
    const result = await picker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      // Small enough for an avatar; exif dropped so no location leaves the picker.
      quality: 0.6,
      exif: false,
    });
    const uri = result.assets?.[0]?.uri;
    if (result.canceled || !uri) return { status: 'cancelled' };
    return { status: 'picked', uri };
  } catch {
    return { status: 'unavailable' };
  }
}
