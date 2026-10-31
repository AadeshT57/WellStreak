/** Chart colours resolve from CSS variables so charts follow the light/dark theme. */
export const CHART = {
  grid: 'var(--color-border)',
  axis: 'var(--color-subtle)',
  primary: 'var(--color-primary)',
  secondary: 'var(--color-accent)',
};

export const chartTooltip = {
  contentStyle: { background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12, color: 'var(--color-foreground)' },
  labelStyle: { color: 'var(--color-muted-foreground)' },
  itemStyle: { color: 'var(--color-foreground)' },
  cursor: { fill: 'var(--color-primary-soft)' },
};

export const CHART_COLORS = ['var(--color-primary)', 'var(--color-accent)', '#f59e0b', '#f472b6', '#60a5fa', '#34d399', '#fb7185'];
