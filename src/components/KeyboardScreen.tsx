import React from 'react';
import { KeyboardAvoidingView, ScrollView, ScrollViewProps } from 'react-native';

/** Schermata scorrevole che si restringe sopra la tastiera, così il campo attivo resta visibile. */
export function KeyboardScreen({ style, ...props }: ScrollViewProps) {
  return (
    <KeyboardAvoidingView style={style} behavior="padding" keyboardVerticalOffset={90}>
      <ScrollView keyboardShouldPersistTaps="handled" {...props} />
    </KeyboardAvoidingView>
  );
}
