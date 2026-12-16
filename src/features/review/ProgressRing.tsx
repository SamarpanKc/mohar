import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon, useTheme, type ColorToken } from '@/ui';

export function ProgressRing({
  progress,
  size = 32,
  strokeWidth = 3.5,
  color = 'brand',
  done = false,
}: {
  /** 0..1 progress fraction. */
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: ColorToken;
  done?: boolean;
}) {
  const t = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - (done ? 1 : Math.max(0.06, clamped)));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={t.colors.surfaceSunken}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={t.colors[done ? 'moneyIn' : color]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={offset}
          rotation={-90}
          originX={size / 2}
          originY={size / 2}
          fill="none"
        />
      </Svg>
      {done ? (
        <View style={{ position: 'absolute' }}>
          <Icon name="Check" size={Math.round(size * 0.48)} color="moneyIn" strokeWidth={2.4} />
        </View>
      ) : null}
    </View>
  );
}
