import type { ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';
export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
export type AsyncState = 'idle' | 'loading' | 'success' | 'error';

export interface NavItem {
  id: string;
  label: string;
  href?: string;
  icon?: ReactNode;
  badge?: string | number;
  active?: boolean;
  onClick?: () => void;
}

export interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  tone?: StatusTone;
  percentage?: number;
  icon?: ReactNode;
  className?: string;
}

export interface QuestionPaletteItem {
  questionNumber: number;
  id: string;
  isAnswered: boolean;
  isCurrent: boolean;
}
