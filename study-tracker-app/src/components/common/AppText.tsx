import { Text, TextProps } from 'react-native';

export type AppTextProps = TextProps;

export function AppText({ maxFontSizeMultiplier = 1.3, ...rest }: AppTextProps) {
  return <Text maxFontSizeMultiplier={maxFontSizeMultiplier} {...rest} />;
}

export default AppText;
