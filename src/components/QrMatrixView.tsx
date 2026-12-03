import qrGenerator from 'qrcode-generator';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

interface QrMatrixViewProps {
  value: string;
  size?: number;
}

export function QrMatrixView({ value, size = 180 }: QrMatrixViewProps) {
  const { moduleCount, pathData } = useMemo(() => {
    const qr = qrGenerator(0, 'M');
    qr.addData(value || 'CKC');
    qr.make();
    const count = qr.getModuleCount();
    const commands: string[] = [];
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) {
          commands.push(`M${col},${row}h1v1h-1z`);
        }
      }
    }
    return { moduleCount: count, pathData: commands.join('') };
  }, [value]);

  const quietModules = moduleCount + 4;

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessibilityLabel="Verifiable Chess Knight Club QR code"
    >
      <Svg
        width={size - 16}
        height={size - 16}
        viewBox={`-2 -2 ${quietModules} ${quietModules}`}
      >
        <Rect x={-2} y={-2} width={quietModules} height={quietModules} fill="#FFFFFF" />
        <Path d={pathData} fill="#171717" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C8A45D',
  },
});
