import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, space, type } from '@/lib/theme';
import { useKeyboardHeight } from './KeyboardAware';

export function FormModal({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardHeight() > 0;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* padding on both platforms: Android is edge-to-edge, so the window doesn't resize for the keyboard */}
        <KeyboardAvoidingView behavior="padding" style={{ width: '100%' }}>
          <Pressable style={[styles.sheet, { paddingBottom: (keyboardOpen ? 0 : insets.bottom) + space.lg }]} onPress={() => {}}>
            <View style={styles.handle} />
            <Text style={styles.title}>{title}</Text>
            {children}
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(14,26,43,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.lg, paddingTop: space.sm, gap: space.lg },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border },
  title: { fontSize: type.title, ...font.heavy, color: colors.text },
});
