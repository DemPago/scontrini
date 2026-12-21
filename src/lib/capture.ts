import { Alert, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useRouter } from 'expo-router';
import { supabase } from './supabase';

type Router = ReturnType<typeof useRouter>;

/** Come arriva l'allegato: fotocamera, galleria, oppure un file (foto o PDF). */
export type PickMode = 'camera' | 'gallery' | 'file';
/** Come parte una nuova spesa: con foto, con un file, oppure a mano. */
export type CaptureMode = 'camera' | 'file' | 'manual';

const MAX_SIDE = 1600;

/** Foto più leggere: una mail con molti scontrini deve restare nei limiti degli allegati. */
async function shrinkImage(uri: string): Promise<string> {
  try {
    const { width, height } = await new Promise<{ width: number; height: number }>((resolve, reject) =>
      Image.getSize(uri, (w, h) => resolve({ width: w, height: h }), reject));
    const context = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > MAX_SIDE) {
      context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const result = await (await context.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return result.uri;
  } catch {
    return uri;
  }
}

/** Fa scegliere o scattare l'allegato; restituisce l'indirizzo del file, o null se si annulla. */
export async function pickAttachment(mode: PickMode): Promise<string | null> {
  if (mode === 'file') {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (result.canceled) return null;
    const file = result.assets[0];
    return file.mimeType?.startsWith('image/') ? shrinkImage(file.uri) : file.uri;
  }

  const camera = mode === 'camera';
  const permission = camera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert('Permesso negato', 'Abilita il permesso nelle impostazioni del telefono.');
    return null;
  }
  const options: ImagePicker.ImagePickerOptions = { quality: 0.7, mediaTypes: ['images'] };
  const result = camera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : shrinkImage(result.assets[0].uri);
}

/** Apre il modulo di una nuova spesa. Con `replace` sostituisce la schermata corrente invece di aggiungerne una. */
export async function openExpense(router: Router, mode: CaptureMode, tripId?: string, replace = false): Promise<boolean> {
  const photoUri = mode === 'manual' ? null : await pickAttachment(mode === 'camera' ? 'camera' : 'file');
  if (mode !== 'manual' && !photoUri) return false;
  const target = { pathname: '/expense/add', params: { ...(tripId ? { tripId } : {}), ...(photoUri ? { photoUri } : {}) } } as const;
  if (replace) router.replace(target); else router.push(target);
  return true;
}

/**
 * Ogni spesa sta in una trasferta. Senza trasferte aperte si chiede prima il luogo;
 * con una sola la spesa va lì; con più d'una il modulo propone quella giusta in base alla data.
 */
export async function startCapture(router: Router, mode: CaptureMode, tripId?: string): Promise<void> {
  try {
    let id = tripId;
    if (!id) {
      const { data, error } = await supabase.from('trips').select('id').eq('status', 'open');
      if (error) throw error;
      if (data.length === 0) { router.push({ pathname: '/trip/add', params: { then: mode } }); return; }
      if (data.length === 1) id = data[0].id;
    }
    await openExpense(router, mode, id);
  } catch {
    Alert.alert('Non riesco ad aprire la spesa', 'Controlla la connessione e riprova.');
  }
}
