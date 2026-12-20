import React from 'react';
import {
  Text as RNText, TextInput as RNTextInput, TextInputProps, TextProps, TextStyle, StyleSheet,
} from 'react-native';
import { colors } from '../lib/theme';

export const fonts = {
  regular: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  heavy: 'Manrope_800ExtraBold',
};

// Con un font caricato ogni peso è una famiglia diversa: fontWeight va tradotto.
function withFont(style: TextProps['style']): TextStyle[] {
  const weight = Number(
    String((StyleSheet.flatten(style) as TextStyle | undefined)?.fontWeight ?? '500').replace('bold', '700'),
  ) || 500;
  const fontFamily = weight >= 800 ? fonts.heavy : weight >= 700 ? fonts.bold : weight >= 600 ? fonts.semibold : fonts.regular;
  return [{ color: colors.ink }, StyleSheet.flatten(style) as TextStyle, { fontFamily, fontWeight: 'normal' }];
}

export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={withFont(style)} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  return <RNTextInput placeholderTextColor="#8A999C" {...props} style={withFont(style)} />;
}
