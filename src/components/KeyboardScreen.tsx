import React from 'react';
import { KeyboardAvoidingView, ScrollView, ScrollViewProps, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../lib/theme';

/** Schermata scorrevole che si restringe sopra la tastiera; `footer` resta fisso in basso (il pulsante principale). */
export function KeyboardScreen({ style, footer, ...props }: ScrollViewProps & { footer?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={style} behavior="padding" keyboardVerticalOffset={90}>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} {...props} />
      {footer && <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  footer: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.headerLine, paddingHorizontal: 16, paddingTop: 10,
            elevation: 8, shadowColor: '#14262A', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.12, shadowRadius: 4 },
});
